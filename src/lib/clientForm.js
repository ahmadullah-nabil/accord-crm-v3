// ─── lib/clientForm.js ────────────────────────────────────────────────────────
//
// step086. Pure helpers for the single-page client form. No React, no I/O, so
// they can be tested with plain Node.
//
// SIGNING CEREMONY. clients.signing_ceremony is free TEXT (032: "e.g. 'Done' or
// blank"). The importer stores whatever the sheet says; the only value anywhere
// in the code or the schema comments is "Done". The form therefore maps
//     Yes → 'Done'        No → 'Not done'        cleared → null
// and recognises, case-insensitively, done / yes as Yes and not done / no as No.
// Any other text is "other": the form shows it read-only and leaves it alone
// until the person clicks Clear.

export const CEREMONY_YES = 'Done'
export const CEREMONY_NO  = 'Not done'

const YES_WORDS = new Set(['done', 'yes'])
const NO_WORDS  = new Set(['not done', 'no'])

/** 'yes' | 'no' | 'other' | ''  for whatever text is stored. */
export function ceremonyChoice(value) {
  const t = String(value ?? '').trim().toLowerCase()
  if (!t) return ''
  if (YES_WORDS.has(t)) return 'yes'
  if (NO_WORDS.has(t))  return 'no'
  return 'other'
}

/** Clicking the active option again clears it. Returns the new stored text. */
export function nextCeremony(current, clicked) {
  if (ceremonyChoice(current) === clicked) return ''
  return clicked === 'yes' ? CEREMONY_YES : CEREMONY_NO
}

// ── Number typing ─────────────────────────────────────────────────────────────

/** Keep only what a person may type: digits, commas and (amounts only) one dot.
 *  No minus sign, no letters, no exponent. */
export function sanitizeNumberInput(raw, { decimal = false } = {}) {
  let s = String(raw ?? '').replace(decimal ? /[^0-9,.]/g : /[^0-9,]/g, '')
  if (decimal) {
    const i = s.indexOf('.')
    if (i !== -1) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, '')
  }
  return s
}

/** '15,000' → 15000 · '' / junk → null (never 0). */
export function parseAmount(v) {
  const s = String(v ?? '').replace(/,/g, '').trim()
  if (s === '' || !/^\d*\.?\d+$|^\d+\.$/.test(s)) return null
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** Whole number or null. */
export function parseWhole(v) {
  const n = parseAmount(v)
  return n === null ? null : Math.round(n)
}
