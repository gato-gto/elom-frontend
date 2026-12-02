// F-1153 (O-5): логика обязательной проверки кода (scripts/lint-gate.mjs) — что валит сборку, а что нет.
import { describe, it, expect } from 'vitest'
// @ts-expect-error — .mjs-скрипт без типов
import { evaluate, RATCHET_RULES } from '../../../scripts/lint-gate.mjs'

const ANY = '@typescript-eslint/no-explicit-any'
const msg = (ruleId: string | null, line = 1) => ({ ruleId, line, message: 'x' })

describe('lint-gate evaluate', () => {
  it('храповые правила — any и non-null', () => {
    expect(RATCHET_RULES).toEqual([ANY, '@typescript-eslint/no-non-null-assertion'])
  })

  it('любое не-храповое замечание (console.log, синтаксис) — жёсткая ошибка', () => {
    const r = evaluate([{ file: 'a.ts', messages: [msg('no-console', 3), msg(null, 7)] }], {})
    expect(r.hard).toHaveLength(2)
    expect(r.hard[0]).toContain('a.ts:3 no-console')
    expect(r.hard[1]).toContain('a.ts:7 parse')
  })

  it('any в пределах базы — проходит', () => {
    const r = evaluate([{ file: 'a.ts', messages: [msg(ANY), msg(ANY)] }], { 'a.ts': { [ANY]: 2 } })
    expect(r).toMatchObject({ hard: [], grown: [], shrunk: [] })
  })

  it('any больше базы — рост долга', () => {
    const r = evaluate([{ file: 'a.ts', messages: [msg(ANY), msg(ANY), msg(ANY)] }], { 'a.ts': { [ANY]: 2 } })
    expect(r.grown).toEqual([`a.ts: ${ANY} 2 → 3`])
  })

  it('новый файл с any — рост от нуля', () => {
    const r = evaluate([{ file: 'new.ts', messages: [msg(ANY)] }], {})
    expect(r.grown).toEqual([`new.ts: ${ANY} 0 → 1`])
  })

  it('долг уменьшился (в т.ч. файл удалён) — требуем обновить базу', () => {
    const r = evaluate([{ file: 'a.ts', messages: [] }], { 'a.ts': { [ANY]: 1 }, 'gone.ts': { [ANY]: 4 } })
    expect(r.grown).toEqual([])
    expect(r.shrunk).toEqual([`a.ts: ${ANY} 1 → 0`, `gone.ts: ${ANY} 4 → 0`])
  })
})
