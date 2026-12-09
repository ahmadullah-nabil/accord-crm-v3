// ─── Meeting attendees (step116, Batch 1) ──────────────────────────────────────
// Pure rules for the people on a meeting. No React, no Supabase, so they can be tested.
//
// An attendee ("item") is one of
//   { kind: 'user',     userId, email, name }        a CRM user (the email comes from their profile)
//   { kind: 'external', email, name }                a typed email, or a contact
//   { legacy: true, name }                           a name from an old meeting that could not be matched to one
//                                                    person: no email, nothing is ever sent to it
// Database rows (meeting_attendees) map to and from these with fromRow / toInsertRow.

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Lower-cased, trimmed. '' when not a string. */
export const normalizeEmail = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '')

export const isValidEmail = (v) => EMAIL_RE.test(normalizeEmail(v))

/** The identity used to spot duplicates: a CRM user by id, anyone with an email by that email, a legacy name by name. */
export function attendeeKey(a) {
  if (!a) return ''
  if (a.legacy) return `n:${String(a.name ?? '').trim().toLowerCase()}`
  if (a.kind === 'user' && a.userId) return `u:${a.userId}`
  return `e:${normalizeEmail(a.email)}`
}

/** A CRM user and a typed email that is the same address are the same person: both keys are checked. */
function keysOf(a) {
  const keys = [attendeeKey(a)]
  if (!a.legacy && a.email) keys.push(`e:${normalizeEmail(a.email)}`)
  return keys
}

/** Clean one item: lower-case the email, trim the name. Returns null when it cannot be a valid attendee. */
export function cleanAttendee(a) {
  if (!a || typeof a !== 'object') return null
  const name = String(a.name ?? '').trim()
  if (a.legacy) return name ? { legacy: true, kind: 'external', name } : null
  const email = normalizeEmail(a.email)
  if (!EMAIL_RE.test(email)) return null
  if (a.kind === 'user') {
    if (!a.userId) return null
    return { kind: 'user', userId: a.userId, email, name }
  }
  return { kind: 'external', email, name }
}

/** Clean every item and drop duplicates and invalid entries. The first one wins; order is kept. */
export function dedupeAttendees(list) {
  const seen = new Set()
  const out = []
  for (const raw of Array.isArray(list) ? list : []) {
    const a = cleanAttendee(raw)
    if (!a) continue
    const keys = keysOf(a)
    if (keys.some((k) => seen.has(k))) continue
    keys.forEach((k) => seen.add(k))
    out.push(a)
  }
  return out
}

/** Can this address be added to the list? { ok, email } or { ok:false, error } with words for the field. */
export function checkNewEmail(raw, current = []) {
  const email = normalizeEmail(raw)
  if (!EMAIL_RE.test(email)) return { ok: false, error: 'That does not look like an email address.' }
  if (current.some((a) => !a.legacy && normalizeEmail(a.email) === email)) return { ok: false, error: 'That address is already added.' }
  return { ok: true, email }
}

// ── Database rows ──────────────────────────────────────────────────────────────

/** meeting_attendees row -> item (plus the facts the detail page shows). */
export function fromRow(row) {
  if (!row) return null
  const base = {
    id: row.id, name: row.name ?? '', rsvp: row.rsvp ?? 'pending',
    lastSendError: row.last_send_error ?? null, lastInvitedAt: row.last_invited_at ?? null,
    // step116 Batch 4: the 30-minute reminder record (reminderFor = the meeting start it was for)
    reminderFor: row.reminder_for ?? null, reminderAt: row.reminder_at ?? null,
    reminderStatus: row.reminder_status ?? null, reminderError: row.reminder_error ?? null,
  }
  if (row.legacy) return { ...base, legacy: true, kind: 'external' }
  if (row.kind === 'user') return { ...base, kind: 'user', userId: row.user_id ?? null, email: row.email ?? '' }
  return { ...base, kind: 'external', email: row.email ?? '' }
}

