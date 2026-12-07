// ─── hasValue ─────────────────────────────────────────────────────────────────
//
// step078. The ONE definition of "this field has nothing to show", used by the
// lead detail panel and record page so an empty field is not rendered at all.
//
//   no value:  null, undefined, '' / whitespace-only, [] (or an array of only
//              blanks), NaN
//   money:     hasAmount() — only a number ABOVE 0 counts; 0 is "not quoted"
//   anything else (a non-zero number, a non-blank string, a non-empty array,
//   a boolean, a Date) has a value.

export function hasValue(v) {
  if (v === null || v === undefined) return false
  if (typeof v === 'string') return v.trim() !== ''
  if (typeof v === 'number') return !Number.isNaN(v)
  if (Array.isArray(v)) return v.some(hasValue)
  return true
}

/** Money / quantity fields: a number or numeric string strictly above 0. */
export function hasAmount(v) {
  if (!hasValue(v)) return false
  const n = Number(v)
  return Number.isFinite(n) && n > 0
}
