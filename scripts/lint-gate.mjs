// F-1153 (O-5, владелец 02.12): обязательная проверка кода фронта. Запускается перед каждой сборкой.
//
// Правила:
//   1. Любое замечание eslint, КРОМЕ «храповых» правил ниже, валит сборку (console.log, неиспользуемое,
//      if без скобок и т.д. — ноль терпимости).
//   2. «Храповые» правила (`any`, `!`) — исторический долг, массово не правим (решение F-1029/F-1038):
//      в каждом файле их не может стать БОЛЬШЕ, чем записано в lint-baseline.json; новый файл — ноль.
//      Стало меньше — база устарела: обновить `node scripts/lint-gate.mjs --update`, чтобы долг
//      не вырос обратно незаметно. --update рост НЕ принимает; поднять планку можно только правкой
//      lint-baseline.json руками (видно в диффе ревьюеру). Комментарии eslint-disable выключены в конфиге.
import { loadESLint } from 'eslint'
import { readFileSync, writeFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const RATCHET_RULES = ['@typescript-eslint/no-explicit-any', '@typescript-eslint/no-non-null-assertion']

const root = resolve(fileURLToPath(import.meta.url), '../..')
const baselinePath = resolve(root, 'scripts/lint-baseline.json')

/** Чистая логика сравнения — отдельно, чтобы покрыть тестом. results: [{file, messages:[{ruleId,line,message}]}]. */
export function evaluate(results, baseline) {
  const hard = []
  const counts = {}
  for (const { file, messages } of results) {
    for (const m of messages) {
      if (RATCHET_RULES.includes(m.ruleId)) {
        counts[file] ??= {}
        counts[file][m.ruleId] = (counts[file][m.ruleId] ?? 0) + 1
      } else {
        hard.push(`${file}:${m.line} ${m.ruleId ?? 'parse'} — ${m.message}`)
      }
    }
  }
  const grown = []
  const shrunk = []
  const files = new Set([...Object.keys(counts), ...Object.keys(baseline)])
  for (const file of files) {
    for (const rule of RATCHET_RULES) {
      const now = counts[file]?.[rule] ?? 0
      const allowed = baseline[file]?.[rule] ?? 0
      if (now > allowed) { grown.push(`${file}: ${rule} ${allowed} → ${now}`) }
      else if (now < allowed) { shrunk.push(`${file}: ${rule} ${allowed} → ${now}`) }
    }
  }
  return { hard, grown, shrunk, counts }
}

function sortedCounts(counts) {
  return Object.fromEntries(Object.keys(counts).sort().map(f => [f, counts[f]]))
}

async function main() {
  const update = process.argv.includes('--update')
  const ESLint = await loadESLint({ useFlatConfig: true })
  const eslint = new ESLint({ cwd: root })
  const raw = await eslint.lintFiles(['.'])
  const results = raw.map(r => ({ file: relative(root, r.filePath), messages: r.messages }))
  // --update только ФИКСИРУЕТ уменьшение: рост долга он не принимает (иначе одной командой узаконивается
  // новый any). Первичное создание базы — --init (файла ещё нет).
  const init = process.argv.includes('--init')
  const baseline = init ? {} : JSON.parse(readFileSync(baselinePath, 'utf8'))
  const { hard, grown, shrunk, counts } = evaluate(results, baseline)

  if (hard.length) {
    console.error(`lint-gate: ${hard.length} нарушений (исправить; \`npx eslint . --fix\` правит часть сам):`)
    for (const h of hard) { console.error('  ' + h) }
  }
  if (update || init) {
    if (hard.length) { process.exit(1) }
    if (grown.length) {
      console.error('lint-gate: базу не обновляю — долг вырос, его надо убрать, а не узаконить:')
      for (const g of grown) { console.error('  ' + g) }
      process.exit(1)
    }
    writeFileSync(baselinePath, JSON.stringify(sortedCounts(counts), null, 2) + '\n')
    console.error('lint-gate: база обновлена')
    return
  }
  if (grown.length) {
    console.error('lint-gate: долг вырос (any / ! — нельзя добавлять новые, типизируйте):')
    for (const g of grown) { console.error('  ' + g) }
  }
  if (shrunk.length) {
    console.error('lint-gate: долг уменьшился — зафиксируйте: node scripts/lint-gate.mjs --update')
    for (const s of shrunk) { console.error('  ' + s) }
  }
  if (hard.length || grown.length || shrunk.length) { process.exit(1) }
  const total = Object.values(counts).flatMap(c => Object.values(c)).reduce((a, b) => a + b, 0)
  console.error(`lint-gate: OK (долг any/! = ${total}, не растёт)`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error(e); process.exit(2) })
}
