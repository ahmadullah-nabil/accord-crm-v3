// ─── lib/companyName.js ───────────────────────────────────────────────────────
//
// step087. THE ONE JS copy of the company-name key. It mirrors the SQL function
// public.normalize_company_name(text) in supabase/clean-install/042_prospects.sql
// rule for rule; scratchpad/Node test t087 runs both over the same tricky names.
// Change one, change the other.
//
//   1. NFC, lower-case          2. "&" -> " and "
//   3. delete  . ' ’ ‘ `         4. other ASCII punctuation and “ ” – — … · ، । -> space
//   5. collapse whitespace, trim
//   6. drop TRAILING suffix words, repeatedly (only after a space):
//      ltd limited plc pvt private inc co company bd bangladesh
//   7. if nothing is left, fall back to lower(trim(input))

const SUFFIX_RE = /( (ltd|limited|plc|pvt|private|inc|co|company|bd|bangladesh))+$/
const SPACE_RE  = /[ \t\r\n\f\v\u00a0\u2003\u3000]+/g

export function normalizeCompanyName(name) {
  const input = name === null || name === undefined ? '' : String(name)
  let s = input.normalize('NFC').toLowerCase().replace(/&/g, ' and ')
  s = s.replace(/[.'’‘`]/g, '')
  s = s.replace(/[!-/:-@[-`{-~“”–—…·،।]/g, ' ')
  s = s.replace(SPACE_RE, ' ').replace(/^ | $/g, '')
  s = s.replace(SUFFIX_RE, '')
  return s === '' ? input.trim().toLowerCase() : s
}
