import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import RecognizePhotoModal from '../RecognizePhotoModal.vue'

// F-1143 · «Заполнить по фото»: экран подтверждения. Сервер (внешняя граница — api.post) подменён ответами того же
// вида, что отдаёт POST /purchases/recognize/; проверяем, что человек видит и что уходит в форму.
const post = vi.fn()
vi.mock('@/api/client', () => ({ default: { post: (...a: unknown[]) => post(...a), get: vi.fn().mockResolvedValue({ data: { results: [] } }) } }))

const UNITS = [{ id: 3, code: 'м' }, { id: 4, code: 'шт' }]
const mat = (id: number, name: string, unit = 3) => ({ id, name, unit, unit_code: unit === 3 ? 'м' : 'шт' })
const row = (over: Record<string, unknown>) => ({
  doc_name: 'X', doc_unit: 'м', quantity: '10.000', price: '112.00', price_net: '100.00', amount_doc: '1120.00',
  amount: '1120.00', vat_rate: '12', warnings: [], unit: 3, unit_code: 'м', material: null, match: 'none',
  candidates: [], ...over,
})
const RESULT = {
  table_found: true, page_flattened: false, token: 'подпись-названий',
  summary: { prices_include_vat: 'no', vat_rate: '12.00', total_doc: '52080000.63', total_rows: '52080000.63',
    total_system: '52080000.00', total_mismatch: false, vat_unclear: false, model: 'claude-haiku-5-5', second_look: false },
  items: [
    row({ doc_name: 'Кабель ВВГнг(A)-LS 3x4', material: mat(7, 'Кабель ВВГнг(А)-LS 3х4'), match: 'alias_supplier' }),
    // кандидат в другой единице (шт), чем в документе (м): в форму уходит единица МАТЕРИАЛА (F-802 — база)
    row({ doc_name: 'Труба гофр. ПВХ d20', candidates: [{ ...mat(8, 'Труба гофрированная ПВХ 20 мм', 4), score: 0.71 }] }),
    row({ doc_name: 'Профиль 30x30', quantity: null, warnings: ['Нет количества'] }),
  ],
}

function mountModal() {
  return mount(RecognizePhotoModal, {
    props: { modelValue: true, supplierId: 5, units: UNITS },
    global: { stubs: { MaterialSearchSelect: true } },
    attachTo: document.body,
  })
}
type W = ReturnType<typeof mountModal>

async function pickFile(w: W, name = 'doc.jpg', size?: number) {
  const input = w.find('[data-testid="recognize-file"]')
  const file = new File(['jpeg'], name, { type: 'image/jpeg' })
  if (size !== undefined) { Object.defineProperty(file, 'size', { value: size }) }
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await flushPromises()
  return file
}

const sentForm = (i = 0) => post.mock.calls[i][1] as FormData
const sel = (w: W, i: number) => w.find(`[data-testid="recognize-choice-${i}"]`)
const applyBtn = (w: W) => w.find('[data-testid="recognize-apply"]').element as { disabled: boolean; textContent: string | null }

