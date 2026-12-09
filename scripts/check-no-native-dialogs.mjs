// step116b: fails (exit 1) if any browser pop-up (window.confirm / alert / prompt, or a bare confirm( alert( prompt( call)
// appears in src. Comments and string contents are ignored. Run: npm run check:dialogs
// Use useConfirm() (src/hooks/useConfirm.js) for questions and the toast store for messages instead.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const NAMES = 'confirm|alert|prompt'

/** The source with comments removed and string / template contents blanked (same length, same line numbers). */
export function stripCommentsAndStrings(src) {
  let out = ''
  let i = 0
  const n = src.length
  const blank = (c) => (c === '\n' || c === '\r' ? c : ' ')
  while (i < n) {
    const c = src[i]; const d = src[i + 1]
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') { out += ' '; i++ } continue }
    if (c === '/' && d === '*') { out += '  '; i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { out += blank(src[i]); i++ } out += '  '; i += 2; continue }
    if (c === '"' || c === "'" || c === '`') {
      const q = c; out += q; i++
      while (i < n && src[i] !== q) {
        if (src[i] === '\\') { out += '  '; i += 2; continue }
        if (q !== '`' && src[i] === '\n') break
        out += blank(src[i]); i++
      }
      out += q; i++; continue
    }
    out += c; i++
  }
  return out
}

/** [{ line, text }] for every native dialog call in one file's source. */
export function findNativeDialogs(src) {
  const code = stripCommentsAndStrings(src)
  const hits = []
  const lines = code.split('\n')
  const raw = src.split('\n')
  const viaWindow = new RegExp(`\\b(?:window|globalThis|self|top|parent)\\s*\\.\\s*(?:${NAMES})\\b`)
  const viaBracket = new RegExp(`\\b(?:window|globalThis|self|top|parent)\\s*\\[\\s*['"\`](?:${NAMES})['"\`]`)
  const bare = new RegExp(`(?<![\\w$.])(?<!function\\s)(?:${NAMES})\\s*\\(`)
  lines.forEach((l, k) => {
    // the bracket form needs the string contents, so it reads the raw line when the stripped one shows `window[`
    const bracket = /\b(?:window|globalThis|self|top|parent)\s*\[/.test(l) && viaBracket.test(raw[k])
    if (viaWindow.test(l) || bracket || bare.test(l)) hits.push({ line: k + 1, text: raw[k].trim().slice(0, 140) })
  })
  return hits
}

function walk(dir, files = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, files) } else if (/\.(js|jsx|ts|tsx|mjs|cjs)$/.test(e.name)) files.push(p)
  }
  return files
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
  const bad = []
  for (const f of walk(root)) for (const h of findNativeDialogs(fs.readFileSync(f, 'utf8'))) bad.push(`${path.relative(path.dirname(root), f)}:${h.line}  ${h.text}`)
  if (bad.length) { console.error('Native browser pop-ups found (use useConfirm() or the toast store):\n' + bad.join('\n')); process.exit(1) }
  console.log('No native confirm / alert / prompt in src.')
}
