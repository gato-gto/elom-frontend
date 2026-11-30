// D-2 (корзина, 26.11): страница «Корзина» — закупки и списания в корзине; «Восстановить» (руководство),
// «Удалить окончательно» (только мастер-аккаунт, can_purge от сервера); отказы сервера — его текстом.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const { get, post, del, toast } = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), del: vi.fn(), toast: vi.fn(),
}))
vi.mock('@/api/client', () => ({ default: { get, post, delete: del } }))
vi.mock('@/stores/ui', () => ({ useUiStore: () => ({ toast }) }))

import TrashList from '@/pages/Trash/List.vue'
import { endpoints } from '@/api/endpoints'

const PURCHASE = {
  kind: 'purchases', id: 11, title: 'Закупка P0001 — ООО «Электро-Снаб»', object_name: 'Гостиница',
  date: '2026-01-10', amount: '15 000 UZS', deleted_at: '2026-11-26T10:00:00+05:00', deleted_by_name: 'Амаль Б',
  purge_after: '2026-12-03T10:00:00+05:00', can_restore: true, can_purge: false,
}
const WRITEOFF = {
  kind: 'writeoffs', id: 7, title: 'Списание — Кабель ВВГнг 3х2.5, 6 м', object_name: 'Медцентр 01',
  date: '2026-01-20', amount: null, deleted_at: '2026-11-26T09:00:00+05:00', deleted_by_name: null,
  purge_after: '2026-12-03T09:00:00+05:00', can_restore: true, can_purge: false,
}
const width = window.innerWidth
type El = NonNullable<ReturnType<typeof document.querySelector>>
const text = (el: El) => (el.textContent || '').replace(/\s+/g, ' ').trim()
// ячейка: строки-блоки внутри (название и сумма под ним) — через « / »; без вложенных элементов — её текст
const cell = (td: El) => (td.children.length
  ? [...td.querySelectorAll('*')].filter(e => e.children.length === 0).map(text).join(' / ') : text(td))

function serve(items: unknown[], retention = 7) {
  get.mockResolvedValue({ data: { retention_days: retention, items } })
}

async function mountAt(w: number) {
  Object.defineProperty(window, 'innerWidth', { value: w, configurable: true })
  const wrapper = mount(TrashList, { global: { stubs: { ListHeader: { props: ['subtitle'], template: '<p class="sub">{{ subtitle }}</p>' } } } })
  await flushPromises()
  return wrapper
}

