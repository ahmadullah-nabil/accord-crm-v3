// ─── lib/linkify.js ───────────────────────────────────────────────────────────
// step089. Split plain text into text / link / email parts so a note can show
// clickable links WITHOUT innerHTML. Only http(s) and mailto hrefs are produced
// (no javascript: or data: can ever come out of this).

const RE = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g
const TRAIL = /[.,;:!?)\]}'"]+$/

export function splitLinks(text) {
  const src = String(text ?? '')
  const parts = []
  // adjacent text pieces (a link's trailing punctuation + the text after it) are merged
  const pushText = (v) => {
    if (!v) return
    const tail = parts[parts.length - 1]
    if (tail?.type === 'text') tail.value += v
    else parts.push({ type: 'text', value: v })
  }
  let last = 0
  for (const m of src.matchAll(RE)) {
    let value = m[0]
    let rest = ''
    const trail = value.match(TRAIL)
    if (trail) { rest = trail[0]; value = value.slice(0, -rest.length) }
    if (!value) continue
    pushText(src.slice(last, m.index))
    if (value.includes('@') && !/^(https?:\/\/|www\.)/i.test(value)) {
      parts.push({ type: 'email', value, href: `mailto:${value}` })
    } else {
      parts.push({ type: 'url', value, href: /^https?:\/\//i.test(value) ? value : `https://${value}` })
    }
    pushText(rest)
    last = m.index + m[0].length
  }
  pushText(src.slice(last))
  return parts
}
