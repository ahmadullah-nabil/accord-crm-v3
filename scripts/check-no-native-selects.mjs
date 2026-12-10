// step117 A2: fails (exit 1) if a native <select> element appears in src (JSX `<select`, document.createElement('select'),
// querySelector('select')). Comments are ignored. The app's own select is src/components/ui/Select.jsx (it renders no <select>).
// Run: npm run check:selects
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripComments } from './check-no-native-dates.mjs'

/** [{ line, text }] for every native select in one file's source. */
export function findNativeSelects(src) {
  const code = stripComments(src).split('\n')
  const raw = src.split('\n')
  const re = /<select(?=[\s>\/])|createElement\(\s*['"`]select['"`]|child\.type\s*===\s*['"`]select['"`]/
  const hits = []
  code.forEach((l, k) => { if (re.test(l)) hits.push({ line: k + 1, text: raw[k].trim().slice(0, 140) }) })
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
  for (const f of walk(root)) for (const h of findNativeSelects(fs.readFileSync(f, 'utf8'))) bad.push(`${path.relative(path.dirname(root), f)}:${h.line}  ${h.text}`)
  if (bad.length) { console.error('Native <select> found (use Select from src/components/ui/Select.jsx):\n' + bad.join('\n')); process.exit(1) }
  console.log('No native <select> in src.')
}