describe('Корзина (D-2)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    get.mockReset(); post.mockReset(); del.mockReset(); toast.mockReset()
  })
  afterEach(() => { Object.defineProperty(window, 'innerWidth', { value: width, configurable: true }) })

  it('таблица: что, где, когда, кто отправил, когда удалится; срок хранения — от сервера', async () => {
    serve([PURCHASE, WRITEOFF], 5)
    const w = await mountAt(1366)
    expect(get).toHaveBeenCalledWith(endpoints.trash.list)
    expect(endpoints.trash.list).toMatch(/\/api\/v1\/trash\/$/)
    expect(w.find('.sub').text()).toContain('Через 5 дней они удаляются окончательно.')
    const rows = w.findAll('[data-test="trash-row"]')
    expect(rows.map(r => [...r.element.querySelectorAll('td')].map(cell))).toEqual([
      ['Закупка P0001 — ООО «Электро-Снаб» / 15 000 UZS', 'Гостиница', '10.01.2026', 'Амаль Б, 26.11.2026, 10:00',
        '03.12.2026', 'Восстановить'],
      ['Списание — Кабель ВВГнг 3х2.5, 6 м', 'Медцентр 01', '20.01.2026', '—, 26.11.2026, 09:00', '03.12.2026',
        'Восстановить'],
    ])
  })

  it('десктоп: даты не переносятся (font-mono, F-565), названия держат мин. ширину (не рвутся по буквам)', async () => {
    serve([PURCHASE])
    const w = await mountAt(1366)
    const tds = w.findAll('[data-test="trash-row"] td')
    expect([tds[2].classes('font-mono'), tds[4].classes('font-mono')]).toEqual([true, true])
    expect(tds[0].find('div').classes()).toEqual(['min-w-[14rem]', 'break-words'])
    expect(tds[1].find('div').classes()).toEqual(['min-w-[8rem]', 'break-words'])
  })

  it('«Удалить окончательно» — только где сервер разрешил (мастер-аккаунт)', async () => {
    serve([{ ...PURCHASE, can_purge: true }, WRITEOFF])
    const w = await mountAt(1366)
    expect(w.findAll('[data-test="purge"]').length).toBe(1)
    expect(w.findAll('[data-test="restore"]').length).toBe(2)
  })

  it('пустая корзина — объясняет, сколько хранится', async () => {
    serve([], 7)
    const w = await mountAt(1366)
    expect(w.find('[data-test="trash-empty"]').text())
      .toBe('Корзина пуста. Закупки и списания, отправленные в корзину, хранятся здесь 7 дней.')
  })

  it('«Восстановить» — POST на свой адрес, строка уходит, уведомление — текстом сервера', async () => {
    serve([PURCHASE, WRITEOFF])
    post.mockResolvedValue({ data: { detail: 'Закупка P0001 восстановлена.', id: 11 } })
    const w = await mountAt(1366)
    await w.findAll('[data-test="restore"]')[0].trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith(endpoints.trash.restore('purchases', 11))
    expect(endpoints.trash.restore('purchases', 11)).toMatch(/\/api\/v1\/trash\/purchases\/11\/restore\/$/)
    expect(toast).toHaveBeenCalledWith({ type: 'success', text: 'Закупка P0001 восстановлена.' })
    expect(w.findAll('[data-test="trash-row"]').length).toBe(1)
  })

  it('отказ восстановления («не хватает остатка») — текст сервера, список перечитан, строка на месте', async () => {
    serve([WRITEOFF])
    const detail = 'Не хватает остатка «Кабель» на объекте «Медцентр 01», чтобы восстановить списание 6 м: этот материал уже списан или приход удалён.'
    post.mockRejectedValue({ response: { status: 400, data: { detail, errors: {} } } })
    const w = await mountAt(1366)
    get.mockClear()
    await w.find('[data-test="restore"]').trigger('click')
    await flushPromises()
    expect(toast).toHaveBeenCalledWith({ type: 'error', text: detail })
    expect(get).toHaveBeenCalledTimes(1)
    expect(w.findAll('[data-test="trash-row"]').length).toBe(1)
  })

  it('«Удалить окончательно» — с вопросом; отказ в вопросе ничего не делает', async () => {
    serve([{ ...PURCHASE, can_purge: true }])
    del.mockResolvedValue({ data: null })
    const w = await mountAt(1366)
    const spy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await w.find('[data-test="purge"]').trigger('click')
    await flushPromises()
    expect(del).not.toHaveBeenCalled()
    await w.find('[data-test="purge"]').trigger('click')
    await flushPromises()
    expect(spy).toHaveBeenCalledWith('Удалить окончательно: Закупка P0001 — ООО «Электро-Снаб»? Вернуть будет нельзя.')
    expect(del).toHaveBeenCalledWith(endpoints.trash.purge('purchases', 11))
    expect(endpoints.trash.purge('purchases', 11)).toMatch(/\/api\/v1\/trash\/purchases\/11\/$/)
    expect(toast).toHaveBeenCalledWith({ type: 'success', text: 'Удалено окончательно' })
    expect(w.find('[data-test="trash-empty"]').exists()).toBe(true)
    spy.mockRestore()
  })

  it('390px — карточки с кнопками, без таблицы; длинное название переносится', async () => {
    serve([{ ...PURCHASE, can_purge: true }])
    const w = await mountAt(390)
    expect(w.find('table').exists()).toBe(false)
    const card = w.find('[data-test="trash-cards"] li')
    expect(card.find('.font-medium').classes()).toContain('break-words')
    const parts = [...card.element.querySelectorAll('div, button')].filter(e => e.children.length === 0).map(text)
    expect(parts).toEqual(['Закупка P0001 — ООО «Электро-Снаб»', 'Гостиница, 10.01.2026, 15 000 UZS',
      'Отправил Амаль Б 26.11.2026, 10:00. Удалится 03.12.2026.', 'Восстановить', 'Удалить окончательно'])
  })

  it('сбой загрузки — сообщение на странице', async () => {
    get.mockRejectedValue({ response: { status: 403, data: { detail: 'Корзину видит и восстанавливает только руководство.' } } })
    const w = await mountAt(1366)
    expect(w.text()).toContain('Корзину видит и восстанавливает только руководство.')
  })
})

