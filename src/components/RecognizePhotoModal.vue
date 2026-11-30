<!-- F-1143 · «Заполнить по фото» (владелец 28.11): фото/скан документа поставщика → сервер сам вырезает таблицу →
     модель переписывает строки → сервер сопоставляет со справочником (память соответствий, ключ имени, похожие) →
     здесь человек подтверждает или выбирает материал в один тап → «Подставить в форму». Сохраняет обычная форма со
     всеми проверками; сам этот экран ничего не пишет. -->
<template>
  <Modal :model-value="modelValue" title="Заполнить по фото документа" size="4xl" @update:model-value="close">
    <div class="grid gap-3">
      <div v-if="!result && !busy">
        <label class="label py-1" for="recognize-file"><span class="label-text">Фото или скан накладной, счёта, договора</span></label>
        <input
          id="recognize-file" ref="fileInput" type="file" accept="image/*"
          class="file-input file-input-bordered w-full" data-testid="recognize-file"
          @change="onFileChange"
        />
        <p class="text-xs text-muted mt-1">
          Снимите таблицу целиком, при хорошем свете, лучше сверху. Длинную таблицу (больше ~60 строк) — частями.
          Сервер сам вырезает таблицу и отправляет на распознавание только её; если отделить не получится — спросит.
        </p>
      </div>

      <div v-if="busy" class="flex items-center gap-2 text-sm text-muted" role="status" aria-live="polite"
           data-testid="recognize-busy">
        <span class="loading loading-spinner loading-sm" /> Распознаю таблицу — обычно 10–20 секунд, не дольше минуты…
      </div>

      <div v-if="askWholePage && !busy" class="alert alert-warning text-sm flex flex-col items-start gap-2" data-testid="recognize-ask">
        <span>{{ askWholePage }}</span>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn btn-sm btn-warning" data-testid="recognize-whole-page" @click="send(true)">Отправить весь лист</button>
          <button type="button" class="btn btn-sm btn-outline" @click="reset">Выбрать другое фото</button>
        </div>
      </div>

      <div v-if="error && !busy" class="alert alert-error py-2 text-sm break-words" role="alert" data-testid="recognize-error">{{ error }}</div>

      <template v-if="result && !busy">
        <div class="bg-base-200/60 rounded-lg p-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm" data-testid="recognize-summary">
          <span class="text-muted">Позиций</span><span class="font-mono text-right">{{ rows.length }}</span>
          <template v-if="result.summary.total_doc">
            <span class="text-muted">Итог документа</span><span class="font-mono text-right">{{ money(result.summary.total_doc) }}</span>
          </template>
          <span class="text-muted">Сумма строк</span><span class="font-mono text-right">{{ money(result.summary.total_rows) }}</span>
          <span class="text-muted">В закупке будет</span><span class="font-mono text-right">{{ money(result.summary.total_system) }}</span>
          <span v-if="roundingDiff" class="col-span-2 text-xs text-muted">
            Разница {{ roundingDiff }} — цена в закупке хранится до тийина (цена = сумма строки / количество).
          </span>
          <span v-if="result.summary.total_mismatch" class="col-span-2 text-xs text-warning font-semibold" data-testid="recognize-mismatch">
            Сумма строк не сходится с итогом документа — проверьте количество и цены.
          </span>
          <span v-if="!result.table_found" class="col-span-2 text-xs text-muted">Таблица не была вырезана — распознан весь лист.</span>
          <span v-if="result.summary.vat_unclear" class="col-span-2 text-xs text-warning font-semibold" data-testid="recognize-vat-unclear">
            По документу не понять ставку НДС (или с НДС ли цены) — проверьте цены: в закупку идёт цена с НДС.
          </span>
        </div>

        <ol class="grid gap-2" data-testid="recognize-rows">
          <li v-for="(r, i) in rows" :key="i" class="border border-base-300 rounded-lg p-3 grid gap-2"
              :class="{ 'opacity-60': r.choice === 'skip' }">
            <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span class="font-medium break-words min-w-0">{{ i + 1 }}. {{ r.src.doc_name }}</span>
              <span class="text-sm font-mono whitespace-nowrap">
                {{ r.src.quantity ? num(r.src.quantity) : '—' }} {{ r.src.doc_unit }} × {{ r.src.price ? money(r.src.price) : '—' }}
              </span>
            </div>
            <div class="grid gap-1">
              <label class="sr-only" :for="`recognize-choice-${i}`">Материал для строки {{ i + 1 }}</label>
              <!-- F-1147: точное совпадение — зелёная рамка без текста; не уверены — жёлтая + текст; нужен выбор — красная -->
              <select :id="`recognize-choice-${i}`" v-model="r.choice" class="select select-bordered select-sm w-full"
                      :class="MARK_CLASS[mark(r)]" :title="chosenMaterial(r)?.name"
                      :data-testid="`recognize-choice-${i}`">
                <option value="" disabled>— выберите материал —</option>
                <!-- «✓» — уверены; «≈» — проверьте (память другого поставщика, похожие): знак, а не только цвет -->
                <option v-if="r.src.material" :value="`m:${r.src.material.id}`">{{ r.src.match === 'alias' ? '≈' : '✓' }} {{ r.src.material.name }}</option>
                <option v-for="c in r.src.candidates" :key="c.id" :value="`m:${c.id}`">≈ {{ c.name }} ({{ Math.round(c.score * 100) }} %)</option>
                <option value="new">Новый материал (как в документе)</option>
                <option value="search">Найти в справочнике…</option>
                <option value="skip">Пропустить строку</option>
              </select>
              <!-- §6b: нативный select обрезает длинное — полное название строкой под ним, но только у «проверьте» и нового
                   (F-1147, владелец: у точного совпадения текста нет; название документа — в заголовке строки, на
                   десктопе — подсказка title) -->
              <p v-if="choiceNote(r)" class="text-xs break-words" :class="mark(r) === 'check' ? 'text-warning' : 'text-muted'"
                 :data-testid="`recognize-note-${i}`">{{ choiceNote(r) }}</p>
              <MaterialSearchSelect v-if="r.choice === 'search'" v-model="r.searched" size="sm"
                                    placeholder="— начните вводить название —" @change="(m) => onSearched(r, m)" />
              <div v-if="r.choice === 'new'" class="flex items-center gap-2">
                <label class="text-xs text-muted" :for="`recognize-unit-${i}`">Единица</label>
                <select :id="`recognize-unit-${i}`" v-model.number="r.unit" class="select select-bordered select-sm"
                        :class="{ 'select-error': !r.unit }" :data-testid="`recognize-unit-${i}`">
                  <option :value="0">— выберите —</option>
                  <option v-for="u in units" :key="u.id" :value="u.id">{{ u.code }}</option>
                </select>
              </div>
            </div>
            <ul v-if="r.src.warnings.length || unitNote(r)" class="text-xs text-warning list-disc pl-4">
              <li v-for="(w, k) in r.src.warnings" :key="k" class="break-words">{{ w }}</li>
              <li v-if="unitNote(r)" class="break-words" :data-testid="`recognize-unit-note-${i}`">{{ unitNote(r) }}</li>
            </ul>
            <p v-if="r.choice !== 'skip' && rowProblem(r)" class="text-xs text-error">{{ rowProblem(r) }}</p>
          </li>
        </ol>
      </template>

      <div class="flex flex-wrap justify-end gap-2 mt-1">
        <button type="button" class="btn btn-outline" :disabled="busy" @click="close(false)">Отмена</button>
        <button v-if="result" type="button" class="btn btn-primary" :disabled="busy || !ready"
                data-testid="recognize-apply" @click="apply">
          Подставить в форму ({{ chosenCount }})
        </button>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Modal from '@/components/Modal.vue'
