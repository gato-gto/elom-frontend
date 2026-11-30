<template>
  <div class="list-container space-y-6">
    <!-- D-2 (корзина, 26.11): закупки и списания, отправленные в корзину. Видит и восстанавливает руководство;
         окончательно удаляет мастер-аккаунт или таймер через N дней (сервер). -->
    <ListHeader
      title="Корзина"
      :subtitle="`Закупки и списания, отправленные в корзину. В списках, остатках и отчётах их нет. Через ${store.retentionDays} дней они удаляются окончательно.`"
      :show-create="false"
    />

    <!-- F-1149 (владелец: «лучше спросить, удалить ли — они сироты; понятно и компактно»): материалы, созданные при
         вводе закупок и оставшиеся без связей после очистки корзины. Только мастер-аккаунт. -->
    <div v-if="master && store.orphans.length" data-test="orphans-banner"
         class="rounded-lg border border-base-300 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
      <!-- ревью-37 р2: всё оставлено — строка приглушена, но вход в список остаётся (ошибочное «Оставить» обратимо) -->
      <span v-if="pending.length" class="text-sm">Материалы без связей: {{ pending.length }}</span>
      <span v-else class="text-sm text-muted">Оставлены материалы без связей: {{ store.orphans.length }}</span>
      <button class="btn btn-sm" :class="pending.length ? 'btn-outline' : 'btn-ghost'" data-test="orphans-open"
              :disabled="busy" @click="openOrphans()">Разобрать</button>
    </div>

    <Modal v-model="orphansOpen" title="Материалы без связей" size="lg">
      <p class="text-sm text-muted mb-3">Созданы при вводе закупок, нигде не используются. Удалить?</p>
      <ul class="max-h-80 overflow-auto divide-y divide-base-300" data-test="orphans-list">
        <li v-for="o in store.orphans" :key="o.id" class="py-2">
          <label class="flex items-start gap-3 cursor-pointer">
            <input v-model="picked" type="checkbox" class="checkbox checkbox-sm mt-0.5" :value="o.id"
                   :data-test="`orphan-${o.id}`" />
            <span class="min-w-0 break-words">{{ o.name }}<span class="text-xs text-muted">{{ details(o) }}</span></span>
          </label>
        </li>
      </ul>
      <div class="flex flex-wrap justify-end gap-2 mt-4">
        <button class="btn btn-outline" data-test="orphans-keep" :disabled="busy" @click="keep">Оставить</button>
        <button class="btn btn-error" data-test="orphans-delete" :disabled="busy || !picked.length" @click="deleteOrphans">
          Удалить ({{ picked.length }})
        </button>
      </div>
    </Modal>

    <section class="rounded-lg border border-base-300 overflow-hidden">
      <div class="px-4 py-3 border-b border-base-300 flex items-center justify-between">
        <h2 class="text-sm font-medium">Документы в корзине</h2>
        <button class="btn btn-ghost btn-sm" :disabled="store.loading" @click="refresh">Обновить</button>
      </div>
      <div v-if="store.error" class="px-4 py-3 text-sm text-error border-b border-base-300">{{ store.error }}</div>
      <div v-if="store.loading && store.items.length === 0" class="p-6 text-center text-sm text-subtle">Загрузка…</div>
      <div v-else-if="store.items.length === 0" data-test="trash-empty" class="p-8 text-center text-sm text-subtle">
        Корзина пуста. Закупки и списания, отправленные в корзину, хранятся здесь {{ store.retentionDays }} дней.
      </div>
      <!-- телефон — карточки (MOBILE_UI_SPEC п.6) -->
      <ul v-else-if="isMobile" class="divide-y divide-base-300" data-test="trash-cards">
        <li v-for="r in store.items" :key="`${r.kind}-${r.id}`" class="px-4 py-3 space-y-1">
          <div class="font-medium break-words">{{ r.title }}</div>
          <div class="text-sm break-words">{{ r.object_name }}, {{ formatDate(r.date) }}<template v-if="r.amount">, {{ r.amount }}</template></div>
          <div class="text-xs text-muted break-words">
            Отправил{{ r.deleted_by_name ? ` ${r.deleted_by_name}` : '' }} {{ formatDateTime(r.deleted_at) }}.
            Удалится {{ formatDate(r.purge_after) }}.
          </div>
          <div class="flex flex-wrap gap-2 pt-1">
            <button v-if="r.can_restore" data-test="restore-card" class="btn btn-sm btn-outline flex-1"
                    :disabled="busy" @click="restore(r)">Восстановить</button>
            <button v-if="r.can_purge" data-test="purge-card" class="btn btn-sm btn-ghost text-error flex-1"
                    :disabled="busy" @click="purge(r)">Удалить окончательно</button>
          </div>
        </li>
      </ul>
      <div v-else class="table-container">
        <table class="modern-table">
          <thead>
            <tr>
              <th>Документ</th>
              <th>Объект</th>
              <th>Дата</th>
              <th>Кто и когда отправил</th>
              <th>Удалится</th>
              <th class="text-right no-print">Действия</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in store.items" :key="`${r.kind}-${r.id}`" data-test="trash-row">
              <!-- F-565: даты — font-mono (не переносятся); названия — блок с мин. шириной, чтобы длинное название
                   документа не сжимало соседние колонки до разрыва слов («Медцент|р 01») -->
              <td>
                <div class="min-w-[14rem] break-words">{{ r.title }}</div>
                <div v-if="r.amount" class="text-xs text-muted">{{ r.amount }}</div>
              </td>
              <td><div class="min-w-[8rem] break-words">{{ r.object_name }}</div></td>
              <td class="font-mono">{{ formatDate(r.date) }}</td>
              <td class="text-muted"><div class="min-w-[9rem]">{{ r.deleted_by_name || '—' }}, {{ formatDateTime(r.deleted_at) }}</div></td>
              <td class="font-mono">{{ formatDate(r.purge_after) }}</td>
              <td class="text-right no-print whitespace-nowrap">
                <button v-if="r.can_restore" data-test="restore" class="btn btn-sm btn-outline" :disabled="busy"
                        @click="restore(r)">Восстановить</button>
                <button v-if="r.can_purge" data-test="purge" class="btn btn-sm btn-ghost text-error ml-1" :disabled="busy"
                        @click="purge(r)">Удалить окончательно</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useTrashStore, type OrphanMaterial, type TrashRow } from '@/stores/trash'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import { parseApiError } from '@/utils/errorHandler'
