/**
 * F-1147 (владелец 30.11: «поле подсветить зелёным при успешном») · страж цветных рамок полей. Наше правило F-313
 * (.input/.textarea/.select — видимая граница ≥ 3:1) лежит вне @layer и ставит border-color, поэтому перебивает
 * варианты DaisyUI (.select-success/.input-warning… — в @layer): зелёная и жёлтая рамка не появлялись НИГДЕ (замер
 * WebKit: border-color серый при классе select-success; красная работала — для -error своё правило было). Скрытые
 * жертвы: «новый материал с единицей» в форме закупки (select-success), выбранный материал/работа в поиске
 * (input-success), окно «Заполнить по фото». Страж держит своё правило на каждое состояние: вне @layer/@media, с цветом
 * состояния и ПОСЛЕ правила F-313 (та же специфичность 0,1,0 — побеждает последнее в файле).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import postcss, { type Rule, type Root } from 'postcss'

const CSS = resolve(process.cwd(), 'src/styles/components.css')
const FIELDS = ['input', 'textarea', 'select'] as const
const COLOR = { success: 'var(--color-success)', warning: 'var(--color-warning)', error: 'hsl(var(--er))' } as const

/** Правила верхнего уровня (не в @layer/@media) с порядковым номером в файле. */
function topRules(root: Root): Array<{ i: number; sels: string[]; decls: Record<string, string> }> {
  const out: Array<{ i: number; sels: string[]; decls: Record<string, string> }> = []
  root.nodes.forEach((n, i) => {
    if (n.type !== 'rule') { return }
    const decls: Record<string, string> = {}
    ;(n as Rule).walkDecls((d) => { decls[d.prop] = d.value })
    out.push({ i, sels: (n as Rule).selectors.map((s) => s.trim()), decls })
  })
  return out
}

export function problems(css: string, withFocus = true): string[] {
  const rules = topRules(postcss.parse(css))
  const base = rules.find((r) => FIELDS.every((f) => r.sels.includes(`.${f}`)) && r.decls['border-color'])
  if (!base) { return ['нет правила F-313 (.input, .textarea, .select { border-color }) — пересмотрите стража'] }
  const out: string[] = []
  for (const f of FIELDS) {
    const at: Record<string, number> = {}
    for (const [state, color] of Object.entries(COLOR)) {
      const sel = `.${f}-${state}`
      const r = rules.find((x) => x.sels.includes(sel) && x.decls['border-color'])
      if (!r) { out.push(`${sel}: нет своего правила border-color вне @layer — цвет перебьёт F-313`); continue }
      at[state] = r.i
      if (r.decls['border-color'] !== color) { out.push(`${sel}: border-color ${r.decls['border-color']}, ждём ${color}`) }
      if (r.i < base.i) { out.push(`${sel}: правило выше F-313 — при равной специфичности его перебьёт серая граница`) }
      // фокус: .select:focus (F-313) красит рамку в основной цвет — у состояния своё :focus, иначе цвет пропадёт
      const fr = rules.find((x) => x.sels.includes(`${sel}:focus`) && x.decls['border-color'])
      if (withFocus && fr?.decls['border-color'] !== color) { out.push(`${sel}:focus: рамка не цвета состояния`) }
    }
    // ревью-36 NIT: при двух классах на поле побеждает последнее правило — ошибка должна быть последней
    if (at.error !== undefined && (at.error < (at.success ?? -1) || at.error < (at.warning ?? -1))) {
      out.push(`.${f}-error: правило выше success/warning — при двух классах ошибку перебьёт зелёный/жёлтый`)
    }
  }
  return out
}

/** DaisyUI 5: --color-* — готовые цвета (#1d724f), не тройки HSL; hsl(var(--color-…)) — недопустимое значение, объявление
 *  отбрасывается (так терял цвет зелёный тост на телефоне, navigation-styles.css — ревью-36). Комментарии не считаются. */