import MaterialSearchSelect from '@/components/MaterialSearchSelect.vue'
import api from '@/api/client'
import { normalizeDecimalInput } from '@/utils/numberInput'

export interface RecognizedMaterial { id: number; name: string; unit: number; unit_code: string }
export interface RecognizedRow {
  doc_name: string; doc_unit: string
  quantity: string | null; price: string | null; price_net: string | null
  amount_doc: string | null; amount: string | null; vat_rate: string | null
  warnings: string[]
  unit: number | null; unit_code: string | null
  material: RecognizedMaterial | null
  match: 'alias_supplier' | 'alias' | 'name' | 'none'
  candidates: Array<RecognizedMaterial & { score: number }>
}
export interface RecognizeResult {
  table_found: boolean
  page_flattened: boolean
  summary: { prices_include_vat: string; vat_rate: string | null; total_doc: string | null; total_rows: string
    total_system: string; total_mismatch: boolean; vat_unclear: boolean; model: string; second_look: boolean }
  items: RecognizedRow[]
  token: string
}
/** Что уходит в форму: материал из справочника (material) или новый (material_name + unit). */
export interface AppliedRow {
  doc_name: string; material: number | null; material_name: string | null; unit: number
  quantity: string; price: string
}

interface UiRow { src: RecognizedRow; choice: string; unit: number; searched: number | null; searchedUnit: number }

