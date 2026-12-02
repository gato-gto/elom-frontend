// F-1151 (заказчик 02.12): статус работ объекта — зеркало common.models.WORK_STATUS_CHOICES (BE).
// «Сдача» — этап (constants/stages.ts), «Выполнен» и «Временно остановлен» — статусы, архив (is_active=false) —
// отдельно и только мастер-аккаунт. Остановленный объект остаётся в общем списке: «с архива искать неудобно».
// Гард паритета с BE: src/constants/__tests__/workStatus.test.ts (enum WorkStatusEnum в docs/api_schema.yaml).
export const WORK_STATUSES = [
  { value: 'in_progress', label: 'В работе', badge: 'badge-success' },
  { value: 'completed', label: 'Выполнен', badge: 'badge-info' },
  { value: 'suspended', label: 'Временно остановлен', badge: 'badge-warning' },
] as const

export type WorkStatus = (typeof WORK_STATUSES)[number]['value']
export const DEFAULT_WORK_STATUS: WorkStatus = 'in_progress'

const BY_CODE = Object.fromEntries(WORK_STATUSES.map(s => [s.value, s])) as Record<string, (typeof WORK_STATUSES)[number]>

/** Подпись статуса; пустой — «В работе» (старый ответ сервера без поля), неизвестный код — как есть. */
export function workStatusLabel(code: string | null | undefined): string {
  if (!code) { return BY_CODE[DEFAULT_WORK_STATUS].label }
  return BY_CODE[code]?.label ?? code
}

export function workStatusBadge(code: string | null | undefined): string {
  return BY_CODE[code || DEFAULT_WORK_STATUS]?.badge ?? 'badge-ghost'
}

/** Опции селекта; withAll — первой «Все статусы» (фильтр списка). */
export function workStatusOptions(withAll = false): Array<{ value: string; label: string }> {
  const opts = WORK_STATUSES.map(s => ({ value: s.value as string, label: s.label as string }))
  return withAll ? [{ value: '', label: 'Все статусы' }, ...opts] : opts
}

/** Можно ли выдать инструмент на объект — зеркало BE common.object_closing.closed_state (сервер проверит сам,
 *  здесь — чтобы закрытый объект не предлагать в списке). */
export function objectOpenForTools(o: { is_active?: boolean; work_status?: string | null; current_stage?: string | null }): boolean {
  if (o.is_active === false) { return false }
  if (o.work_status === 'completed' || o.work_status === 'suspended') { return false }
  return o.current_stage !== 'handover'
}

/** Бейдж объекта в списках и карточке: архив важнее статуса работ. */
export function objectStatusBadge(o: { is_active?: boolean; work_status?: string | null }): { label: string; cls: string } {
  if (o.is_active === false) { return { label: 'Архив', cls: 'badge-error' } }
  return { label: workStatusLabel(o.work_status), cls: workStatusBadge(o.work_status) }
}