export function hslOfColorToken(files: Array<[string, string]>): string[] {
  const re = /\b(?:hsla?|rgba?|oklch|oklab)\(\s*var\(--color-[\w-]+\)/g
  return files.flatMap(([f, css]) => (css.replace(/\/\*[\s\S]*?\*\//g, '').match(re) ?? []).map((m) => `${f}: ${m}`))
}

/** CSS-файлы целиком и только <style>-блоки .vue (ревью-36 р2: не script/template). */
function styleSources(): Array<[string, string]> {
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    return e.isDirectory() ? walk(p) : /\.(css|vue)$/.test(e.name) ? [p] : []
  })
  return walk(resolve(process.cwd(), 'src')).flatMap((p): Array<[string, string]> => {
    const name = p.replace(process.cwd() + '/', '')
    const text = readFileSync(p, 'utf8')
    if (p.endsWith('.css')) { return [[name, text]] }
    return [...text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => [name, m[1]])
  })
}

/** У каждого цветного поля — видимый фокус с клавиатуры (рамка при фокусе остаётся цвета состояния). */
export function focusVisibleMissing(css: string): string[] {
  const rules = topRules(postcss.parse(css))
  return FIELDS.flatMap((f) => Object.keys(COLOR).map((s) => `.${f}-${s}:focus-visible`))
    .filter((sel) => !rules.some((r) => r.sels.includes(sel) && r.decls.outline && r.decls.outline !== 'none'))
}

describe('F-1147 · цветные рамки полей видны (наши правила поверх F-313)', () => {
  it('у каждого поля (input/textarea/select) есть правило success/warning/error после F-313', () => {
    expect(problems(readFileSync(CSS, 'utf8'))).toEqual([])
  })

  it('страж ловит пропуск, неверный цвет и правило выше F-313', () => {
    const base = '.input, .textarea, .select { border-color: hsl(var(--control-border)); }\n'
    const all = (skip = '', color = (c: string) => c) => FIELDS.flatMap((f) => Object.entries(COLOR)
      .filter(([s]) => `.${f}-${s}` !== skip).map(([s, c]) => `.${f}-${s} { border-color: ${color(c)}; }`)).join('\n')
    expect(problems(base + all(), false)).toEqual([])
    expect(problems(base + all('.select-success'), false)).toEqual(['.select-success: нет своего правила border-color вне @layer — цвет перебьёт F-313'])
    expect(problems(base + '@layer x { .select-success { border-color: var(--color-success); } }\n' + all('.select-success'), false))
      .toEqual(['.select-success: нет своего правила border-color вне @layer — цвет перебьёт F-313'])
    expect(problems(base + all('', (c) => (c === COLOR.warning ? 'red' : c)), false))
      .toEqual(['.input-warning: border-color red, ждём var(--color-warning)', '.textarea-warning: border-color red, ждём var(--color-warning)',
        '.select-warning: border-color red, ждём var(--color-warning)'])
    expect(problems('.select-success { border-color: var(--color-success); }\n' + base + all('.select-success'), false))
      .toEqual(['.select-success: правило выше F-313 — при равной специфичности его перебьёт серая граница'])
  })

  it('страж ловит ошибку выше success/warning и пропавшее :focus состояния', () => {
    const base = '.input, .textarea, .select { border-color: hsl(var(--control-border)); }\n'
    const rule = (f: string, s: keyof typeof COLOR) => `.${f}-${s} { border-color: ${COLOR[s]}; }\n.${f}-${s}:focus { border-color: ${COLOR[s]}; }\n`
    const ok = (f: string) => rule(f, 'success') + rule(f, 'warning') + rule(f, 'error')
    expect(problems(base + FIELDS.map(ok).join(''))).toEqual([])
    const errFirst = rule('select', 'error') + rule('select', 'success') + rule('select', 'warning')
    expect(problems(base + ok('input') + ok('textarea') + errFirst))
      .toEqual(['.select-error: правило выше success/warning — при двух классах ошибку перебьёт зелёный/жёлтый'])
    const noFocus = `.select-success { border-color: ${COLOR.success}; }\n` + rule('select', 'warning') + rule('select', 'error')
    expect(problems(base + ok('input') + ok('textarea') + noFocus)).toEqual(['.select-success:focus: рамка не цвета состояния'])
  })
})

describe('F-1147 ревью-36 · цветовые токены DaisyUI 5 не оборачиваются в hsl()', () => {
  it('ни в одном CSS и <style> .vue нет hsl(var(--color-…))', () => {
    expect(hslOfColorToken(styleSources())).toEqual([])
  })

  it('страж ловит обёртку (hsl/hsla/oklch…), комментарии не считает', () => {
    expect(hslOfColorToken([['a.css', '.x { color: hsl(var(--color-success)); border: hsl( var(--color-warning-content) / .5) }']]))
      .toEqual(['a.css: hsl(var(--color-success)', 'a.css: hsl( var(--color-warning-content)'])
    expect(hslOfColorToken([['c.css', '.x { color: hsla(var(--color-error)); fill: oklch(var(--color-info)) }']]))
      .toEqual(['c.css: hsla(var(--color-error)', 'c.css: oklch(var(--color-info)'])
    expect(hslOfColorToken([['b.css', '.x { color: var(--color-success); background: hsl(var(--er)); } /* hsl(var(--color-x)) */']]))
      .toEqual([])
  })
})

describe('F-1147 ревью-36 р2 · фокус с клавиатуры у цветных полей виден', () => {
  it('у каждого поля в каждом состоянии — :focus-visible с контуром', () => {
    expect(focusVisibleMissing(readFileSync(CSS, 'utf8'))).toEqual([])
  })

  it('страж ловит пропуск и outline: none', () => {
    const one = (sel: string, v: string) => `${sel} { outline: ${v}; }\n`
    const all = FIELDS.flatMap((f) => Object.keys(COLOR).map((s) => `.${f}-${s}:focus-visible`))
    expect(focusVisibleMissing(all.map((s) => one(s, '2px solid red')).join(''))).toEqual([])
    expect(focusVisibleMissing(all.slice(1).map((s) => one(s, '2px solid red')).join(''))).toEqual([all[0]])
    expect(focusVisibleMissing(all.map((s, i) => one(s, i === 2 ? 'none' : '2px solid red')).join(''))).toEqual([all[2]])
  })
})
