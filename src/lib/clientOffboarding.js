// ─── Client offboarding, contract reminders, renewals (step117b) ─────────────────────────────────────────────
// Pure rules, no React and no network, so every threshold is unit-tested (scripts in the scratchpad + handover 52).
//
//   status        clients.status = 'Offboarded' is the only marker (set by the offboard_client function).
//   days left     whole calendar days from TODAY to the contract end date. End day itself = 0 days left.
//   chips         30 / 60 / 90: a client is inside a chip when 0 <= daysLeft <= chip (exactly 90 is inside 90).
//   reminders     NOTHING is stored. The reminder for stage 90 / 60 / 30 is derived from the dates: it exists from the day
//                 (end − stage) on, until the contract ends. No cron, no rows.
//   effective end the later of the client's contract end and the active terms' own end when a newer terms record starts after
//                 the old end (a renewal that has been recorded through the terms flow).
import { addDays, addMonths, daysBetween, formatDate } from './commercialTerms.js'

export const OFFBOARDED = 'Offboarded'
export const OFFBOARD_REASONS = ['Price', 'Switched vendor', 'Closed down', 'Merged', 'No longer needed', 'Other']
export const NOTE_REQUIRED_REASON = 'Other'
export const ENDING_CHIPS = [30, 60, 90]
export const REMINDER_STAGES = [90, 60, 30]
export const DELETE_WINDOW_DAYS = 14

export const isOffboarded = (c) => c?.status === OFFBOARDED

/** The offboard dialog's problems, one string each ([] = ok). */
export function offboardProblems({ reason, leftOn, note, today }) {
  const out = []
  if (!reason) out.push('Choose why the client left.')
  if (!leftOn) out.push('Enter the date the client left.')
  else if (today && leftOn > today) out.push('The date the client left cannot be after today.')
  if (reason === NOTE_REQUIRED_REASON && !String(note ?? '').trim()) out.push('Add a note: say what the other reason was.')
  return out
}

/** Contract end the app works with (see header). null = this client has no contract end date. */
export function effectiveContractEnd(c) {
  const end = c?.contractEndDate || null
  const ts = c?.termsStartDate || null
  const lock = Number(c?.termsLockMonths)
  // A terms record that starts after the contract on the client row is a recorded renewal: its own period is the live one.
  if (end && ts && lock > 0 && ts > end) return addDays(addMonths(ts, lock), -1)
  return end
}

/** Whole days to the end date (negative once it has passed). null without a date. */
export function daysLeft(endIso, todayIso) {
  if (!endIso || !todayIso) return null
  return daysBetween(todayIso, endIso)
}

/** Inside chip N: it ends within N days, today included, and has not ended. */
export const withinChip = (days, chip) => days !== null && days !== undefined && days >= 0 && days <= chip

/** The smallest reminder stage (90 / 60 / 30) that has been reached, or null when more than 90 days remain or it ended. */
export function currentStage(days) {
  if (days === null || days === undefined || days < 0) return null
  const hit = REMINDER_STAGES.filter((s) => days <= s)
  return hit.length ? Math.min(...hit) : null
}

/** The three reminders of a contract: date, and whether the date has come. */
export function reminderSchedule(endIso, todayIso) {
  if (!endIso) return []
  return REMINDER_STAGES.map((stage) => {
    const date = addDays(endIso, -stage)
    return { stage, date, sent: date <= todayIso }
  })
}

/** "30-day reminder sent 28 Nov" / "Next: 30-day reminder on 16 Dec" for the Contracts ending soon view. */
export function reminderSummary(endIso, todayIso) {
  const days = daysLeft(endIso, todayIso)
  if (days === null || days < 0) return ''
  const sched = reminderSchedule(endIso, todayIso)
  const short = (iso) => formatDate(iso).replace(/ \d{4}$/, '')
  const next = sched.find((r) => !r.sent)          // the next one still to go out, else the last one that did
  if (next) return `Next: ${next.stage}-day reminder on ${short(next.date)}`
  const last = sched[sched.length - 1]
  return `${last.stage}-day reminder sent ${short(last.date)}`
}

/** Contract ended and nothing recorded since: the amber note + "Record renewal". Offboarded clients never. */
export function renewalNotRecorded(c, todayIso) {
  if (!c || isOffboarded(c)) return false
  const end = effectiveContractEnd(c)
  return Boolean(end) && end < todayIso
}

/** One row of the Contracts ending soon view, or null when the client does not belong there. chip = 30 | 60 | 90. */
export function endingSoonRow(c, chip, todayIso) {
  if (!c || isOffboarded(c)) return null
  const end = effectiveContractEnd(c)
  if (!end) return null
  const days = daysLeft(end, todayIso)
  if (days === null) return null
  if (days < 0) return { client: c, end, days, ended: true }
  return withinChip(days, chip) ? { client: c, end, days, ended: false } : null
}

/** Rows sorted by end date, soonest (or longest ended) first. */
export function endingSoonRows(clients, chip, todayIso) {
  return (clients ?? []).map((c) => endingSoonRow(c, chip, todayIso)).filter(Boolean)
    .sort((a, b) => (a.end < b.end ? -1 : a.end > b.end ? 1 : String(a.client.name ?? '').localeCompare(String(b.client.name ?? ''))))
}

/** Badge text + tone for the Days left column. */
export function daysLeftBadge(days) {
  if (days < 0) { const n = -days; return { text: `Ended ${n} ${n === 1 ? 'day' : 'days'} ago`, tone: 'amber' } }
  if (days === 0) return { text: 'Today', tone: 'red' }
  return { text: `${days} ${days === 1 ? 'day' : 'days'}`, tone: days <= 30 ? 'red' : days <= 60 ? 'amber' : 'grey' }
}

/** The renewal's prefilled start: the day after the contract ended. */
export const renewalStart = (endIso) => (endIso ? addDays(endIso, 1) : '')

/**
 * Mirror of the database rule (client_delete_allowed in 058): Admin, created in the last 14 days, never offboarded.
 * The database is the judge; this is for the tests and as the fallback while the answer is loading (= not allowed).
 */
export function deleteEligible({ isAdmin, createdAt, everOffboarded, now = new Date() }) {
  if (!isAdmin || everOffboarded) return false
  const t = new Date(createdAt).getTime()
  if (!Number.isFinite(t)) return false
  return t > now.getTime() - DELETE_WINDOW_DAYS * 86400000
}

/** Total recurring / headcount figures leave offboarded clients out. */
export const countedClients = (clients) => (clients ?? []).filter((c) => !isOffboarded(c))
