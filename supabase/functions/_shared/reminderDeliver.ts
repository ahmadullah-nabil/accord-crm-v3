// ─── _shared/reminderDeliver.ts ───────────────────────────────────────────────
// step116 Batch 4. The Deno side of the reminder: wires the shared engine (reminderEngine.ts) to the database and the shared
// mailer. Used by send-meeting-reminders (the clock) and send-meeting-invites (the Retry button), so a reminder is built and
// sent by exactly one piece of code.
//
// ORDER, as for invitations: send first, store the new token after. A failed send never breaks the link the person already has.
// The reminder carries the same three answer buttons as the invitation, with a NEW token (same rules: only the hash is stored,
// the old link becomes "replaced", expiry = meeting end + 7 days). It carries no calendar file.
// Nothing here logs a body, a token or a password.

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { MailError } from './mailer.ts'
import { send } from './mailSend.ts'
import { buildMeetingEmail, formatWhen, rsvpLinks } from './meetingEmail.ts'
import { newRsvpToken, tokenExpiry } from './rsvpToken.ts'
import { primaryOrigin } from './http.ts'
import { loadOptOuts } from './emailPrefs.ts'
import { companyLogoUrl } from './companyLogo.ts'
import type { DeliverResult, ReminderAttendee, ReminderMeeting, RunDeps } from './reminderEngine.ts'

type Row = Record<string, any>

export const MEETING_COLS = 'id, org_id, title, description, status, starts_at, ends_at, timezone, location, location_url, organizer'
export const ATTENDEE_COLS = 'id, meeting_id, user_id, email, name, legacy, rsvp, last_invited_at, last_invite_method, reminder_for, reminder_status, reminder_at'

const VIDEO = ['Google Meet', 'Zoom', 'Microsoft Teams']
const joinLabel = (location?: string | null) => (location && VIDEO.includes(location) ? `Join ${location}` : 'Join meeting')

export const toReminderMeeting = (m: Row): ReminderMeeting => ({ id: m.id, status: m.status, startsAt: m.starts_at, endsAt: m.ends_at })
export const toReminderAttendee = (a: Row): ReminderAttendee => ({
  id: a.id, email: a.email, legacy: !!a.legacy, rsvp: a.rsvp ?? 'pending',
  lastInvitedAt: a.last_invited_at, lastInviteMethod: a.last_invite_method,
  reminderFor: a.reminder_for, reminderStatus: a.reminder_status, reminderAt: a.reminder_at,
})

/** Build and send one reminder. Never throws. */
export async function deliverReminder(admin: SupabaseClient, meetingId: string, attendeeId: string): Promise<DeliverResult> {
  try {
    const mq = await admin.from('meetings').select(MEETING_COLS).eq('id', meetingId).maybeSingle()
    const aq = await admin.from('meeting_attendees').select('id, email, name, meeting_id').eq('id', attendeeId).maybeSingle()
    if (mq.error || !mq.data || aq.error || !aq.data || aq.data.meeting_id !== meetingId) {
      return { ok: false, kind: 'not_found', message: 'The meeting or the person is no longer there.' }
    }
    const m = mq.data as Row, a = aq.data as Row
    const appUrl = primaryOrigin()
    if (!appUrl) return { ok: false, kind: 'not_configured', message: 'The APP_URL secret is not set, so the answer buttons cannot be built.' }
    if (!m.starts_at || !m.ends_at) return { ok: false, kind: 'no_time', message: 'The meeting has no date and time.' }

    const token = await newRsvpToken()
    const mail = buildMeetingEmail({
      kind: 'reminder', title: m.title, when: formatWhen(m.starts_at, m.ends_at, m.timezone),
      where: m.location || null, link: m.location_url, joinLabel: joinLabel(m.location), agenda: null,
      recipientName: a.name || null, organizerName: m.organizer || null, logoUrl: await companyLogoUrl(admin, m.org_id),
      links: rsvpLinks(appUrl, token.token),
    })
    await send({ to: a.email, subject: mail.subject, text: mail.text, html: mail.html })

    // Accepted by the mail server: now replace the token. If that fails the mail still went; the card says so on the next look.
    const rot = await admin.rpc('meeting_attendee_rotate_token', { p_attendee_id: attendeeId, p_new_hash: token.hash, p_expires_at: tokenExpiry(m.ends_at) })
    if (rot.error) console.error('[reminder] sent, but the new answer link could not be stored')
    return { ok: true }
  } catch (e) {
    const me = e instanceof MailError ? e : new MailError('unknown', 'The reminder could not be built or sent.', String((e as Error)?.message ?? ''))
    console.error(`[reminder] failed (${me.kind}):`, me.detail || me.message)
    return { ok: false, kind: me.kind, message: me.message }
  }
}

/** The real dependencies for runReminders(). */
export function reminderRunDeps(admin: SupabaseClient): RunDeps {
  return {
    now: () => Date.now(),
    async loadDue(nowIso, untilIso) {
      const mq = await admin.from('meetings').select(MEETING_COLS)
        .in('status', ['Scheduled', 'Rescheduled']).gt('starts_at', nowIso).lte('starts_at', untilIso)
      if (mq.error) throw mq.error
      const meetings = (mq.data ?? []) as Row[]
      if (!meetings.length) return []
      const aq = await admin.from('meeting_attendees').select(ATTENDEE_COLS).in('meeting_id', meetings.map((m) => m.id))
      if (aq.error) throw aq.error
      const byMeeting = new Map<string, Row[]>()
      for (const a of (aq.data ?? []) as Row[]) byMeeting.set(a.meeting_id, [...(byMeeting.get(a.meeting_id) ?? []), a])
      // step118: CRM users who turned the reminder e-mail off (outside guests have no user id and are always mailed).
      const off = await loadOptOuts(admin, ((aq.data ?? []) as Row[]).map((a) => a.user_id), 'emailMeetingReminders')
      return meetings.map((m) => ({ meeting: toReminderMeeting(m), attendees: (byMeeting.get(m.id) ?? []).map((a) => ({ ...toReminderAttendee(a), emailOff: !!a.user_id && off.has(a.user_id) })) }))
    },
    async claim(attendeeId, startsAt) {
      const { data, error } = await admin.rpc('meeting_reminder_claim', { p_attendee_id: attendeeId, p_starts_at: startsAt, p_retry: false })
      if (error) throw error
      return data === true
    },
    deliver: (meetingId, attendeeId) => deliverReminder(admin, meetingId, attendeeId),
    async markSent(id, at) {
      await admin.from('meeting_attendees').update({ reminder_status: 'sent', reminder_at: at, reminder_error: null }).eq('id', id)
    },
    async markFailed(id, message, at) {
      await admin.from('meeting_attendees').update({ reminder_status: 'failed', reminder_at: at, reminder_error: message.slice(0, 300) }).eq('id', id)
    },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  }
}
