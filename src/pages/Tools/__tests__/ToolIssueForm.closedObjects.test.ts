import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'

// F-1151 (заказчик 02.12): на закрытый объект («Сдача», «Выполнен», «Временно остановлен», архив) инструмент
// не выдаётся — форма такие объекты не предлагает (сервер отказывает так же).
const OBJECTS = [
  { id: 1, name: 'Идёт монтаж', is_active: true, work_status: 'in_progress', current_stage: 'installation' },
  { id: 2, name: 'На сдаче', is_active: true, work_status: 'in_progress', current_stage: 'handover' },
  { id: 3, name: 'Выполнен', is_active: true, work_status: 'completed', current_stage: 'acceptance' },
  { id: 4, name: 'Стоит', is_active: true, work_status: 'suspended', current_stage: 'installation' },
  { id: 5, name: 'Приёмка', is_active: true, work_status: 'in_progress', current_stage: 'acceptance' },
]
vi.mock('@/stores/toolIssues', () => ({ useToolIssuesStore: () => ({ create: vi.fn() }) }))
vi.mock('@/stores/employees', () => ({ useEmployeesStore: () => ({ items: [], fetchList: vi.fn().mockResolvedValue(undefined) }) }))
vi.mock('@/stores/objects', () => ({ useObjectsStore: () => ({ items: OBJECTS, fetchList: vi.fn().mockResolvedValue(undefined) }) }))
vi.mock('@/composables/useErrorHandler', () => ({ useErrorHandler: () => ({ handleFormError: vi.fn() }) }))

import ToolIssueForm from '@/pages/Tools/ToolIssueForm.vue'

type Field = { key: string; options?: Array<{ value: unknown; label: string }> }
let config: { fields: Field[] } | null = null
const GenericFormStub = defineComponent({
  props: ['config', 'initialData', 'onSubmit', 'onCancel'],
  setup(props) { return () => { config = props.config; return h('div') } },
})

describe('F-1151 форма выдачи: закрытые объекты не предлагаются', () => {
  it('test_object_options_only_open_objects', () => {
    mount(ToolIssueForm, {
      props: { tool: { id: 3, inventory_number: 'INV-3', name: 'Болгарка', condition: 'good', current_holder: null } as never },
      global: { stubs: { GenericForm: GenericFormStub } },
    })
    const opts = config!.fields.find(f => f.key === 'object')!.options!
    expect(opts.map(o => o.label)).toEqual(['— не указывать —', 'Идёт монтаж', 'Приёмка'])
  })
})
