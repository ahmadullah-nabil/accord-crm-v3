// The six soft avatar colour pairs drawn on the list pages in design-reference
// (pink, green, blue, amber, violet, teal). The pair is chosen from the name, so a
// person or company keeps the same colour however the list is sorted or filtered.
// Initials carry the identity; the colour is decoration only.
export const AVATAR_TONES = [
  { bg: '#FCE4EC', fg: '#8E1F4B' },
  { bg: '#E0F2E9', fg: '#17603A' },
  { bg: '#E3EBFD', fg: '#2A3F8F' },
  { bg: '#FFF0DC', fg: '#8A4A00' },
  { bg: '#EDE7FB', fg: '#4B2E9B' },
  { bg: '#E3F3F0', fg: '#0B6556' },
]

export function avatarTone(name) {
  const s = String(name ?? '').trim().toLowerCase()
  let h = 0
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return AVATAR_TONES[h % AVATAR_TONES.length]
}
