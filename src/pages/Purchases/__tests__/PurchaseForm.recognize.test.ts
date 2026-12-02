import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PurchaseForm from '../PurchaseForm.vue'
import RecognizePhotoModal from '@/components/RecognizePhotoModal.vue'

// F-1143 · «Заполнить по фото» в форме закупки: подстановка подтверждённых строк, НДС, фото документа как
// инструкция, память соответствий после сохранения. Сеть (api) — внешняя граница, подменена.
const post = vi.fn()
// F-1152: функция выключена владельцем, но механизм проверяем включённым
vi.mock('@/constants/features', () => ({ FEATURES: { recognizePhoto: true } }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: undefined }, query: {} }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}))
vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { results: [], count: 0 } }),
    post: (...a: unknown[]) => post(...a),
    patch: vi.fn().mockResolvedValue({ data: {} }),
    delete: vi.fn().mockResolvedValue({ data: {} }),
  },
}))

const GenericFormWithItems = {
  template: '<div><slot name="field-items" :field="{ label: \'Позиции\' }" :error="null" :disabled="false" /></div>',
}

interface Row { material?: number; material_name?: string; unit: number; quantity: string; price: string;
  isNewMaterial?: boolean; doc_name?: string; total?: number }
interface Vm { items: Row[]; vatRate: number; vatNetMode: boolean; recognizeOpen: boolean; recalc: (r: Row) => void
  instructionPhotos: File[]; recognizeTokens: string[]
  onRecognizedApply: (rows: unknown[], meta: { vatRate: number | null; file: File | null; token?: string }) => void
  confirmRecognized: (id: number) => Promise<void>
  onSaved: (data: Record<string, unknown>) => Promise<void> }

function mountForm() {
  return mount(PurchaseForm, {
    global: { stubs: { MaterialSearchSelect: true, SupplierSearchSelect: true, GenericForm: GenericFormWithItems,
      RecognizePhotoModal: true } },
  })
}

const applied = [
  { doc_name: 'Кабель 3x4', material: 7, material_name: null, unit: 3, quantity: '100.000', price: '32100.00' },
  { doc_name: 'Хомут', material: null, material_name: 'Хомут', unit: 4, quantity: '10.000', price: '112.00' },
]

