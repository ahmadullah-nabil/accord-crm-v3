// ─── _shared/rsvpApi.ts ───────────────────────────────────────────────────────
// step116 Batch 3. The whole behaviour of the public answer-link API, with every outside thing (database, clock,
// rate limit) handed in as `deps`. index.ts of meeting-rsvp wires the real ones; tests/t123 wire in-memory ones.
// No Deno-only code here, so Node tests run this very file.
//
// TWO CALLS, NO PAGE (Edge Functions cannot serve HTML on supabase.co; the page is a React route):
//   GET  ?t=<token>      what the page may show. NEVER records anything, whatever else is in the URL.
//   POST {t, a}          records the answer. The only place an answer is written.
// The Yes / Maybe / No link in the email only opens the page with that choice pre-selected (the page reads ?a= itself);
// a mail scanner that opens the link therefore cannot record an answer. The function does not even read `a` on GET.
//
// STATES the page is told:
//   current    this is the latest link and the meeting is open: the answer may be given
//   replaced   a newer invitation was sent to this person since
//   expired    the 7 days after the meeting are over
//   cancelled  the meeting was cancelled
//   invalid    not a link we ever issued (or a person who was removed)
// Precedence when more than one is true: invalid, cancelled, replaced, expired, current. A cancelled meeting says
// "cancelled" even through an older link, because a cancellation is itself a newer message that replaced the buttons.
//
// WHAT IS NEVER RETURNED: other attendees, any email address, any token or hash, the organiser, internal ids.
// An answer of "No" changes the attendee's own row only. It never touches the meeting.

import { isRsvpAnswer, type RsvpAnswer } from './rsvpToken.ts'
import { tokenLooksValid, sha256Hex } from './invites.ts'

export type RsvpState = 'current' | 'replaced' | 'expired' | 'cancelled' | 'invalid'
export type StoredAnswer = RsvpAnswer | 'pending'

export type Found  = { attendeeId: string; state: 'current' | 'replaced'; expiresAt: string | null }
export type Loaded = {
  name: string
  email: string | null
  /** The CRM user behind this attendee (kind 'user'), else null. */
  userId: string | null
  rsvp: StoredAnswer
  meeting: {
    id: string; orgId: string; title: string; status: string
    startsAt: string | null; endsAt: string | null; timezone: string | null
    relatedType: string | null; relatedId: string | null; relatedLabel: string | null
    organizerId: string | null; organizer: string | null
  }
}

export interface RsvpDeps {
  cors: Record<string, string>
  ip: string
  now: () => number
  blocked: (ip: string) => Promise<boolean>
  noteFailure: (ip: string) => Promise<void>
  find: (hash: string) => Promise<Found | null>
  load: (attendeeId: string) => Promise<Loaded | null>
  /**
   * Writes the answer ONLY if `hash` is still the attendee's current token.
   * matched: the link was still current. changed: the stored answer actually changed (decided by the write itself, so two
   * overlapping requests with the same answer cannot both report a change).
   */
  record: (attendeeId: string, hash: string, answer: RsvpAnswer, nowIso: string) => Promise<{ matched: boolean; changed: boolean }>
  history: (row: Record<string, unknown>) => Promise<void>
  /** Batch 4: tells the organizer in the bell. Called once per real change of answer, never for a repeated answer. */
  notify: (n: AnswerNotification) => Promise<void>
}

const NO_STORE = { 'Cache-Control': 'no-store' }
const send = (body: unknown, status: number, cors: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...NO_STORE, ...cors } })

export const LABEL: Record<RsvpAnswer, string> = { yes: 'Yes', maybe: 'Maybe', no: 'No' }

/** Pure: which state a found link is in. `loaded` null means the person or meeting is gone. */
export function decideState(found: Found | null, loaded: Loaded | null, now: number): RsvpState {
  if (!found || !loaded) return 'invalid'
  if (loaded.meeting.status === 'Cancelled') return 'cancelled'
  if (found.state === 'replaced') return 'replaced'
  if (found.expiresAt && new Date(found.expiresAt).getTime() <= now) return 'expired'
  return 'current'
}

/** What the page may show for a state. A replaced link shows nothing about the meeting. */
export function viewFor(state: RsvpState, loaded: Loaded | null) {
  if (!loaded || state === 'invalid' || state === 'replaced') return { state }
  return {
    state,
    title: loaded.meeting.title,
    startsAt: loaded.meeting.startsAt,
    endsAt: loaded.meeting.endsAt,
    timezone: loaded.meeting.timezone,
    status: loaded.meeting.status,
    answer: loaded.rsvp,
    name: loaded.name,
  }
}

/** What the bell entry says (design-reference/notifications.html: "Name said Yes" + meeting title and time, Open meeting). */
export interface AnswerNotification {
  orgId: string
  organizerId: string | null
  organizerName: string | null
  attendeeUserId: string | null
  row: { actor: string; category: 'Meetings'; type: 'meeting_answer'; title: string; body: string; entity_type: 'meeting'; entity_id: string; metadata: Record<string, unknown> }
}