const props = defineProps<{ modelValue: boolean; supplierId?: number | null; units: Array<{ id: number; code: string }>
  existingMaterialIds?: number[] }>()
const emit = defineEmits<{
  'update:modelValue': [v: boolean]
  apply: [rows: AppliedRow[], meta: { vatRate: number | null; file: File | null; token: string }]
}>()

const fileInput = ref<HTMLInputElement | null>(null)
const file = ref<File | null>(null)
const busy = ref(false)
const error = ref('')
const askWholePage = ref('')
const result = ref<RecognizeResult | null>(null)
const rows = ref<UiRow[]>([])

function reset() {
  file.value = null; busy.value = false; error.value = ''; askWholePage.value = ''; result.value = null; rows.value = []
  if (fileInput.value) { fileInput.value.value = '' }
}
watch(() => props.modelValue, (open) => { if (open) { reset() } })

function close(v = false) {
  if (busy.value) { return }
  emit('update:modelValue', v)
}

const MAX_BYTES = 20 * 1024 * 1024   // = лимит сервера и nginx

function onFileChange(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) { return }
  error.value = ''
  if (f.size > MAX_BYTES) {   // ревью-33 L8: не гоняем 20+ МБ по сети ради отказа
    error.value = 'Файл больше 20 МБ — сфотографируйте документ с обычным качеством камеры'
    return
  }
  file.value = f
  void send(false)
}

function errText(e: unknown): string {
  const resp = (e as { response?: { status?: number; data?: Record<string, unknown> } })?.response
  const detail = resp?.data?.detail
  if (typeof detail === 'string' && detail) { return detail }
  if (!resp) { return 'Нет связи с сервером — проверьте интернет и попробуйте ещё раз' }
  // ответы nginx (HTML, без detail): 413 — файл, 502/504 — распознавание не уложилось во время
  if (resp.status === 413) { return 'Файл больше 20 МБ — сфотографируйте документ с обычным качеством камеры' }
  if (resp.status === 502 || resp.status === 504) {
    return 'Распознавание заняло слишком долго — сфотографируйте таблицу частями (примерно до 60 строк на снимок)'
  }
  return 'Не удалось распознать фото — заполните позиции вручную'
}

async function send(wholePage: boolean) {
  if (!file.value) { return }
  busy.value = true; error.value = ''; askWholePage.value = ''
  const fd = new FormData()
  fd.append('file', file.value)
  if (props.supplierId) { fd.append('supplier', String(props.supplierId)) }
  if (wholePage) { fd.append('whole_page', '1') }
  try {
    const { data } = await api.post<RecognizeResult & { needs_confirmation?: boolean; detail?: string }>(
      '/purchases/recognize/', fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 70000 })
    if (data.needs_confirmation) {
      askWholePage.value = data.detail || 'Таблица на снимке не найдена. Отправить весь лист?'
      return
    }
    result.value = data
    rows.value = data.items.map((src) => ({
      src,
      // ревью-33 L12: без точного совпадения — явный выбор (не «новый» по умолчанию: плодил почти-дубли)
      choice: src.material ? `m:${src.material.id}` : '',
      unit: src.unit ?? 0,
      searched: null,
      searchedUnit: 0,
    }))
  } catch (e) {
    error.value = errText(e)
  } finally {
    busy.value = false
  }
}

function onSearched(r: UiRow, m: { id: number; default_unit?: number | null } | null) {
  r.searched = m ? m.id : null
  r.searchedUnit = m?.default_unit ?? 0
}

/** F-1147: подсветка выбора материала. ok — материал найден точно (название или память этого поставщика; можно ли
 *  подставить саму строку — отдельно, rowProblem: нет количества/цены — красный текст); check — не уверены (память
 *  другого поставщика, выбран похожий); error — нужен выбор (в т. ч. поиск без выбранного) или материал уже занят
 *  (другая строка, позиции формы); '' — новый, пропуск, найденный поиском (выбран человеком). */
type Mark = 'ok' | 'check' | 'error' | ''
const MARK_CLASS: Record<Mark, string> = { ok: 'select-success', check: 'select-warning', error: 'select-error', '': '' }

function mark(r: UiRow): Mark {
  if (r.choice === '' || (r.choice === 'search' && !r.searched)) { return 'error' }
  if (r.choice === 'skip') { return '' }
  if (conflict(r)) { return 'error' }
  const m = chosenMaterial(r)
  if (!m) { return '' }
  const sure = r.src.material?.id === m.id && (r.src.match === 'name' || r.src.match === 'alias_supplier')
  return sure ? 'ok' : 'check'
}