/**
 * Where a meeting's History line is written (step116 Batch 3). On the RELATED lead / client / opportunity when there is one, because
 * that is the record whose History tab people read; otherwise on the meeting itself. (Batch 2 wrote every line on the meeting, so
 * none of them showed on the lead's History tab.) The same map is in supabase/functions/_shared/rsvpApi.ts for arriving answers.
 */
const HISTORY_ENTITY = { Lead: 'lead', Client: 'client', Opportunity: 'opportunity' }
export function historyTarget(meeting) {
  const type = HISTORY_ENTITY[meeting?.relatedType]
  if (type && meeting.relatedId) return { type, id: meeting.relatedId, label: meeting.relatedLabel || meeting.title }
  return { type: 'meeting', id: meeting?.id, label: meeting?.title }
}

/** Counts for the summary chips. Only people who can answer count: a stored attendee with an email who was sent an invitation. */
export function answerCounts(people) {
  const c = { yes: 0, maybe: 0, no: 0, pending: 0 }
  for (const p of people) {
    if (!p.canAnswer) continue
    c[p.rsvp === 'yes' || p.rsvp === 'maybe' || p.rsvp === 'no' ? p.rsvp : 'pending'] += 1
  }
  return { ...c, total: c.yes + c.maybe + c.no + c.pending }
}

/** item -> the only columns the browser may insert. org_id and everything else is filled in by the database. */
export function toInsertRow(meetingId, a) {
  if (a.legacy) return { meeting_id: meetingId, kind: 'external', name: a.name, legacy: true }
  if (a.kind === 'user') return { meeting_id: meetingId, kind: 'user', user_id: a.userId, email: a.email, name: a.name ?? '' }
  return { meeting_id: meetingId, kind: 'external', email: a.email, name: a.name ?? '' }
}

/**
 * What to add and what to remove so the stored attendees become `desired`.
 * People who stay are left alone (their answer and invitation record are kept).
 * @param {Array} existing items from fromRow (they carry `id`)
 * @param {Array} desired  items from the picker
 * @returns {{ add: Array, remove: Array }} add: items; remove: existing items (with id)
 */
export function diffAttendees(existing, desired) {
  const want = dedupeAttendees(desired)
  const wantKeys = new Set(want.flatMap(keysOf))
  const have = (Array.isArray(existing) ? existing : []).filter(Boolean)
  const haveKeys = new Set(have.flatMap((a) => keysOf(a)))
  const add = want.filter((a) => !keysOf(a).some((k) => haveKeys.has(k)))
  const remove = have.filter((a) => !keysOf(a).some((k) => wantKeys.has(k)))
  return { add, remove }
}

/**
 * Older meetings: people who were stored before this engine, shown (and adopted on the next save) when the meeting
 * has no attendee rows yet. Typed emails keep their address; CRM user names have no email, so they stay name-only.
 * Nothing here is ever sent anything.
 */
export function legacyAttendeesOf(meeting) {
  const out = []
  for (const a of Array.isArray(meeting?.attendees) ? meeting.attendees : []) {
    const item = cleanAttendee({ kind: 'external', email: a?.email, name: a?.name })
    if (item) out.push(item)
  }
  const named = new Set(out.map((a) => String(a.name).toLowerCase()))
  for (const p of Array.isArray(meeting?.participants) ? meeting.participants : []) {
    const name = String(p ?? '').trim()
    if (name && !named.has(name.toLowerCase())) out.push({ legacy: true, kind: 'external', name })
  }
  return dedupeAttendees(out)
}

/** The people to show for a meeting: its rows, or (for an older meeting with none) what was stored before. */
export function attendeesToShow(meeting, rows) {
  if (Array.isArray(rows) && rows.length) return rows.map(fromRow).filter(Boolean)
  return legacyAttendeesOf(meeting)
}

/** True when the new engine owns this meeting's invitations: at least one attendee row that can actually be emailed. */
export function isEngineManaged(rows) {
  return Array.isArray(rows) && rows.some((r) => r && !r.legacy && r.email)
}