describe('RecognizePhotoModal (F-1143)', () => {
  beforeEach(() => { setActivePinia(createPinia()); post.mockReset(); document.body.innerHTML = '' })

  it('отправляет фото с поставщиком и показывает итог документа, разницу округления и строки', async () => {
    post.mockResolvedValueOnce({ data: RESULT })
    const w = mountModal()
    const file = await pickFile(w)
    expect(post).toHaveBeenCalledTimes(1)
    expect(post.mock.calls[0][0]).toBe('/purchases/recognize/')
    expect(sentForm().get('file')).toBe(file)
    expect(sentForm().get('supplier')).toBe('5')
    expect(sentForm().get('whole_page')).toBeNull()
    expect((post.mock.calls[0][2] as { timeout: number }).timeout).toBeGreaterThanOrEqual(60000)
    const sum = w.find('[data-testid="recognize-summary"]').text().replace(/\s/g, '')
    expect(sum).toContain('Итогдокумента52080000,63')
    expect(sum).toContain('Взакупкебудет52080000,00')
    expect(sum).toContain('Разница0,63')
    expect(w.findAll('[data-testid="recognize-rows"] > li')).toHaveLength(3)
    // предложение памяти выбрано сразу; без точного совпадения — явный выбор (ревью-33 L12: не «новый» по умолчанию)
    expect((sel(w, 0).element as HTMLSelectElement).value).toBe('m:7')
    expect(sel(w, 0).classes()).toContain('select-success')                 // F-1147: успех — рамка, без текста
    expect(w.find('[data-testid="recognize-note-0"]').exists()).toBe(false)
    expect((sel(w, 1).element as HTMLSelectElement).value).toBe('')
    expect(sel(w, 1).text()).toContain('≈ Труба гофрированная ПВХ 20 мм (71 %)')
    expect(w.text()).toContain('Выберите материал из справочника, новый материал или «Пропустить строку»')
  })

  it('строку без количества нельзя подставить — кнопка закрыта, пока её не пропустят', async () => {
    post.mockResolvedValueOnce({ data: RESULT })
    const w = mountModal()
    await pickFile(w)
    await sel(w, 1).setValue('new')
    expect(applyBtn(w).disabled).toBe(true)
    expect(w.text()).toContain('Нет количества — строку нельзя подставить')
    await sel(w, 2).setValue('skip')
    expect(applyBtn(w).disabled).toBe(false)
    expect(applyBtn(w).textContent).toContain('Подставить в форму (2)')
  })

  it('«Подставить»: материал из памяти, кандидат (единица материала), новый с единицей; ставка, фото и подпись', async () => {
    post.mockResolvedValueOnce({ data: { ...RESULT, items: [...RESULT.items.slice(0, 2), row({ doc_name: 'Хомут', unit: null })] } })
    const w = mountModal()
    const file = await pickFile(w)
    await sel(w, 1).setValue('m:8')
    await sel(w, 2).setValue('new')
    expect(applyBtn(w).disabled).toBe(true)                                // у нового нет единицы
    await w.find('[data-testid="recognize-unit-2"]').setValue('4')
    await w.find('[data-testid="recognize-apply"]').trigger('click')
    const [rows, meta] = w.emitted('apply')![0] as [unknown[], { vatRate: number | null; file: File | null; token: string }]
    expect(rows).toEqual([
      { doc_name: 'Кабель ВВГнг(A)-LS 3x4', material: 7, material_name: null, unit: 3, quantity: '10.000', price: '112.00' },
      { doc_name: 'Труба гофр. ПВХ d20', material: 8, material_name: null, unit: 4, quantity: '10.000', price: '112.00' },
      { doc_name: 'Хомут', material: null, material_name: 'Хомут', unit: 4, quantity: '10.000', price: '112.00' },
    ])
    expect(meta).toEqual({ vatRate: 12, file, token: 'подпись-названий' })
    expect(w.emitted('update:modelValue')!.at(-1)).toEqual([false])
  })

  it('ревью-33 M5: единица похожего материала ≠ единице в документе — предупреждение (F-802, без пересчёта)', async () => {
    post.mockResolvedValueOnce({ data: RESULT })
    const w = mountModal()
    await pickFile(w)
    expect(w.find('[data-testid="recognize-unit-note-1"]').exists()).toBe(false)
    await sel(w, 1).setValue('m:8')
    expect(w.find('[data-testid="recognize-unit-note-1"]').text())
      .toBe('В документе «м», у материала — «шт»: количество вводится в единице материала — проверьте')
    expect(w.find('[data-testid="recognize-unit-note-0"]').exists()).toBe(false)   // м = м
  })

  it('один материал в двух строках — подставить нельзя (форма всё равно отклонит)', async () => {
    post.mockResolvedValueOnce({ data: { ...RESULT, items: [RESULT.items[0], row({ doc_name: 'Кабель 3x4 (2)', material: mat(7, 'Кабель ВВГнг(А)-LS 3х4'), match: 'name' })] } })
    const w = mountModal()
    await pickFile(w)
    expect(applyBtn(w).disabled).toBe(true)
    expect(w.text()).toContain('Этот материал выбран и в другой строке')
    await sel(w, 1).setValue('skip')
    expect(applyBtn(w).disabled).toBe(false)
  })

  it('материал, который уже есть в позициях формы, второй раз подставить нельзя', async () => {
    post.mockResolvedValueOnce({ data: { ...RESULT, items: [RESULT.items[0]] } })
    const w = mount(RecognizePhotoModal, {
      props: { modelValue: true, supplierId: 5, units: UNITS, existingMaterialIds: [7] },
      global: { stubs: { MaterialSearchSelect: true } }, attachTo: document.body,
    })
    await pickFile(w as unknown as W)
    expect(applyBtn(w as unknown as W).disabled).toBe(true)
    expect(w.text()).toContain('Этот материал уже есть в позициях формы')
  })

  it('таблица не найдена — спрашивает и шлёт весь лист только по согласию', async () => {
    post.mockResolvedValueOnce({ data: { table_found: false, needs_confirmation: true, detail: 'Не удалось отделить таблицу. Отправить?' } })
    post.mockResolvedValueOnce({ data: { ...RESULT, table_found: false } })
    const w = mountModal()
    await pickFile(w)
    expect(w.find('[data-testid="recognize-ask"]').text()).toContain('Не удалось отделить таблицу')
    expect(post).toHaveBeenCalledTimes(1)
    await w.find('[data-testid="recognize-whole-page"]').trigger('click')
    await flushPromises()
    expect(sentForm(1).get('whole_page')).toBe('1')
    expect(w.text()).toContain('Таблица не была вырезана — распознан весь лист')
  })

  it('ошибки: текст сервера; ответы nginx 413/504 без JSON — понятный текст; нет связи; файл > 20 МБ не шлём', async () => {
    const w = mountModal()
    post.mockRejectedValueOnce({ response: { status: 504, data: { detail: 'Распознавание заняло слишком долго', code: 'timeout' } } })
    await pickFile(w)
    expect(w.find('[data-testid="recognize-error"]').text()).toBe('Распознавание заняло слишком долго')
    post.mockRejectedValueOnce({ response: { status: 504, data: '<html>Gateway Time-out</html>' } })
    await pickFile(w)
    expect(w.find('[data-testid="recognize-error"]').text()).toContain('сфотографируйте таблицу частями')
    post.mockRejectedValueOnce({ response: { status: 413, data: '<html>Request Entity Too Large</html>' } })
    await pickFile(w)
    expect(w.find('[data-testid="recognize-error"]').text()).toContain('Файл больше 20 МБ')
    post.mockRejectedValueOnce(new Error('Network Error'))
    await pickFile(w)
    expect(w.find('[data-testid="recognize-error"]').text()).toBe('Нет связи с сервером — проверьте интернет и попробуйте ещё раз')
    post.mockReset()
    await pickFile(w, 'big.jpg', 21 * 1024 * 1024)
    expect(post).not.toHaveBeenCalled()
    expect(w.find('[data-testid="recognize-error"]').text()).toContain('Файл больше 20 МБ')
  })

  // F-1147 (владелец 30.11): «вместо текста поле подсветить зелёным при успешном, если не успешно — текст»
  const MARKS = ['select-success', 'select-warning', 'select-error']
  const marks = (w: W, i: number) => sel(w, i).classes().filter((c) => MARKS.includes(c))
  const note = (w: W, i: number) => w.find(`[data-testid="recognize-note-${i}"]`)

  it('F-1147: точное совпадение (название или память этого поставщика) — зелёная рамка, текста нет', async () => {
    post.mockResolvedValueOnce({ data: { ...RESULT, items: [
      RESULT.items[0],                                                            // запомнено у этого поставщика
      row({ doc_name: 'Хомут 4,8x200', material: mat(9, 'Хомут 4,8×200', 4), match: 'name' }),
    ] } })
    const w = mountModal()
    await pickFile(w)
    expect([marks(w, 0), marks(w, 1)]).toEqual([['select-success'], ['select-success']])
    expect([note(w, 0).exists(), note(w, 1).exists()]).toEqual([false, false])
    expect(sel(w, 1).attributes('title')).toBe('Хомут 4,8×200')                // полное название — подсказкой
  })

  it('F-1147: не уверены — жёлтая рамка и текст: память другого поставщика; выбран похожий', async () => {
    post.mockResolvedValueOnce({ data: { ...RESULT, items: [
      row({ doc_name: 'Гофра 20', material: mat(10, 'Гофра ПВХ 20'), match: 'alias' }),
      RESULT.items[1],
    ] } })
    const w = mountModal()
    await pickFile(w)
    expect(marks(w, 0)).toEqual(['select-warning'])
    expect(note(w, 0).text()).toBe('Гофра ПВХ 20 (м) — запомнено у другого поставщика — проверьте')
    expect(note(w, 0).classes()).toContain('text-warning')
    await sel(w, 1).setValue('m:8')
    expect(marks(w, 1)).toEqual(['select-warning'])
    expect(note(w, 1).text()).toBe('Труба гофрированная ПВХ 20 мм (шт) — похожее название — проверьте')
    expect(note(w, 1).classes()).toContain('text-warning')
  })

  it('F-1147: выбран не предложенный материал — жёлтая рамка, даже если предложенный совпал по названию', async () => {
    // сейчас сервер шлёт похожие только без совпадения; зелёная рамка — лишь для того материала, что он предложил
    post.mockResolvedValueOnce({ data: { ...RESULT, items: [row({ doc_name: 'Хомут', material: mat(9, 'Хомут', 4),
      match: 'name', candidates: [{ ...mat(8, 'Хомут нейлоновый', 4), score: 0.7 }] })] } })
    const w = mountModal()
    await pickFile(w)
    expect(marks(w, 0)).toEqual(['select-success'])
    await sel(w, 0).setValue('m:8')
    expect(marks(w, 0)).toEqual(['select-warning'])
    expect(note(w, 0).text()).toBe('Хомут нейлоновый (шт) — похожее название — проверьте')
  })

  it('F-1147: единица предложенного материала ≠ единице документа — пометка (сервер её больше не шлёт)', async () => {
    post.mockResolvedValueOnce({ data: { ...RESULT, items: [row({ doc_name: 'Хомут', material: mat(9, 'Хомут', 4), match: 'name' })] } })
    const w = mountModal()
    await pickFile(w)
    expect(marks(w, 0)).toEqual(['select-success'])                         // материал — точно он; единицу — проверить
    expect(w.find('[data-testid="recognize-unit-note-0"]').text())
      .toBe('В документе «м», у материала — «шт»: количество вводится в единице материала — проверьте')
  })

  it('ревью-36 MED-2: единица документа не нашлась в справочнике — у зелёной строки видна единица материала', async () => {
    post.mockResolvedValueOnce({ data: { ...RESULT, items: [row({ doc_name: 'Болт М8', doc_unit: 'ящик', unit: null,
      unit_code: null, material: mat(9, 'Болт М8', 4), match: 'name' })] } })
    const w = mountModal()
    await pickFile(w)
    expect(marks(w, 0)).toEqual(['select-success'])
    expect(w.find('[data-testid="recognize-unit-note-0"]').text())
      .toBe('В документе «ящик», у материала — «шт»: количество вводится в единице материала — проверьте')
  })

  it('ревью-36: память другого поставщика — знак «≈», а не «✓» (не только цвет); точное — «✓»', async () => {
    post.mockResolvedValueOnce({ data: { ...RESULT, items: [
      row({ doc_name: 'Гофра 20', material: mat(10, 'Гофра ПВХ 20'), match: 'alias' }), RESULT.items[0]] } })
    const w = mountModal()
    await pickFile(w)
    expect(sel(w, 0).find('option[value="m:10"]').text()).toBe('≈ Гофра ПВХ 20')
    expect(sel(w, 1).find('option[value="m:7"]').text()).toBe('✓ Кабель ВВГнг(А)-LS 3х4')
  })

  it('ревью-36: «Найти в справочнике…» без выбранного материала — красная рамка, как пустой выбор', async () => {
    post.mockResolvedValueOnce({ data: RESULT })
    const w = mountModal()
    await pickFile(w)
    await sel(w, 1).setValue('search')
    expect(marks(w, 1)).toEqual(['select-error'])
    expect(w.text()).toContain('Выберите материал из справочника')
  })

  it('F-1147: материал не выбран — красная рамка; выбор пропуска — без подсветки', async () => {
    post.mockResolvedValueOnce({ data: RESULT })
    const w = mountModal()
    await pickFile(w)
    expect(marks(w, 1)).toEqual(['select-error'])
    expect(note(w, 1).exists()).toBe(false)
    await sel(w, 1).setValue('skip')
    expect(marks(w, 1)).toEqual([])
  })

  it('F-1147: совпадение, но материал уже в другой строке или в форме — красная рамка, не зелёная', async () => {
    post.mockResolvedValueOnce({ data: { ...RESULT, items: [RESULT.items[0],
      row({ doc_name: 'Кабель 3x4 (2)', material: mat(7, 'Кабель ВВГнг(А)-LS 3х4'), match: 'name' })] } })
    const w = mountModal()
    await pickFile(w)
    expect([marks(w, 0), marks(w, 1)]).toEqual([['select-error'], ['select-error']])
    await sel(w, 1).setValue('skip')
    expect(marks(w, 0)).toEqual(['select-success'])
    const w2 = mount(RecognizePhotoModal, {
      props: { modelValue: true, supplierId: 5, units: UNITS, existingMaterialIds: [7] },
      global: { stubs: { MaterialSearchSelect: true } }, attachTo: document.body,
    }) as unknown as W
    post.mockResolvedValueOnce({ data: { ...RESULT, items: [RESULT.items[0]] } })
    await pickFile(w2)
    expect(marks(w2, 0)).toEqual(['select-error'])
  })

  it('F-1147: новый материал — без подсветки и с текстом; не выбрана единица — красная рамка у единицы', async () => {
    post.mockResolvedValueOnce({ data: { ...RESULT, items: [row({ doc_name: 'Хомут', unit: null })] } })
    const w = mountModal()
    await pickFile(w)
    await sel(w, 0).setValue('new')
    expect(marks(w, 0)).toEqual([])
    expect(note(w, 0).text()).toBe('Будет создан материал «Хомут»')
    const unit = w.find('[data-testid="recognize-unit-0"]')
    expect(unit.classes()).toContain('select-error')
    await unit.setValue('4')
    expect(unit.classes()).not.toContain('select-error')
  })

  it('несходящийся итог и неясный НДС — заметные предупреждения; ожидание объявляется диктору', async () => {
    let resolve: (v: unknown) => void = () => {}
    post.mockReturnValueOnce(new Promise((r) => { resolve = r }))
    const w = mountModal()
    await pickFile(w)
    const busy = w.find('[data-testid="recognize-busy"]')
    expect([busy.attributes('role'), busy.attributes('aria-live')]).toEqual(['status', 'polite'])
    resolve({ data: { ...RESULT, summary: { ...RESULT.summary, total_mismatch: true, vat_unclear: true } } })
    await flushPromises()
    expect(w.find('[data-testid="recognize-mismatch"]').text()).toContain('не сходится с итогом документа')
    expect(w.find('[data-testid="recognize-vat-unclear"]').text()).toContain('не понять ставку НДС')
  })
})