// F-1149 (владелец 30.11: «лучше спросить, удалить ли — они сироты; понятно и компактно»): материалы, созданные при
// вводе закупок и оставшиеся без связей после очистки, — строка «Материалы без связей: N» и вопрос с галочками.
describe('Корзина · материалы без связей (F-1149)', () => {
  const O1 = { id: 501, name: 'Хомут нейлоновый 3х150', sku: 'AU-4AB72397', unit_code: 'шт', has_photo: false }
  const O2 = { id: 502, name: 'Перфокороб 40х40', sku: 'AU-0829016E', unit_code: 'м', has_photo: false }

  async function mountMaster(orphans: (unknown[] | Error)[], rows: unknown[] = [], master = true) {
    let call = 0
    get.mockImplementation((url: string) => {
      if (url === endpoints.trash.orphans) {
        const items = orphans[Math.min(call++, orphans.length - 1)]
        return items instanceof Error ? Promise.reject(items) : Promise.resolve({ data: { items } })
      }
      return Promise.resolve({ data: { retention_days: 7, items: rows } })
    })
    // setup.ts ставит общий Pinia в каждое монтирование — свой передаём последним: он и станет активным
    const pinia = createPinia()
    setActivePinia(pinia)
    const { useAuthStore } = await import('@/stores/auth')
    useAuthStore().me = { id: 1, username: 'master', is_superuser: master } as never
    Object.defineProperty(window, 'innerWidth', { value: 1366, configurable: true })
    const wrapper = mount(TrashList, { global: { plugins: [pinia],
      stubs: { ListHeader: { props: ['subtitle'], template: '<p class="sub">{{ subtitle }}</p>' } } } })
    await flushPromises()
    return wrapper
  }
  const picked = (w: Awaited<ReturnType<typeof mountAt>>) =>
    w.findAll('[data-test^="orphan-"]').filter(i => (i.element as HTMLInputElement).checked).map(i => i.attributes('data-test'))

  // setup.ts заменяет localStorage заглушками vi.fn без хранения — на время этих тестов даём им память (Map)
  const mem = new Map<string, string>()
  beforeEach(() => {
    setActivePinia(createPinia())
    get.mockReset(); post.mockReset(); del.mockReset(); toast.mockReset()
    mem.clear()
    vi.mocked(localStorage.getItem).mockImplementation((k: string) => mem.get(k) ?? null)
    vi.mocked(localStorage.setItem).mockImplementation((k: string, v: string) => { mem.set(k, String(v)) })
  })
  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { value: width, configurable: true })
    vi.mocked(localStorage.getItem).mockReset()
    vi.mocked(localStorage.setItem).mockReset()
  })

  it('мастер: строка «Материалы без связей: 2» → вопрос со списком, отмечены все; «Удалить» — выбранные', async () => {
    const w = await mountMaster([[O1, O2], [O2]])
    expect(endpoints.trash.orphans).toMatch(/\/api\/v1\/trash\/orphan-materials\/$/)
    expect(w.find('[data-test="orphans-banner"] span').text()).toBe('Материалы без связей: 2')
    expect(w.find('[data-test="orphans-open"]').text()).toBe('Разобрать')
    expect(w.find('[data-test="orphans-list"]').exists()).toBe(false)
    await w.find('[data-test="orphans-open"]').trigger('click')
    expect(w.text()).toContain('Созданы при вводе закупок, нигде не используются. Удалить?')
    expect(w.findAll('[data-test="orphans-list"] li').map(l => l.text())).toEqual(['Хомут нейлоновый 3х150, шт', 'Перфокороб 40х40, м'])
    expect(picked(w)).toEqual(['orphan-501', 'orphan-502'])
    await w.find('[data-test="orphan-502"]').setValue(false)
    expect(w.find('[data-test="orphans-delete"]').text()).toBe('Удалить (1)')
    post.mockResolvedValueOnce({ data: { deleted: 1, skipped: 0 } })
    await w.find('[data-test="orphans-delete"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith(endpoints.trash.orphansDelete, { ids: [501] })
    expect(endpoints.trash.orphansDelete).toMatch(/\/api\/v1\/trash\/orphan-materials\/delete\/$/)
    expect(toast).toHaveBeenCalledWith({ type: 'success', text: 'Удалено: 1' })
    expect(w.find('[data-test="orphans-list"]').exists()).toBe(false)
    // перечитано: осталась 502 — её не отметили, значит оставили: строка приглушена, в памяти браузера — 502
    expect(w.find('[data-test="orphans-banner"] span').text()).toBe('Оставлены материалы без связей: 1')
    expect(JSON.parse(localStorage.getItem('elom.trash.keptOrphans') || '[]')).toEqual([502])
  })

  it('сервер пропустил снова используемые — сказано в уведомлении', async () => {
    const w = await mountMaster([[O1]])
    await w.find('[data-test="orphans-open"]').trigger('click')
    post.mockResolvedValueOnce({ data: { deleted: 0, skipped: 1 } })
    await w.find('[data-test="orphans-delete"]').trigger('click')
    await flushPromises()
    expect(toast).toHaveBeenCalledWith({ type: 'success', text: 'Удалено: 0, не удалено: 1' })
  })

  it('«Оставить» — ничего не удаляет; ни одного не отмечено — «Удалить» закрыта', async () => {
    const w = await mountMaster([[O1]])
    await w.find('[data-test="orphans-open"]').trigger('click')
    await w.find('[data-test="orphan-501"]').setValue(false)
    expect((w.find('[data-test="orphans-delete"]').element as { disabled: boolean }).disabled).toBe(true)
    await w.find('[data-test="orphans-keep"]').trigger('click')
    expect(w.find('[data-test="orphans-list"]').exists()).toBe(false)
    expect(post).not.toHaveBeenCalled()
    // оставленные не напоминают, но вход остаётся (ошибочное «Оставить» обратимо); «Разобрать» — без отметок
    expect(w.find('[data-test="orphans-banner"] span').text()).toBe('Оставлены материалы без связей: 1')
    await w.find('[data-test="orphans-open"]').trigger('click')
    expect(picked(w)).toEqual([])
  })

  it('«Оставить» помнится после перезагрузки; появилась новая сирота — строка снова, отмечена только она', async () => {
    localStorage.setItem('elom.trash.keptOrphans', JSON.stringify([501]))
    const w = await mountMaster([[O1, O2]])
    expect(w.find('[data-test="orphans-banner"] span').text()).toBe('Материалы без связей: 1')
    await w.find('[data-test="orphans-open"]').trigger('click')
    expect(w.findAll('[data-test="orphans-list"] li')).toHaveLength(2)             // оставленная — в списке, без отметки
    expect(picked(w)).toEqual(['orphan-502'])
  })

  it('с фото — пометка «фото» и без отметки; одинаковые названия — с артикулом', async () => {
    const P = { ...O2, id: 503, has_photo: true }
    const D = { ...O1, id: 504, sku: 'AU-0000D504' }
    const w = await mountMaster([[O1, P, D]])
    await w.find('[data-test="orphans-open"]').trigger('click')
    expect(w.findAll('[data-test="orphans-list"] li').map(l => l.text())).toEqual([
      'Хомут нейлоновый 3х150, шт, AU-4AB72397', 'Перфокороб 40х40, м, фото', 'Хомут нейлоновый 3х150, шт, AU-0000D504'])
    expect(picked(w)).toEqual(['orphan-501', 'orphan-504'])
  })

  it('сбой удаления — ошибка, окно на месте, список перечитан', async () => {
    const w = await mountMaster([[O1], [O1]])
    await w.find('[data-test="orphans-open"]').trigger('click')
    const before = get.mock.calls.length
    post.mockRejectedValueOnce({ response: { status: 500, data: { detail: 'Сбой сервера' } } })
    await w.find('[data-test="orphans-delete"]').trigger('click')
    await flushPromises()
    expect(toast).toHaveBeenCalledWith({ type: 'error', text: 'Сбой сервера' })
    expect(w.find('[data-test="orphans-list"]').exists()).toBe(true)
    expect(get.mock.calls.slice(before).map(c => c[0])).toEqual([endpoints.trash.orphans])
    expect(localStorage.getItem('elom.trash.keptOrphans')).toBeNull()                // ничего не «оставлено»
  })

  it('сбой загрузки сирот — страница работает, строки нет', async () => {
    const w = await mountMaster([new Error('сеть')], [PURCHASE])
    expect(w.findAll('[data-test="trash-row"]')).toHaveLength(1)
    expect(w.find('[data-test="orphans-banner"]').exists()).toBe(false)
  })

  it('сирот при открытии загрузить не удалось — после очистки оставленные раньше не отмечаются', async () => {
    mem.set('elom.trash.keptOrphans', JSON.stringify([501]))
    const w = await mountMaster([new Error('сеть'), [O1, O2]], [{ ...PURCHASE, can_purge: true }])
    del.mockResolvedValue({ data: null })
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
    await w.find('[data-test="purge"]').trigger('click')
    await flushPromises()
    expect(picked(w)).toEqual(['orphan-502'])
  })

  it('очистка не удалась — вопроса нет', async () => {
    const w = await mountMaster([[O1], [O1, O2]], [{ ...PURCHASE, can_purge: true }])
    del.mockRejectedValueOnce({ response: { status: 404, data: { detail: 'В корзине такой закупки нет.' } } })
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
    await w.find('[data-test="purge"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="orphans-list"]').exists()).toBe(false)
  })

  it('после «Удалить окончательно» — сразу вопрос; отмечены только новые сироты', async () => {
    const w = await mountMaster([[O1], [O1, O2]], [{ ...PURCHASE, can_purge: true }])
    del.mockResolvedValue({ data: null })
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
    await w.find('[data-test="purge"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="orphans-list"]').exists()).toBe(true)
    expect(picked(w)).toEqual(['orphan-502'])                // O1 оставили раньше — без отметки
  })

  it('после очистки новых сирот нет — без вопроса', async () => {
    const w = await mountMaster([[O1], [O1]], [{ ...PURCHASE, can_purge: true }])
    del.mockResolvedValue({ data: null })
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
    await w.find('[data-test="purge"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="orphans-list"]').exists()).toBe(false)
  })

  it('не мастер — сирот не запрашивает и строки нет; нет сирот — строки нет', async () => {
    const w = await mountMaster([[O1]], [], false)
    expect(get.mock.calls.map(c => c[0])).toEqual([endpoints.trash.list])
    expect(w.find('[data-test="orphans-banner"]').exists()).toBe(false)
    setActivePinia(createPinia()); get.mockReset()
    const w2 = await mountMaster([[]])
    expect(w2.find('[data-test="orphans-banner"]').exists()).toBe(false)
  })
})