import { formatDate, formatDateTime } from '@/utils/formatters'
import ListHeader from '@/components/ListHeader.vue'
import Modal from '@/components/Modal.vue'
import { useResponsiveTable } from '@/composables/useResponsiveTable'

const store = useTrashStore()
const { isMobile } = useResponsiveTable()
const ui = useUiStore()
const auth = useAuthStore()
const busy = ref(false)
const master = computed(() => auth.me?.is_superuser === true)

// F-1149: сироты — спрашиваем. «Оставить» запоминается в этом браузере (ревью-37 LOW-6): оставленные не считаются
// в строке и не отмечаются снова. Отмечены по умолчанию — не оставленные и без фото.
const KEPT_KEY = 'elom.trash.keptOrphans'
function readKept(): Set<number> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEPT_KEY) || '[]')
    return new Set(Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x)) : [])
  } catch { return new Set() }
}
const kept = ref<Set<number>>(readKept())
function remember(ids: number[]) {
  kept.value = new Set([...kept.value, ...ids].filter(id => store.orphans.some(o => o.id === id)))
  try { localStorage.setItem(KEPT_KEY, JSON.stringify([...kept.value])) } catch { /* приватный режим — без памяти */ }
}
const pending = computed(() => store.orphans.filter(o => !kept.value.has(o.id)))
const sameName = computed(() => {
  const n = new Map<string, number>()
  for (const o of store.orphans) { n.set(o.name, (n.get(o.name) ?? 0) + 1) }
  return n
})
function details(o: OrphanMaterial): string {
  return [o.unit_code, (sameName.value.get(o.name) ?? 0) > 1 ? o.sku : '', o.has_photo ? 'фото' : '']
    .filter(Boolean).map(x => `, ${x}`).join('')
}

const orphansOpen = ref(false)
const picked = ref<number[]>([])

function openOrphans(ids?: number[]) {
  const pool = ids ?? pending.value.map(o => o.id)
  picked.value = store.orphans.filter(o => pool.includes(o.id) && !o.has_photo).map(o => o.id)
  orphansOpen.value = true
}

function keep() {
  remember(store.orphans.map(o => o.id))
  orphansOpen.value = false
}

async function loadOrphans() {
  if (master.value) { await store.fetchOrphans().catch(() => {}) }
}

async function deleteOrphans() {
  busy.value = true
  const shown = store.orphans.map(o => o.id)
  const chosen = [...picked.value]
  try {
    const r = await store.deleteOrphans(chosen)
    ui.toast({ type: 'success', text: r.skipped ? `Удалено: ${r.deleted}, не удалено: ${r.skipped}` : `Удалено: ${r.deleted}` })
    remember(shown.filter(id => !chosen.includes(id)))   // не отмеченные — оставлены
    orphansOpen.value = false
  } catch (e) {
    ui.toast({ type: 'error', text: parseApiError(e).detail || 'Не удалось удалить' })
  } finally {
    busy.value = false
  }
}

async function restore(r: TrashRow) {
  busy.value = true
  try {
    ui.toast({ type: 'success', text: await store.restore(r) })
  } catch (e) {
    // «не хватает остатка», «период закрыт», «объект в архиве», «уже восстановлено» — текст сервера
    ui.toast({ type: 'error', text: parseApiError(e).detail || 'Не удалось восстановить' })
    await store.fetchList().catch(() => {})
  } finally {
    busy.value = false
  }
}

async function purge(r: TrashRow) {
  if (!confirm(`Удалить окончательно: ${r.title}? Вернуть будет нельзя.`)) { return }
  busy.value = true
  try {
    await store.purge(r)
    ui.toast({ type: 'success', text: 'Удалено окончательно' })
  } catch (e) {
    ui.toast({ type: 'error', text: parseApiError(e).detail || 'Не удалось удалить' })
    await store.fetchList().catch(() => {})
    return
  } finally {
    busy.value = false
  }
  // после очистки закупки её материалы могли остаться без связей — сразу спросить про новые
  const before = new Set(store.orphans.map(o => o.id))
  await loadOrphans()
  const fresh = store.orphans.map(o => o.id).filter(id => !before.has(id) && !kept.value.has(id))
  if (fresh.length) { openOrphans(fresh) }
}

async function refresh() {
  await Promise.all([store.fetchList().catch(() => {}), loadOrphans()])
}

onMounted(refresh)
</script>
