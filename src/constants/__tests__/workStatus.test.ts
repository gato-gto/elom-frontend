import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { WORK_STATUSES, workStatusLabel, workStatusBadge, workStatusOptions, objectOpenForTools, objectStatusBadge } from '../workStatus'

describe('F-1151 статус работ объекта', () => {
  it('test_codes_match_backend_enum_in_api_schema', () => {
    const yaml = readFileSync(resolve(__dirname, '../../../docs/api_schema.yaml'), 'utf8')
    const m = yaml.match(/\n {4}WorkStatusEnum:\n {6}enum:\n((?: {6}- \S+\n)+)/)
    expect(m).not.toBeNull()
    const beCodes = m![1].trim().split('\n').map(l => l.replace(/^\s*- /, ''))
    expect(WORK_STATUSES.map(s => s.value)).toEqual(beCodes)
  })

  it('test_labels_match_customer_wording', () => {
    expect(WORK_STATUSES.map(s => s.label)).toEqual(['В работе', 'Выполнен', 'Временно остановлен'])
  })

  it('test_label_empty_is_in_progress_unknown_passthrough', () => {
    expect(workStatusLabel(undefined)).toBe('В работе')
    expect(workStatusLabel('')).toBe('В работе')
    expect(workStatusLabel('suspended')).toBe('Временно остановлен')
    expect(workStatusLabel('paused')).toBe('paused')
  })

  it('test_badge_unknown_is_ghost', () => {
    expect(workStatusBadge('suspended')).toBe('badge-warning')
    expect(workStatusBadge(null)).toBe('badge-success')
    expect(workStatusBadge('paused')).toBe('badge-ghost')
  })

  it('test_options_with_all_first', () => {
    expect(workStatusOptions(true)[0]).toEqual({ value: '', label: 'Все статусы' })
    expect(workStatusOptions().map(o => o.value)).toEqual(['in_progress', 'completed', 'suspended'])
  })

  it('test_open_for_tools_mirrors_backend_closed_states', () => {
    const base = { is_active: true, work_status: 'in_progress', current_stage: 'installation' }
    expect(objectOpenForTools(base)).toBe(true)
    expect(objectOpenForTools({ ...base, current_stage: 'acceptance' })).toBe(true)
    expect(objectOpenForTools({ ...base, is_active: false })).toBe(false)
    expect(objectOpenForTools({ ...base, work_status: 'completed' })).toBe(false)
    expect(objectOpenForTools({ ...base, work_status: 'suspended' })).toBe(false)
    expect(objectOpenForTools({ ...base, current_stage: 'handover' })).toBe(false)
    expect(objectOpenForTools({ is_active: true })).toBe(true)   // старый ответ без полей
  })
})

describe('F-1151 objectStatusBadge', () => {
  it('test_archive_wins_over_work_status', () => {
    expect(objectStatusBadge({ is_active: false, work_status: 'completed' })).toEqual({ label: 'Архив', cls: 'badge-error' })
  })
  it('test_active_shows_work_status', () => {
    expect(objectStatusBadge({ is_active: true, work_status: 'suspended' }))
      .toEqual({ label: 'Временно остановлен', cls: 'badge-warning' })
    expect(objectStatusBadge({ is_active: true })).toEqual({ label: 'В работе', cls: 'badge-success' })
  })
})
