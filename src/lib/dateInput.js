// ─── lib/dateInput.js ─────────────────────────────────────────────────────────
// step091 (B9). Dates in INPUTS use the app's format, day-first: "7 Dec 2026".
// The browser's <input type="date"> follows the OS locale (US order on many PCs),
// so DateField shows and parses text with these helpers instead. Values stay ISO
// (YYYY-MM-DD) everywhere else — storage and comparisons are unchanged.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const pad = (n) => String(n).padStart(2, '0')

function make(y, m, d) {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null
  if (m < 1 || m > 12 || d < 1 || y < 1900 || y > 2200) return null
  const dt = new Date(y, m - 1, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null   // 31 Feb
  return `${y}-${pad(m)}-${pad(d)}`
}

/** '2026-12-07' → '7 Dec 2026'; anything else → ''. */
export function formatDisplayDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''))
  if (!m || !make(+m[1], +m[2], +m[3])) return ''
  return `${+m[3]} ${SHORT[+m[2] - 1]} ${m[1]}`
}

const monthIndex = (w) => {
  const k = String(w).toLowerCase().slice(0, 3)
  const i = MONTHS.indexOf(k)
  return i >= 0 && /^[a-z]+$/i.test(w) && String(w).length >= 3 ? i + 1 : 0
}
const year = (s) => (s.length === 2 ? 2000 + +s : +s)

/** Text → ISO or null. Accepts "7 Dec 2026", "7 December 2026", "Dec 7, 2026",
 *  "7/12/2026", "7-12-2026", "7.12.26" (all DAY-first) and "2026-12-07". */
export function parseDateInput(text) {
  const s = String(text ?? '').trim().replace(/\s+/g, ' ')
  if (!s) return null
  let m
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) return make(+m[1], +m[2], +m[3])
  if ((m = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{2}|\d{4})$/.exec(s))) return make(year(m[3]), +m[2], +m[1])
  if ((m = /^(\d{1,2})(?:st|nd|rd|th)? ([A-Za-z]{3,9}),? (\d{2}|\d{4})$/.exec(s))) {
    const mo = monthIndex(m[2]); return mo ? make(year(m[3]), mo, +m[1]) : null
  }
  if ((m = /^([A-Za-z]{3,9}) (\d{1,2})(?:st|nd|rd|th)?,? (\d{2}|\d{4})$/.exec(s))) {
    const mo = monthIndex(m[1]); return mo ? make(year(m[3]), mo, +m[2]) : null
  }
  return null
}