/** Текст под выбором — только когда есть что сказать: «не уверены» (с полным названием — §6b) и новый материал. */
function choiceNote(r: UiRow): string {
  if (r.choice === 'new') { return `Будет создан материал «${r.src.doc_name}»` }
  const m = chosenMaterial(r)
  if (!m || mark(r) !== 'check') { return '' }
  const why = r.src.material?.id === m.id ? 'запомнено у другого поставщика — проверьте' : 'похожее название — проверьте'
  return `${m.name} (${m.unit_code}) — ${why}`
}

/** Единица выбранного материала ≠ единице в документе (F-802: количество — в единице материала, пересчёта нет). */
function unitNote(r: UiRow): string {
  if (r.choice === 'skip') { return '' }
  let unitId: number | null = null
  if (r.choice === 'search') { unitId = r.searched ? r.searchedUnit || null : null }
  else { unitId = chosenMaterial(r)?.unit ?? null }
  if (!unitId || unitId === r.src.unit) { return '' }
  // ревью-36 MED-2: единица документа не нашлась в справочнике («ящик») — у зелёной строки единица материала иначе
  // нигде не видна, а количество уйдёт в ней (F-802, без пересчёта)
  if (r.src.unit === null && !r.src.doc_unit) { return '' }
  const code = props.units.find((u) => u.id === unitId)?.code ?? '?'
  return `В документе «${r.src.doc_unit}», у материала — «${code}»: количество вводится в единице материала — проверьте`
}

function chosenMaterial(r: UiRow): RecognizedMaterial | null {
  if (!r.choice.startsWith('m:')) { return null }
  const id = Number(r.choice.slice(2))
  return r.src.material?.id === id ? r.src.material : (r.src.candidates.find((c) => c.id === id) ?? null)
}

function rowProblem(r: UiRow): string {
  // сначала то, что в самой строке не так (выбор материала её не спасёт), потом — выбор
  if (!r.src.quantity) { return 'Нет количества — строку нельзя подставить (пропустите или введите вручную в форме)' }
  if (r.src.price === null) { return 'Нет цены — строку нельзя подставить' }
  if (r.choice === '') { return 'Выберите материал из справочника, новый материал или «Пропустить строку»' }
  const c = conflict(r)
  if (c) { return c }
  if (r.choice === 'new' && !r.unit) { return 'Выберите единицу нового материала' }
  if (r.choice === 'search' && !r.searched) { return 'Выберите материал из справочника' }
  return ''
}

/** Выбранный материал уже занят: есть в позициях формы или выбран в другой строке (в закупке — один раз). */
function conflict(r: UiRow): string {
  const mid = r.choice === 'search' ? r.searched : chosenMaterial(r)?.id
  if (!mid) { return '' }
  if ((props.existingMaterialIds ?? []).includes(mid)) {
    return 'Этот материал уже есть в позициях формы — поправьте количество там или пропустите строку'
  }
  if (chosen.value.some((o) => o !== r && (o.choice === 'search' ? o.searched : chosenMaterial(o)?.id) === mid)) {
    return 'Этот материал выбран и в другой строке — в закупке он может быть только один раз (сложите количество или пропустите строку)'
  }
  return ''
}

const chosen = computed(() => rows.value.filter((r) => r.choice !== 'skip'))
const chosenCount = computed(() => chosen.value.length)
const ready = computed(() => chosenCount.value > 0 && chosen.value.every((r) => !rowProblem(r)))

const roundingDiff = computed(() => {
  const s = result.value?.summary
  if (!s) { return '' }
  const d = Math.round((Number(s.total_rows) - Number(s.total_system)) * 100) / 100
  return d ? money(String(d)) : ''
})

function apply() {
  const out: AppliedRow[] = chosen.value.map((r) => {
    const base = { doc_name: r.src.doc_name, quantity: r.src.quantity as string, price: r.src.price as string }
    if (r.choice === 'new') { return { ...base, material: null, material_name: r.src.doc_name, unit: r.unit } }
    if (r.choice === 'search') { return { ...base, material: r.searched, material_name: null, unit: r.searchedUnit } }
    const m = chosenMaterial(r) as RecognizedMaterial
    return { ...base, material: m.id, material_name: null, unit: m.unit }
  })
  const rate = Number(normalizeDecimalInput(result.value?.summary.vat_rate ?? ''))
  emit('apply', out, { vatRate: Number.isFinite(rate) && result.value?.summary.vat_rate ? rate : null, file: file.value,
    token: result.value?.token ?? '' })
  emit('update:modelValue', false)
}

const fmt = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function money(v: string | null): string { return v === null ? '—' : fmt.format(Number(v)) }
function num(v: string): string { return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(Number(v)) }
</script>
