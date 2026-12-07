// ─── lib/orgBranding.js ───────────────────────────────────────────────────────
//
// step073. ONE place that decides how a company looks in the switcher. Pure (no
// React, no Supabase) so it can be unit-tested.
//
// Logos are resolved by organization SLUG. Adding a file is the whole job:
//   public/brand/<slug>.svg   then   .png   then   .webp
// The component tries each candidate in order and falls back to an initials badge
// when none loads (onError), so a missing file never shows a broken image.
//
// Accord keeps the logo it already ships (both light and dark variants). Nothing
// here, or in any component, names a company except this config.

export const LOGO_EXTENSIONS = ['svg', 'png', 'webp']

/** Logos that already ship elsewhere in /public. slug → { src, darkSrc } */
const BUILT_IN = {
  accord: { src: '/accord-logo-black.svg', darkSrc: '/accord-logo-white.svg' },
}

/** Optional "you are in this company" accent line, by slug. Value is a Tailwind
 *  class (kept as a full literal string so the JIT sees it). Companies not listed
 *  get no accent. */
const ACCENT = {
  'ace-advisory': 'bg-amber-500',
}

/** Collapsed sidebar: a SQUARE mark, resolved by slug — public/brand/<slug>-icon.svg,
 *  .png, .webp. Never the wide logo. The project ships no square Accord mark (the
 *  logo is a wide lockup and the brand note forbids cropping it), so without a
 *  file here every company, Accord included, gets the initials badge. */
export function iconCandidates(slug) {
  const s = safeSlug(slug)
  if (!s) return []
  return LOGO_EXTENSIONS.map((ext) => ({ src: `/brand/${s}-icon.${ext}` }))
}

/** Text of the collapsed badge. Accord is the single letter "A"; others use initials(). */
const ICON_TEXT = { accord: 'A' }
export function iconText(slug, name) {
  return ICON_TEXT[safeSlug(slug)] ?? initials(name)
}

/** Shown only when the company list cannot be loaded at all (e.g. 030 not run),
 *  so the logo block never goes blank. */
export const DEFAULT_SLUG = 'accord'

const safeSlug = (slug) => String(slug ?? '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '')

/** Ordered image candidates: [{ src, darkSrc? }]. Empty when there is no slug. */
export function logoCandidates(slug) {
  const s = safeSlug(slug)
  if (!s) return []
  const out = []
  if (BUILT_IN[s]) out.push({ ...BUILT_IN[s] })
  for (const ext of LOGO_EXTENSIONS) out.push({ src: `/brand/${s}.${ext}` })
  return out
}

/** "ACE Advisory" → "AA", "Accord Technologies Limited" → "AT", "" → "?" */
export function initials(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  const letters = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]
  return letters.toUpperCase()
}

/** Tailwind background class for the top-bar accent line, or null. */
export function accentFor(slug) {
  return ACCENT[safeSlug(slug)] ?? null
}
