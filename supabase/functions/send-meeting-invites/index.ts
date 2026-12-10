// send-meeting-invites — step116 Batch 2. Sends, updates and cancels meeting invitations (with a calendar file).
//
//   POST { meetingId, action: 'sync',   removeAttendeeIds?: string[] }   after "Save and send invitations"
//   POST { meetingId, action: 'resend', attendeeId }                     one person, at most once a minute
//   POST { meetingId, action: 'cancel', notify?: boolean }              cancel the meeting and tell everyone invited (notify:false = cancel, send nothing, and record them as told)
//   POST { meetingId, action: 'resend_pending' }                         (Batch 4) the header Resend: everyone who has not answered, each at most once a minute
//   POST { meetingId, action: 'remind', attendeeId }                     (Batch 4) Retry of a FAILED 30-minute reminder for one person
//
// WHO MAY CALL: a signed-in member of the meeting's company who can SEE the meeting under the app's own row level
// security (the check runs with the caller's JWT, so the rules are the app's, not a copy of them here).
//
// WHAT IT NEVER DOES: fail the save because one email failed. Every person is tried one after another with a short
// pause; each failure is written to that person's last_send_error ("Not sent - Retry" on the meeting page) and the
// response lists every result. The email is sent BEFORE the new token is stored, so a failed send never breaks the link
// the person already has; a person is marked invited only after the mail server accepted the message.
//
// TOKENS (owner decision A): every invitation or resend makes a NEW token, stores only its hash and moves the old one
// to the "replaced" list (053's meeting_attendee_rotate_token). The raw token exists only in that email.

import { serveAccount, readBody, requireOrgRole, AccountError } from '../_shared/accounts.ts'
import { json, primaryOrigin } from '../_shared/http.ts'
import { userClient } from '../_shared/supabase.ts'
import { resolveMailConfig, MailError, type MailConfig } from '../_shared/mailer.ts'
import { send } from '../_shared/mailSend.ts'
import { buildIcs } from '../_shared/ics.ts'
import { buildMeetingEmail, formatWhen, rsvpLinks } from '../_shared/meetingEmail.ts'
import { newRsvpToken, tokenExpiry } from '../_shared/rsvpToken.ts'
import { planRetry } from '../_shared/reminderEngine.ts'
import { loadOptOuts, skipsChangeEmail } from '../_shared/emailPrefs.ts'
import { companyLogoUrl } from '../_shared/companyLogo.ts'
import { deliverReminder, toReminderMeeting, toReminderAttendee } from '../_shared/reminderDeliver.ts'
import {
  planSync, planResend, planRemove, planSilentCancel, inviteKey,
  type AttendeeFacts, type MeetingFacts, type PlannedSend,
} from '../_shared/inviteEngine.ts'

const DELAY_MS = 400
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ALL_ROLES = ['Admin', 'AGM', 'Manager', 'Executive', 'Employee']

const RESEND_REFUSALS: Record<string, [number, string]> = {
  rate_limited: [429, 'An invitation was sent to this person less than a minute ago. Wait a moment, then try again.'],
  no_email: [409, 'This person has no email address, so nothing can be sent to them.'],
  completed: [409, 'This meeting is completed, so it cannot be re-invited.'],
  cancelled: [409, 'This meeting is cancelled.'],
  meeting_over: [409, 'This meeting is already over.'],
  no_time: [409, 'Set a date and time before sending invitations.'],
}

type Admin = Awaited<ReturnType<typeof requireOrgRole>>['admin']
type Row = Record<string, any>

interface Result {
  attendeeId: string; email: string | null; name: string
  action: 'invite' | 'update' | 'cancel' | 'reminder'
  status: 'sent' | 'failed' | 'skipped'   // 'skipped' (step118): a CRM user who turned "Meeting changes" e-mail off; recorded as handled, no e-mail
  skippedReason?: 'email_off'
  errorKind?: string; error?: string
}

const toMeetingFacts = (m: Row): MeetingFacts => ({
  status: m.status, startsAt: m.starts_at, endsAt: m.ends_at, icsSequence: m.ics_sequence ?? 0,
  location: m.location, locationUrl: m.location_url,
})
const toAttendeeFacts = (a: Row): AttendeeFacts => ({
  id: a.id, email: a.email, legacy: !!a.legacy, lastInvitedAt: a.last_invited_at,
  lastInviteSequence: a.last_invite_sequence, lastInviteMethod: a.last_invite_method, lastInviteKey: a.last_invite_key,
})

const ATT_COLS = 'id, user_id, email, name, legacy, rsvp, last_invited_at, last_invite_sequence, last_invite_method, last_invite_key, last_send_error, reminder_for, reminder_status, reminder_at'
const MEET_COLS = 'id, org_id, title, description, status, starts_at, ends_at, timezone, ics_uid, ics_sequence, location, location_url, organizer, related_type, related_id'