describe('PurchaseForm · заполнить по фото (F-1143)', () => {
  beforeEach(() => { setActivePinia(createPinia()); post.mockReset() })

  it('окну передаются материалы, уже стоящие в форме (повтор ловится до подстановки)', async () => {
    const w = mountForm()
    await flushPromises()
    const vm = w.vm as unknown as Vm
    vm.items.splice(0, vm.items.length, { material: 11, unit: 3, quantity: '2', price: '5' } as Row,
      { material: 12, unit: 3, quantity: '1', price: '5' } as Row)
    await flushPromises()
    expect(w.findComponent(RecognizePhotoModal).props('existingMaterialIds')).toEqual([11, 12])
  })

  it('кнопка открывает окно распознавания', async () => {
    const w = mountForm()
    await flushPromises()
    const vm = w.vm as unknown as Vm
    expect(vm.recognizeOpen).toBe(false)
    await w.find('[data-testid="fill-by-photo"]').trigger('click')
    expect(vm.recognizeOpen).toBe(true)
  })

  it('строки подставляются после заполненных, пустые заготовки уходят; цены — с НДС, ставка из документа', async () => {
    const w = mountForm()
    await flushPromises()
    const vm = w.vm as unknown as Vm
    vm.items.splice(0, vm.items.length,
      { material: 1, unit: 3, quantity: '2', price: '5', isNewMaterial: false } as Row,
      { unit: 0, quantity: '', price: '' } as Row)
    vm.vatNetMode = true
    vm.vatRate = 6
    const file = new File(['x'], 'doc.jpg', { type: 'image/jpeg' })
    vm.onRecognizedApply(applied, { vatRate: 12, file, token: 'подпись' })
    await flushPromises()
    // пустая заготовка между заполненной и распознанными исчезла: распознанные идут сразу за заполненной
    expect(vm.items.slice(0, 3).map((r) => r.doc_name)).toEqual([undefined, 'Кабель 3x4', 'Хомут'])
    const filled = vm.items.filter((r) => r.material || r.material_name)
    expect(filled.map((r) => [r.material, r.material_name, r.unit, r.quantity, r.price, r.isNewMaterial, r.doc_name])).toEqual([
      [1, undefined, 3, '2', '5', false, undefined],
      [7, undefined, 3, '100.000', '32100.00', false, 'Кабель 3x4'],
      [undefined, 'Хомут', 4, '10.000', '112.00', true, 'Хомут'],
    ])
    expect(filled[1].total).toBe(3210000)                            // сумма пересчитана: 100 × 32 100
    expect(vm.vatNetMode).toBe(false)
    expect(vm.vatRate).toBe(12)
    expect(vm.instructionPhotos).toEqual([file])                      // фото документа — фотоинструкцией
    expect(vm.recognizeTokens).toEqual(['подпись'])
  })

  it('F-1147 ревью-36 MED-1: новый материал в форме не зелёный (зелёный — только точное совпадение в окне «по фото»)', async () => {
    const w = mountForm()
    await flushPromises()
    const vm = w.vm as unknown as Vm
    vm.onRecognizedApply(applied, { vatRate: 12, file: null, token: 'подпись' })
    await flushPromises()
    expect(vm.items.some((r) => r.isNewMaterial && r.material_name === 'Хомут' && r.unit === 4)).toBe(true)
    expect(w.findAll('.select-success, .input-success')).toHaveLength(0)
    const searches = w.findAllComponents({ name: 'MaterialSearchSelect' })
    expect(searches.length).toBeGreaterThan(0)
    expect(searches.map((c) => !!c.props('isSuccess'))).toEqual(searches.map(() => false))
  })

  it('ревью-33 L8: фото не того формата или больше 10 МБ инструкцией не прикладывается (иначе ошибка после сохранения)', async () => {
    const w = mountForm()
    await flushPromises()
    const vm = w.vm as unknown as Vm
    const tiff = new File(['x'], 'doc.tiff', { type: 'image/tiff' })
    vm.onRecognizedApply(applied, { vatRate: null, file: tiff })
    const big = new File(['x'], 'big.jpg', { type: 'image/jpeg' })
    Object.defineProperty(big, 'size', { value: 11 * 1024 * 1024 })
    vm.onRecognizedApply(applied, { vatRate: null, file: big })
    expect(vm.instructionPhotos).toEqual([])
  })

  it('ревью-33 M6: кнопки нет у выполненной закупки (позиции не добавляются) и она закрыта во время сохранения', async () => {
    const done = mount(PurchaseForm, {
      props: { initial: { id: 5, status: 'completed', supplier: 1, items: [], photos: [] } as never },
      global: { stubs: { MaterialSearchSelect: true, SupplierSearchSelect: true, GenericForm: GenericFormWithItems,
        RecognizePhotoModal: true } },
    })
    await flushPromises()
    expect(done.find('[data-testid="fill-by-photo"]').exists()).toBe(false)
    const w = mountForm()
    await flushPromises()
    ;(w.vm as unknown as { saving: boolean }).saving = true
    await flushPromises()
    expect((w.find('[data-testid="fill-by-photo"]').element as { disabled: boolean }).disabled).toBe(true)
  })

  it('сохранение закупки, заполненной по фото, отправляет пары в память (связка onSaved → подтверждение)', async () => {
    const w = mountForm()
    await flushPromises()
    const vm = w.vm as unknown as Vm
    vm.items.splice(0, vm.items.length)
    vm.onRecognizedApply([applied[0]], { vatRate: null, file: null, token: 'подпись' })
    // создание закупки — через стор (его адрес — endpoints.purchases.list), затем подтверждение пар
    post.mockImplementation((url: string) => Promise.resolve({ data: url.endsWith('recognize-confirm/') ? { saved: 1 } : { id: 41 } }))
    await vm.onSaved({ date: '2026-11-28', object: 1, supplier: 2, status: 'new', currency: 'UZS' })
    expect(post.mock.calls).toHaveLength(2)
    expect(String(post.mock.calls[0][0])).toMatch(/\/purchases\/$/)
    expect(post.mock.calls[1][0]).toBe('/purchases/41/recognize-confirm/')
    expect(post.mock.calls[1][1]).toEqual({ pairs: [{ doc_name: 'Кабель 3x4', material: 7 }], tokens: ['подпись'] })
  })

  it('ставка из документа вне 12/6/0 не меняет выбранную', async () => {
    const w = mountForm()
    await flushPromises()
    const vm = w.vm as unknown as Vm
    vm.onRecognizedApply(applied, { vatRate: 15, file: null })
    expect(vm.vatRate).toBe(12)
    expect(vm.instructionPhotos).toEqual([])
  })

  it('после сохранения: пары «название в документе → материал» в память (новый — по названию)', async () => {
    const w = mountForm()
    await flushPromises()
    const vm = w.vm as unknown as Vm
    vm.items.splice(0, vm.items.length, { material: 1, unit: 3, quantity: '2', price: '5' } as Row)
    vm.onRecognizedApply([applied[0]], { vatRate: null, file: null, token: 'часть-1' })
    vm.onRecognizedApply([applied[1]], { vatRate: null, file: null, token: 'часть-2' })   // таблица частями
    vm.items[1].material = 9                                          // человек поменял материал уже в форме
    post.mockResolvedValueOnce({ data: { saved: 2, skipped: 0 } })
    await vm.confirmRecognized(41)
    expect(post).toHaveBeenCalledWith('/purchases/41/recognize-confirm/', { pairs: [
      { doc_name: 'Кабель 3x4', material: 9 },
      { doc_name: 'Хомут', material_name: 'Хомут' },
    ], tokens: ['часть-1', 'часть-2'] })
  })

  it('память не сохранилась — закупка не страдает (без исключения); нет распознанных строк — без запроса', async () => {
    const w = mountForm()
    await flushPromises()
    const vm = w.vm as unknown as Vm
    await vm.confirmRecognized(41)
    expect(post).not.toHaveBeenCalled()
    vm.onRecognizedApply(applied, { vatRate: null, file: null })        // без подписи сервер не примет — не шлём
    await vm.confirmRecognized(41)
    expect(post).not.toHaveBeenCalled()
    vm.onRecognizedApply(applied, { vatRate: null, file: null, token: 'подпись' })
    post.mockRejectedValueOnce(new Error('500'))
    await expect(vm.confirmRecognized(41)).resolves.toBeUndefined()
  })
})
