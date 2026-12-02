import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { deleteMarkedPhotos } from '../photoRemoval'
import PurchaseForm from '../PurchaseForm.vue'
import api from '@/api/client'

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: undefined }, query: {} }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}))
vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { results: [], count: 0 } }),
    post: vi.fn().mockResolvedValue({ data: {} }),
    patch: vi.fn().mockResolvedValue({ data: {} }),
    put: vi.fn().mockResolvedValue({ data: {} }),
    delete: vi.fn().mockResolvedValue({ data: {} }),
  },
}))

const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { response: { status } })

describe('F-1150 deleteMarkedPhotos', () => {
  it('test_delete_all_ok_returns_every_id_in_order', async () => {
    const del = vi.fn().mockResolvedValue(undefined)
    expect(await deleteMarkedPhotos([3, 1, 2], del)).toEqual({ deleted: [3, 1, 2], failed: [] })
    expect(del.mock.calls.map(c => c[0])).toEqual([3, 1, 2])
  })

  it('test_delete_empty_list_makes_no_requests', async () => {
    const del = vi.fn()
    expect(await deleteMarkedPhotos([], del)).toEqual({ deleted: [], failed: [] })
    expect(del).not.toHaveBeenCalled()
  })

  it('test_delete_duplicate_ids_deletes_once', async () => {
    const del = vi.fn().mockResolvedValue(undefined)
    expect(await deleteMarkedPhotos([5, 5], del)).toEqual({ deleted: [5], failed: [] })
    expect(del).toHaveBeenCalledTimes(1)
  })

  it('test_delete_already_gone_404_counts_as_deleted', async () => {
    const del = vi.fn().mockRejectedValueOnce(httpError(404))
    expect(await deleteMarkedPhotos([7], del)).toEqual({ deleted: [7], failed: [] })
  })

  it('test_delete_one_refused_others_still_deleted', async () => {
    const del = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(httpError(400))
      .mockResolvedValueOnce(undefined)
    expect(await deleteMarkedPhotos([1, 2, 3], del)).toEqual({ deleted: [1, 3], failed: [2] })
  })

  it('test_delete_network_error_without_response_is_failure', async () => {
    const del = vi.fn().mockRejectedValueOnce(new Error('Network Error'))
    expect(await deleteMarkedPhotos([9], del)).toEqual({ deleted: [], failed: [9] })
  })
})

describe('F-1150 PurchaseForm: удалить сохранённое фото и загрузить новое', () => {
  const stubs = { MaterialSearchSelect: true, SupplierSearchSelect: true, GenericForm: true }
  const photo = (id: number, type: string) => ({ id, type, url: `/m/${id}.jpg`, is_cover: false })
  type Vm = {
    existingInstructionPhotos: { id: number }[]; removedInstructionPhotos: { id: number }[]
    existingReportPhotos: { id: number }[]; removedReportPhotos: { id: number }[]
    markExistingPhotoForRemoval: (p: unknown) => void; undoPhotoRemoval: (t: string) => void
    onSaved: (d: Record<string, unknown>) => Promise<void>
  }
  const ids = (xs: { id: number }[]) => xs.map(x => x.id)

  beforeEach(() => { setActivePinia(createPinia()); vi.clearAllMocks() })

  async function mountEdit() {
    const w = mount(PurchaseForm, {
      props: { initial: {
        id: 77, status: 'completed', date: '2026-12-01', object: 1, supplier: 1,
        items: [{ id: 1, material: 5, material_name: 'Цемент', unit: 2, quantity: '2', price: '10' }],
        photos: [photo(11, 'instructions'), photo(12, 'instructions'), photo(21, 'report')],
      } as never },
      global: { stubs },
    })
    await flushPromises()
    return w.vm as unknown as Vm
  }

  it('test_mark_photo_moves_it_from_existing_to_removed_without_request', async () => {
    const vm = await mountEdit()
    vm.markExistingPhotoForRemoval(photo(11, 'instructions'))
    vm.markExistingPhotoForRemoval(photo(21, 'report'))
    expect(ids(vm.existingInstructionPhotos)).toEqual([12])
    expect(ids(vm.removedInstructionPhotos)).toEqual([11])
    expect(ids(vm.existingReportPhotos)).toEqual([])
    expect(ids(vm.removedReportPhotos)).toEqual([21])
    expect(api.delete).not.toHaveBeenCalled()   // до «Сохранить» сервер не трогаем
  })

  it('test_undo_returns_marked_photos_of_that_type_only', async () => {
    const vm = await mountEdit()
    vm.markExistingPhotoForRemoval(photo(11, 'instructions'))
    vm.markExistingPhotoForRemoval(photo(21, 'report'))
    vm.undoPhotoRemoval('instructions')
    expect(ids(vm.existingInstructionPhotos).sort()).toEqual([11, 12])
    expect(ids(vm.removedInstructionPhotos)).toEqual([])
    expect(ids(vm.removedReportPhotos)).toEqual([21])
  })

  it('test_save_deletes_marked_photos_of_this_purchase', async () => {
    const vm = await mountEdit()
    vm.markExistingPhotoForRemoval(photo(12, 'instructions'))
    vm.markExistingPhotoForRemoval(photo(21, 'report'))
    await vm.onSaved({ date: '2026-12-01', object: 1, supplier: 1, status: 'completed', comment: '' })
    await flushPromises()
    // endpoints.join даёт полный адрес API — сверяем путь
    expect((api.delete as ReturnType<typeof vi.fn>).mock.calls.map(c => new URL(c[0]).pathname))
      .toEqual(['/api/v1/purchases/77/photos/12/', '/api/v1/purchases/77/photos/21/'])
  })

  it('test_save_without_marks_deletes_nothing', async () => {
    const vm = await mountEdit()
    await vm.onSaved({ date: '2026-12-01', object: 1, supplier: 1, status: 'completed', comment: '' })
    await flushPromises()
    expect(api.delete).not.toHaveBeenCalled()
  })
})

