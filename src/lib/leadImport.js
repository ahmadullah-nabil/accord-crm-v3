// ─── leadImport ───────────────────────────────────────────────────────────────
// step104. Pure rules for the Leads CSV importer's new columns (no React, no Supabase).
//   • header matching that keeps "Source" and "Source Detail" apart
//   • dates (dd/mm/yyyy, yyyy-mm-dd) → a day stored at 12:00 Asia/Dhaka
//   • Recurring Type + AMC/MMC inference (same rule as the lead form)
//   • what History note / follow-up task a row produces, per Lead Status
//   • duplicate keys (company name, case- and punctuation-insensitive)
// The services only carry out what planLeadHistory() decides.

export const NOTE_MAX = 4000
/** Statuses whose next follow-up becomes an OPEN task. Others get it written into the note. */
export const TASK_STATUSES = ['active', 'paused']

// ── Header matching ──────────────────────────────────────────────────────────
const squash = (s) => String(s ?? '').toLowerCase().replace(/[\s_-]+/g, '')

/**
 * { csvHeader: fieldKey | '' }. Pass 1: exact match on key or label. Pass 2: the old loose
 * match, only for fields not already claimed and not flagged exactOnly. So "Source Detail"
 * never lands on Source, and a header like "Date" never lands on Last Update Date.
 */
export function autoMapLeadColumns(headers, fields) {
  const mapping = {}
  const claimed = new Set()
  for (const h of headers) {
    const n = squash(h)
    const f = fields.find((x) => !claimed.has(x.key) && (n === x.key.toLowerCase() || n === squash(x.label)))
    mapping[h] = f?.key ?? ''
    if (f) claimed.add(f.key)
  }
  for (const h of headers) {
    if (mapping[h]) continue
    const n = squash(h)
    if (!n) continue
    const f = fields.find((x) => !x.exactOnly && !claimed.has(x.key) &&
      (n.includes(x.key.toLowerCase()) || x.key.toLowerCase().includes(n) || n.includes(squash(x.label))))
    if (f) { mapping[h] = f.key; claimed.add(f.key) }
  }
  return mapping
}

// ── Dates ────────────────────────────────────────────────────────────────────
const realDay = (y, m, d) => {
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}
const ymd = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/** → { blank:true } | { ok:true, date:'YYYY-MM-DD' } | { ok:false }. dd/mm/yyyy (also - or .) and yyyy-mm-dd. */
export function parseImportDate(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return { blank: true }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (m && realDay(+m[1], +m[2], +m[3])) return { ok: true, date: ymd(+m[1], +m[2], +m[3]) }
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  if (m && realDay(+m[3], +m[2], +m[1])) return { ok: true, date: ymd(+m[3], +m[2], +m[1]) }
  return { ok: false }
}

/** A calendar day at 12:00 in Asia/Dhaka (UTC+6, no DST) as an ISO instant: the day cannot shift. */
export const dhakaNoonIso = (day) => `${day}T06:00:00.000Z`

// ── Recurring type ───────────────────────────────────────────────────────────
/** 'MMC'/'AMC' any case → 'mmc'|'amc'; blank → null; anything else → undefined (unrecognised). */
export function parseRecurringType(raw) {
  const s = String(raw ?? '').trim().toLowerCase()
  if (!s) return null
  return s === 'mmc' || s === 'amc' ? s : undefined
}

/** The lead form's rule: AMC when only AMC is set, otherwise MMC. */
export function inferRecurringType({ mmc, amc }) {
  return (Number(amc) > 0 && !(Number(mmc) > 0)) ? 'amc' : 'mmc'
}

// ── Company key (duplicates) ─────────────────────────────────────────────────
/** "Acme  Ltd." and "ACME Ltd" → the same key. '' for no company (never matches anything). */
export function companyKey(name) {
  return String(name ?? '').toLowerCase().normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ')
}

// ── What a row writes to History / Tasks ─────────────────────────────────────
/**
 * @param {object} h  { notes, lastUpdate: parseImportDate result, nextAction, nextDate: parseImportDate result }
 * @param {string} status  active | paused | onboarded | unlikely | lost
 * @param {string} nowIso  the import time
 * @param {string} today   local YYYY-MM-DD (for the overdue count)
 * @returns {{ note: null | {text, occurredAt, hasTime}, task: null | {dueDate, text, overdue}, noteCut: boolean }}
 */
export function planLeadHistory(h, status, nowIso, today) {
  const notes = String(h.notes ?? '').trim()
  const action = String(h.nextAction ?? '').trim()
  const hasDate = Boolean(h.nextDate?.ok)
  const lastDay = h.lastUpdate?.ok ? h.lastUpdate.date : null
  const openTask = hasDate && TASK_STATUSES.includes(status)

  // The next action goes into the note whenever it does not become a task.
  const actionLine = action && !openTask ? `Next action: ${action}` : ''
  let text = [notes, actionLine].filter(Boolean).join('\n\n')
  // Notes blank but a Last Update Date and a Next Action exist: keep the date with a short note.
  if (!notes && lastDay && action && !text) text = 'Last update'
  else if (!notes && lastDay && action && text) text = `Last update\n\n${text}`

  let noteCut = false
  if (text.length > NOTE_MAX) { text = text.slice(0, NOTE_MAX); noteCut = true }

  const note = text
    ? { text, occurredAt: lastDay ? dhakaNoonIso(lastDay) : nowIso, hasTime: !lastDay }
    : null
  const task = openTask
    ? { dueDate: h.nextDate.date, text: action || 'Follow up', overdue: h.nextDate.date < today }
    : null
  return { note, task, noteCut }
}

/** Fixed order of the new importer's headers (template and docs). */
export const LEAD_TEMPLATE_HEADERS = [
  'Name', 'Designation', 'Company', 'Headcount', 'Email', 'Phone', 'Priority', 'Lead Status',
  'Source', 'Source Detail', 'Value', 'OTC', 'MMC', 'Recurring Type', 'AMC', 'Modules',
  'Scope of Customization', 'Assignee', 'Notes', 'Last Update Date', 'Next Action', 'Next Follow-up Date',
]