serveAccount('send-meeting-invites', async (req, cors) => {
  const c = await requireOrgRole(req, ALL_ROLES)
  const b = await readBody(req)
  const meetingId = String(b.meetingId ?? '')
  const action = String(b.action ?? '')
  if (!UUID.test(meetingId)) throw new AccountError(400, 'Choose a meeting.', 'bad_request')
  if (!['sync', 'resend', 'cancel', 'resend_pending', 'remind'].includes(action)) throw new AccountError(400, 'Unknown action.', 'bad_request')

  // Can the caller see this meeting under the app's own rules? (404 either way, so existence is not revealed.)
  const seen = await userClient(req).from('meetings').select('id').eq('id', meetingId).maybeSingle()
  if (seen.error || !seen.data) throw new AccountError(404, 'That meeting no longer exists.', 'not_found')

  const loadMeeting = async (): Promise<Row> => {
    const { data, error } = await c.admin.from('meetings').select(MEET_COLS).eq('id', meetingId).eq('org_id', c.orgId).maybeSingle()
    if (error || !data) throw new AccountError(404, 'That meeting no longer exists.', 'not_found')
    return data
  }
  const loadAttendees = async (): Promise<Row[]> => {
    const { data, error } = await c.admin.from('meeting_attendees').select(ATT_COLS).eq('meeting_id', meetingId).eq('org_id', c.orgId).order('created_at')
    if (error) throw new AccountError(500, 'Could not read the attendees. Please try again.')
    return data ?? []
  }

  let meeting = await loadMeeting()

  if (action === 'cancel') {
    if (meeting.status === 'Completed') throw new AccountError(409, 'A completed meeting cannot be cancelled.', 'conflict')
    if (meeting.status !== 'Cancelled') {
      const up = await c.admin.from('meetings').update({ status: 'Cancelled' }).eq('id', meetingId).eq('org_id', c.orgId)
      if (up.error) throw new AccountError(500, 'Could not cancel the meeting. Please try again.')
      meeting = await loadMeeting()      // the database raised ics_sequence
    }
  }

  const now = Date.now()
  const mf = toMeetingFacts(meeting)
  let attendees = await loadAttendees()
  const results: Result[] = []
  const removed: Array<{ attendeeId: string; name: string; email: string | null; cancelSent: boolean; error?: string }> = []

  // ── one send, fully recorded ────────────────────────────────────────────────
  let cfg: MailConfig | null = null
  let cfgError: MailError | null = null
  try { cfg = resolveMailConfig(Deno.env.toObject()) } catch (e) { cfgError = e as MailError }
  const appUrl = primaryOrigin()
  const mailable = () => attendees.filter((a) => !a.legacy && a.email).map((a) => ({ email: a.email as string, name: a.name as string }))

  // step118: who switched "Meeting changes" e-mail off (CRM users only; an outside guest is always mailed).
  const logoUrl = await companyLogoUrl(c.admin, c.orgId)   // step118: the logo from Settings → Company, at the top of the e-mail
  const changesOff = await loadOptOuts(c.admin, attendees.map((a) => a.user_id), 'emailMeetingChanges')

  const sendOne = async (plan: PlannedSend, to: Row, opts: { recordOnFailure: boolean }): Promise<Result> => {
    const base = { attendeeId: to.id as string, email: to.email as string | null, name: (to.name as string) ?? '', action: plan.kind }
    if (skipsChangeEmail(plan.kind, to.user_id, changesOff)) {
      // Moved or cancelled, but this team member does not want that e-mail. Record it as handled (so it is not re-planned on every save,
      // and a later switch-on does not send an old change), reset the answer on a reschedule, send nothing. No new answer link is made.
      const patch: Row = plan.kind === 'cancel'
        ? { last_invite_method: 'CANCEL', last_invite_sequence: plan.sequence, last_invite_key: null, last_send_error: null }
        : { last_invite_sequence: plan.sequence, last_invite_method: 'REQUEST', last_invite_key: inviteKey(mf), last_send_error: null }
      if (plan.resetRsvp) { patch.rsvp = 'pending'; patch.rsvp_at = null }
      await c.admin.from('meeting_attendees').update(patch).eq('id', to.id)
      return { ...base, status: 'skipped', skippedReason: 'email_off' }
    }
    const fail = async (kind: string, message: string): Promise<Result> => {
      if (opts.recordOnFailure) await c.admin.from('meeting_attendees').update({ last_send_error: message.slice(0, 300) }).eq('id', to.id)
      return { ...base, status: 'failed', errorKind: kind, error: message }
    }
    if (cfgError || !cfg) return fail('not_configured', cfgError?.message ?? 'Email sending is not set up.')
    if (plan.kind !== 'cancel' && !appUrl) return fail('not_configured', 'The APP_URL secret is not set, so the answer buttons cannot be built.')

    try {
      const cancel = plan.kind === 'cancel'
      const when = formatWhen(meeting.starts_at, meeting.ends_at, meeting.timezone)
      const place = [meeting.location].filter(Boolean).join('')
      const token = cancel ? null : await newRsvpToken()
      const mail = buildMeetingEmail({
        kind: plan.kind, title: meeting.title, when, where: place, link: meeting.location_url, agenda: meeting.description,
        recipientName: to.name || null, organizerName: meeting.organizer || null, logoUrl,
        links: token && !cancel ? rsvpLinks(appUrl, token.token) : undefined,
      })
      const ics = buildIcs({
        method: cancel ? 'CANCEL' : 'REQUEST', uid: meeting.ics_uid, sequence: plan.sequence,
        start: meeting.starts_at, end: meeting.ends_at, summary: meeting.title, description: meeting.description,
        location: [meeting.location, meeting.location_url].filter(Boolean).join(' - '), url: meeting.location_url,
        organizer: { email: cfg.fromAddress, name: cfg.fromName },
        attendees: cancel ? [{ email: to.email, name: to.name }] : mailable(),
      })
      await send({ to: to.email, subject: mail.subject, text: mail.text, html: mail.html, ics: { method: cancel ? 'CANCEL' : 'REQUEST', content: ics } })

      // The server accepted it. Record that, and (for an invitation) replace the token.
      if (cancel) {
        await c.admin.from('meeting_attendees').update({ last_invite_method: 'CANCEL', last_invite_sequence: plan.sequence, last_invite_key: null, last_send_error: null }).eq('id', to.id)
      } else {
        const rot = await c.admin.rpc('meeting_attendee_rotate_token', { p_attendee_id: to.id, p_new_hash: token!.hash, p_expires_at: tokenExpiry(meeting.ends_at) })
        const patch: Row = {
          last_invited_at: new Date().toISOString(), last_invite_sequence: plan.sequence, last_invite_method: 'REQUEST',
          last_invite_key: inviteKey(mf), last_send_error: rot.error ? 'Sent, but the answer link could not be saved. Use Resend.' : null,
        }
        if (plan.resetRsvp) { patch.rsvp = 'pending'; patch.rsvp_at = null }
        await c.admin.from('meeting_attendees').update(patch).eq('id', to.id)
      }
      return { ...base, status: 'sent' }
    } catch (e) {
      const me = e instanceof MailError ? e : new MailError('unknown', 'The message could not be built or sent.', String((e as Error)?.message ?? ''))
      console.error(`[send-meeting-invites] ${plan.kind} failed (${me.kind}):`, me.detail || me.message)   // never a body, token or password
      return fail(me.kind, me.message)
    }
  }

  const runAll = async (plans: PlannedSend[]) => {
    for (let i = 0; i < plans.length; i++) {
      const row = attendees.find((a) => a.id === plans[i].attendeeId)
      if (!row) continue
      results.push(await sendOne(plans[i], row, { recordOnFailure: true }))
      if (i < plans.length - 1) await sleep(DELAY_MS)
    }
  }

  // ── actions ─────────────────────────────────────────────────────────────────
  if (action === 'remind') {
    // Retry of a failed 30-minute reminder. The clock never retries on its own; this is the person pressing Retry.
    const attendeeId = String(b.attendeeId ?? '')
    const row = attendees.find((a) => a.id === attendeeId)
    if (!row) throw new AccountError(404, 'That attendee is no longer on the meeting.', 'not_found')
    const p = planRetry(toReminderMeeting(meeting), toReminderAttendee(row), now)
    if (!p.ok) {
      const msg: Record<string, string> = {
        closed: 'This meeting is not open, so no reminder is sent.', no_time: 'Set a date and time first.', started: 'This meeting has already started.',
        no_email: 'This person has no email address.', said_no: 'This person answered No, so no reminder is sent.', not_failed: 'There is no failed reminder to retry.',
      }
      throw new AccountError(409, msg[p.reason], 'conflict')
    }
    const claimed = await c.admin.rpc('meeting_reminder_claim', { p_attendee_id: attendeeId, p_starts_at: meeting.starts_at, p_retry: true })
    if (claimed.error || claimed.data !== true) throw new AccountError(409, 'This reminder is already being sent. Check again in a moment.', 'conflict')
    const d = await deliverReminder(c.admin, meetingId, attendeeId)
    const at = new Date().toISOString()
    if (d.ok) await c.admin.from('meeting_attendees').update({ reminder_status: 'sent', reminder_at: at, reminder_error: null }).eq('id', attendeeId)
    else await c.admin.from('meeting_attendees').update({ reminder_status: 'failed', reminder_at: at, reminder_error: d.message.slice(0, 300) }).eq('id', attendeeId)
    results.push({ attendeeId, email: row.email, name: row.name ?? '', action: 'reminder', status: d.ok ? 'sent' : 'failed', ...(d.ok ? {} : { errorKind: d.kind, error: d.message }) })
  } else if (action === 'cancel' && b.notify === false) {
    // Cancelled on purpose WITHOUT telling anyone: send nothing, but record each invited person as cancelled, so that a later save
    // of this cancelled meeting does not email them the cancellation after all.
    const marks = planSilentCancel(mf, attendees.map(toAttendeeFacts))
    for (const m of marks) {
      const up = await c.admin.from('meeting_attendees').update({ last_invite_method: 'CANCEL', last_invite_sequence: m.sequence, last_invite_key: null }).eq('id', m.attendeeId).eq('org_id', c.orgId)
      if (up.error) throw new AccountError(500, 'The meeting is cancelled, but its attendees could not be marked. Please try again.')
    }
    return json({ ok: true, sent: 0, failed: 0, results: [], removed, silent: marks.length, mailConfigured: !cfgError }, 200, cors)
  } else if (action === 'resend_pending') {
    // The header Resend: everyone who has not answered, each at most once a minute. A person who was sent something under a
    // minute ago is skipped (reported), not an error for the others. If NOBODY can be sent because the meeting itself does not
    // allow it (cancelled, completed, over, no time), that is the answer.
    const plans: PlannedSend[] = []
    const skipped: Array<{ attendeeId: string; name: string; reason: string }> = []
    let meetingRefusal: string | null = null
    for (const a of attendees) {
      if (a.legacy || !a.email || a.rsvp !== 'pending') continue
      const p = planResend(mf, toAttendeeFacts(a), now)
      if (p.ok) plans.push(p.send)
      else if (p.reason === 'rate_limited' || p.reason === 'no_email') skipped.push({ attendeeId: a.id, name: a.name ?? '', reason: p.reason })
      else meetingRefusal = p.reason
    }
    if (!plans.length && meetingRefusal) throw new AccountError(RESEND_REFUSALS[meetingRefusal][0], RESEND_REFUSALS[meetingRefusal][1], 'conflict')
    await runAll(plans)
    return json({
      ok: true, sent: results.filter((r) => r.status === 'sent').length, failed: results.filter((r) => r.status === 'failed').length,
      results, skipped, removed, mailConfigured: !cfgError,
    }, 200, cors)
  } else if (action === 'resend') {
    const attendeeId = String(b.attendeeId ?? '')
    const row = attendees.find((a) => a.id === attendeeId)
    if (!row) throw new AccountError(404, 'That attendee is no longer on the meeting.', 'not_found')
    const p = planResend(mf, toAttendeeFacts(row), now)
    if (!p.ok) {
      const [status, message] = RESEND_REFUSALS[p.reason]
      throw new AccountError(status, message, p.reason === 'rate_limited' ? 'rate_limited' : 'conflict')
    }
    await runAll([p.send])
  } else {
    // removals first: tell the person, then delete the row (the browser can no longer delete attendees itself)
    const removeIds = Array.isArray(b.removeAttendeeIds) ? (b.removeAttendeeIds as unknown[]).map(String).filter((x) => UUID.test(x)) : []
    for (const id of removeIds) {
      const row = attendees.find((a) => a.id === id)
      if (!row) continue
      const plan = planRemove(mf, toAttendeeFacts(row), now)
      let cancelSent = false
      let error: string | undefined
      if (plan) {
        const r = await sendOne(plan, row, { recordOnFailure: false })
        cancelSent = r.status === 'sent'
        if (!cancelSent) error = r.error
        await sleep(DELAY_MS)
      }
      const del = await c.admin.from('meeting_attendees').delete().eq('id', id).eq('org_id', c.orgId)
      if (del.error) throw new AccountError(500, 'Could not remove that attendee. Please try again.')
      removed.push({ attendeeId: id, name: row.name ?? '', email: row.email, cancelSent, ...(error ? { error } : {}) })
    }
    if (removeIds.length) attendees = await loadAttendees()

    const plan = planSync(mf, attendees.map(toAttendeeFacts), now)
    await runAll(plan.sends)
  }

  const failed = results.filter((r) => r.status === 'failed').length
  return json({
    ok: true,
    sent: results.filter((r) => r.status === 'sent').length,
    failed,
    results,
    removed,
    mailConfigured: !cfgError,
  }, 200, cors)
})
