// ─── Contract reminders at 90 / 60 / 30 days (step117b) ─────────────────────────────────────────────────────
// DERIVED, not stored: nothing here is written to the database and no scheduled job runs. Each time the notifications are
// shown, the current stage of every client's contract is worked out from its dates (lib/clientOffboarding.js):
//   more than 90 days left  → nothing        90 to 61 days → the 90-day reminder        60 to 31 → the 60-day        30 to 0 → the 30-day
// Only the newest stage is shown per client. An offboarded client never reminds, a client without an end date never does, and a
// contract that has already ended is the amber "renewal not recorded" note instead, not a reminder.
// "Read" is remembered in this browser only (localStorage): there is no row to flag. Dismiss and Pin are not offered on these.
import { effectiveContractEnd, daysLeft, currentStage, isOffboarded } from './clientOffboarding.js'
import { addDays, formatDate } from './commercialTerms.js'

export const contractReminderId = (clientId, endIso, stage) => `contract:${clientId}:${endIso}:${stage}`

export function contractReminders(clients, today, seen = new Set()) {
  const out = []
  for (const c of clients ?? []) {
    if (!c || isOffboarded(c)) continue
    const end = effectiveContractEnd(c)
    const days = daysLeft(end, today)
    const stage = currentStage(days)
    if (!stage) continue
    const id = contractReminderId(c.id, end, stage)
    const name = c.name || 'A client'
    out.push({
      id, type: 'contract_reminder', category: 'Clients', entityType: 'client', entityId: c.id, derived: true,
      title: days === 0 ? `${name}: contract ends today` : `${name}: contract ends in ${days} ${days === 1 ? 'day' : 'days'}`,
      body: `Contract ends on ${formatDate(end)}. This is the ${stage}-day reminder.`,
      createdAt: new Date(`${addDays(end, -stage)}T00:00:00`).toISOString(),
      isRead: seen.has(id), isPinned: false, stage, daysLeft: days,
    })
  }
  return out
}
