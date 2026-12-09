// step116c: fails (exit 1) if any browser date input appears in src: <input type="date">, type="datetime-local", type="month",
// type="week" (JSX, an object `type: 'date'`, or `.type = 'date'`). Comments are ignored; strings are not (the type IS a string).
// The app's own calendar is src/components/ui/DateField.jsx + DatePicker.jsx. Run: npm run check:dates
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const KINDS = 'date|datetime-local|month|week'

/** The source with comments blanked (same length and line numbers); strings kept. */
export function stripComments(src) {
  let out = '', i = 0
  const n = src.length
  const blank = (c) => (c === '\n' || c === '\r' ? c : ' ')
  while (i < n) {
    const c = src[i], d = src[i + 1]
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') { out += ' '; i++ } continue }
    if (c === '/' && d === '*') { out += '  '; i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { out += blank(src[i]); i++ } out += '  '; i += 2; continue }
    if (c === '"' || c === "'" || c === '`') {
      const q = c; out += c; i++
      while (i < n && src[i] !== q) { if (src[i] === '\\') { out += src[i] + (src[i + 1] ?? ''); i += 2; continue } if (q !== '`' && src[i] === '\n') break; out += src[i]; i++ }
      out += src[i] ?? ''; i++; continue
    }
    out += c; i++
  }
  return out
}

/** [{ line, text }] for every native date input in one file's source. */
export function findNativeDateInputs(src) {
  const code = stripComments(src).split('\n')
  const raw = src.split('\n')
  const re = new RegExp(`\\btype\\s*(?:=|:)\\s*\\{?\\s*['"\`](?:${KINDS})['"\`]`)
  const attr = new RegExp(`\\.setAttribute\\(\\s*['"\`]type['"\`]\\s*,\\s*['"\`](?:${KINDS})['"\`]`)
  const tag = new RegExp(`<input[^>]*\\btype=\\s*['"\`]?(?:${KINDS})\\b`, 'i')
  const hits = []
  code.forEach((l, k) => { if (re.test(l) || attr.test(l) || tag.test(l)) hits.push({ line: k + 1, text: raw[k].trim().slice(0, 140) }) })
  return hits
}

function walk(dir, files = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, files) } else if (/\.(js|jsx|ts|tsx|mjs|cjs|html)$/.test(e.name)) files.push(p)
  }
  return files
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
  const bad = []
  for (const f of walk(root)) for (const h of findNativeDateInputs(fs.readFileSync(f, 'utf8'))) bad.push(`${path.relative(path.dirname(root), f)}:${h.line}  ${h.text}`)
  if (bad.length) { console.error('Browser date inputs found (use DateField from src/components/ui/DateField.jsx):\n' + bad.join('\n')); process.exit(1) }
  console.log('No native date / datetime-local / month / week input in src.')
}
