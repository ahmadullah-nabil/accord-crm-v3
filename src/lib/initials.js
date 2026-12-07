// ─── lib/initials.js ──────────────────────────────────────────────────────────
// step090. The ONE place initials are made (leads, clients, prospects, rail
// avatars, the sidebar fallback mark). Letters and digits only, taken from the
// first two words, so "Prime Bank (FMS)" is "PB" and never "P(".
//   "Prime Bank (FMS)" → PB   "ACE" → AC   "(FMS) Ltd" → FL   "" → ?
export function initials(name) {
  const words = String(name ?? '')
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ''))   // drop punctuation inside a word
    .filter(Boolean)
  if (!words.length) return '?'
  const chars = words.length === 1
    ? Array.from(words[0]).slice(0, 2).join('')
    : Array.from(words[0])[0] + Array.from(words[1])[0]
  return chars.toUpperCase()
}

export default initials
