import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import PurchaseForm from '../PurchaseForm.vue'
import { FEATURES } from '@/constants/features'

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: undefined }, query: {} }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}))
vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { results: [], count: 0 } }),
    post: vi.fn().mockResolvedValue({ data: {} }),
    patch: vi.fn().mockResolvedValue({ data: {} }),
    delete: vi.fn().mockResolvedValue({ data: {} }),
  },
}))

// F-1152 (владелец 02.12): «Заполнить по фото» выключено — кнопки нет ни в новой закупке, ни в черновике.
describe('F-1152 «Заполнить по фото» выключено', () => {
  it('test_feature_flag_is_off', () => {
    expect(FEATURES.recognizePhoto).toBe(false)
  })

  it('test_button_absent_in_new_purchase_form', async () => {
    const w = mount(PurchaseForm, { global: { stubs: { MaterialSearchSelect: true, SupplierSearchSelect: true } } })
    await flushPromises()
    expect(w.find('[data-testid="vat-controls"]').exists()).toBe(true)   // блок, где была кнопка, на месте
    expect(w.find('[data-testid="fill-by-photo"]').exists()).toBe(false)
  })
})