describe('F-1150 ревью-38: порядок, скрытые пометки, несохранённое', () => {
  const stubs = { MaterialSearchSelect: true, SupplierSearchSelect: true, GenericForm: true }
  const photo = (id: number, type: string) => ({ id, type, url: `/m/${id}.jpg`, is_cover: false })
  type Vm = {
    instructionPhotos: File[]
    markExistingPhotoForRemoval: (p: unknown, ev?: Event) => void
    onSaved: (d: Record<string, unknown>) => Promise<void>
  }
  const paths = () => (api.delete as ReturnType<typeof vi.fn>).mock.calls.map(c => new URL(c[0]).pathname)
  const DATA = { date: '2026-12-01', object: 1, supplier: 1, comment: '' }

  beforeEach(() => { setActivePinia(createPinia()); vi.clearAllMocks() })

  async function mountEdit() {
    const w = mount(PurchaseForm, {
      props: { initial: {
        id: 77, status: 'completed', date: '2026-12-01', object: 1, supplier: 1,
        items: [{ id: 1, material: 5, material_name: 'Цемент', unit: 2, quantity: '2', price: '10' }],
        photos: [photo(11, 'instructions'), photo(21, 'report')],
      } as never },
      global: { stubs },
    })
    await flushPromises()
    return w.vm as unknown as Vm
  }

  it('test_new_photo_upload_failed_old_marked_not_deleted', async () => {
    const vm = await mountEdit()
    vm.markExistingPhotoForRemoval(photo(11, 'instructions'))
    vm.instructionPhotos.push(new File(['x'], 'new.jpg', { type: 'image/jpeg' }))
    ;(api.post as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('upload failed'))
    await vm.onSaved({ ...DATA, status: 'completed' })
    await flushPromises()
    expect(api.delete).not.toHaveBeenCalled()
  })

  it('test_new_photo_uploaded_then_old_deleted', async () => {
    const vm = await mountEdit()
    vm.markExistingPhotoForRemoval(photo(11, 'instructions'))
    vm.instructionPhotos.push(new File(['x'], 'new.jpg', { type: 'image/jpeg' }))
    await vm.onSaved({ ...DATA, status: 'completed' })
    await flushPromises()
    expect(paths()).toEqual(['/api/v1/purchases/77/photos/11/'])
  })

  it('test_report_marks_hidden_by_status_change_not_executed', async () => {
    const vm = await mountEdit()
    vm.markExistingPhotoForRemoval(photo(21, 'report'))
    vm.markExistingPhotoForRemoval(photo(11, 'instructions'))
    await vm.onSaved({ ...DATA, status: 'new' })
    await flushPromises()
    expect(paths()).toEqual(['/api/v1/purchases/77/photos/11/'])
  })

  it('test_mark_dispatches_bubbling_change_for_unsaved_guard', async () => {
    const vm = await mountEdit()
    const btn = document.createElement('button')
    const parent = document.createElement('div')
    parent.appendChild(btn)
    const seen = vi.fn()
    parent.addEventListener('change', seen)
    btn.addEventListener('click', ev => vm.markExistingPhotoForRemoval(photo(11, 'instructions'), ev))
    btn.click()
    expect(seen).toHaveBeenCalledTimes(1)
  })
})