/** "24 Dec 09:00" in the meeting's own zone (falls back to Asia/Dhaka for an unknown zone). */
export function shortWhen(startsAt: string | null, timeZone: string | null): string {
  if (!startsAt) return ''
  let tz = timeZone || 'Asia/Dhaka'
  try { new Intl.DateTimeFormat('en-GB', { timeZone: tz }) } catch { tz = 'Asia/Dhaka' }
  const d = new Date(startsAt)
  const day = new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: 'numeric', month: 'short' }).format(d)
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)
  return `${day} ${hm}`
}

export function answerNotification(l: Loaded, answer: RsvpAnswer): AnswerNotification {
  const m = l.meeting
  const who = l.name || l.email || 'An attendee'
  const when = shortWhen(m.startsAt, m.timezone)
  return {
    orgId: m.orgId, organizerId: m.organizerId, organizerName: m.organizer, attendeeUserId: l.userId,
    row: {
      actor: who, category: 'Meetings', type: 'meeting_answer',
      title: `${who} said ${LABEL[answer]}`,
      body: [m.title, when].filter(Boolean).join(', '),
      entity_type: 'meeting', entity_id: m.id,
      metadata: { meetingId: m.id, answer },
    },
  }
}

const HISTORY_ENTITY: Record<string, string> = { Lead: 'lead', Client: 'client', Opportunity: 'opportunity' }

/** The History line for an arriving answer: on the related lead / client when there is one, otherwise on the meeting. */
export function answerHistoryRow(l: Loaded, answer: RsvpAnswer, previous: StoredAnswer): Record<string, unknown> {
  const m = l.meeting
  const type = m.relatedType ? HISTORY_ENTITY[m.relatedType] : undefined
  const onRelated = Boolean(type && m.relatedId)
  return {
    org_id: m.orgId,
    type: 'meeting_rsvp',
    actor: l.name || l.email || 'An attendee',
    actor_id: null,
    action: `replied ${LABEL[answer]} to the meeting invitation`,
    subject: m.title,
    detail: previous !== 'pending' ? `Changed from ${LABEL[previous as RsvpAnswer]}` : '',
    entity_type: onRelated ? type : 'meeting',
    entity_id: onRelated ? m.relatedId : m.id,
    entity_label: onRelated ? (m.relatedLabel ?? m.title) : m.title,
    metadata: { engine: true, meetingId: m.id, answer },
  }
}

export async function handleRsvp(req: Request, deps: RsvpDeps): Promise<Response> {
  const { cors } = deps
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'GET' && req.method !== 'POST') return send({ error: { code: 'method', message: 'Use GET or POST.' } }, 405, cors)

  // Read the request. GET takes only `t`; POST takes `t` and `a` from the JSON body.
  let token: unknown
  let answer: unknown
  if (req.method === 'GET') {
    token = new URL(req.url).searchParams.get('t')
  } else {
    let b: Record<string, unknown> = {}
    try { const j = await req.json(); if (j && typeof j === 'object') b = j } catch { /* empty */ }
    token = b.t
    answer = b.a
  }

  if (await deps.blocked(deps.ip)) {
    return send({ error: { code: 'rate_limited', message: 'Too many tries from this connection. Please wait a few minutes and try again.' } }, 429, cors)
  }

  if (req.method === 'POST' && !isRsvpAnswer(answer)) {
    return send({ error: { code: 'bad_answer', message: 'Choose Yes, Maybe or No.' } }, 400, cors)
  }

  if (!tokenLooksValid(token)) {
    await deps.noteFailure(deps.ip)
    return send({ state: 'invalid' }, 200, cors)
  }

  const hash = await sha256Hex(token)
  const found = await deps.find(hash)
  const loaded = found ? await deps.load(found.attendeeId) : null
  const state = decideState(found, loaded, deps.now())

  if (state === 'invalid') {
    await deps.noteFailure(deps.ip)
    return send({ state }, 200, cors)
  }

  // GET: describe only. Nothing below this line runs for a GET.
  if (req.method === 'GET') return send(viewFor(state, loaded), 200, cors)

  // POST on a link that cannot be answered: say why, record nothing.
  if (state !== 'current') return send({ ok: false, ...viewFor(state, loaded) }, 200, cors)

  const a = answer as RsvpAnswer
  const previous = loaded!.rsvp
  const rec = await deps.record(found!.attendeeId, hash, a, new Date(deps.now()).toISOString())
  if (!rec.matched) {
    // The link was replaced between the lookup and the write. Treat exactly like a replaced link.
    return send({ ok: false, state: 'replaced' }, 200, cors)
  }
  if (rec.changed) {
    // Best effort: a History or bell failure never undoes or hides the recorded answer.
    try { await deps.history(answerHistoryRow(loaded!, a, previous)) } catch (e) { console.error('[meeting-rsvp] history failed:', (e as Error)?.message ?? 'error') }
    try { await deps.notify(answerNotification(loaded!, a)) } catch (e) { console.error('[meeting-rsvp] notification failed:', (e as Error)?.message ?? 'error') }
  }
  return send({ ok: true, ...viewFor('current', { ...loaded!, rsvp: a }), changed: rec.changed }, 200, cors)
}
