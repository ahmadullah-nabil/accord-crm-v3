// email-sending — step116 Batch 4, step118. Backs the read-only "Email sending" page in Settings (Admins only).
//   POST { action: 'status' }  provider, sender address and name, whether it is configured (which secret names are missing), and
//                              the newest send problems of the LAST 7 DAYS of this company (invitations and reminders). Never a password or user name.
//   POST { action: 'test' }    sends ONE test email to the CALLER'S OWN address (fixed, so it cannot mail anyone else).
// Admin only. Replaces the temporary mail-test function. Error rows come from meeting_attendees (this company only).
import { serveAccount, readBody, requireOrgRole, AccountError } from '../_shared/accounts.ts'
import { json } from '../_shared/http.ts'
import { resolveMailConfig, mailStatus, MailError } from '../_shared/mailer.ts'
import { send } from '../_shared/mailSend.ts'
import { mergeProblems, problemsSince } from '../_shared/sendProblems.ts'

type Row = Record<string, any>

serveAccount('email-sending', async (req, cors) => {
  const c = await requireOrgRole(req, ['Admin'])
  const b = await readBody(req)
  const action = String(b.action ?? '')
  if (!['status', 'test'].includes(action)) throw new AccountError(400, 'Unknown action.', 'bad_request')
  const env = Deno.env.toObject()

  if (action === 'status') {
    const st = mailStatus(env)             // provider name, from address, what is missing. Never the password or the login.
    const since = problemsSince(new Date())
    const inv = await c.admin.from('meeting_attendees')
      .select('name, meeting_id, last_send_error, last_send_error_at')
      .eq('org_id', c.orgId).not('last_send_error', 'is', null).gte('last_send_error_at', since).order('last_send_error_at', { ascending: false, nullsFirst: false }).limit(5)
    const rem = await c.admin.from('meeting_attendees')
      .select('name, meeting_id, reminder_error, reminder_at')
      .eq('org_id', c.orgId).eq('reminder_status', 'failed').gte('reminder_at', since).order('reminder_at', { ascending: false, nullsFirst: false }).limit(5)
    const rows = mergeProblems((inv.data ?? []) as Row[], (rem.data ?? []) as Row[], new Date())
    const ids = [...new Set(rows.map((r) => r.meetingId))]
    const titles = new Map<string, string>()
    if (ids.length) {
      const mq = await c.admin.from('meetings').select('id, title').eq('org_id', c.orgId).in('id', ids)
      for (const m of (mq.data ?? []) as Row[]) titles.set(m.id, m.title ?? '')
    }
    return json({
      ok: true, configured: st.configured, provider: st.provider, fromAddress: st.fromAddress, fromName: String(env.MAIL_FROM_NAME ?? '').trim() || 'Accord CRM', missing: st.missing,
      errors: rows.map((r) => ({ kind: r.kind, person: r.person, meeting: titles.get(r.meetingId) ?? '', message: r.message, at: r.at })),
    }, 200, cors)
  }

  // action === 'test'
  if (!c.email) throw new AccountError(409, 'Your account has no email address.', 'conflict')
  try {
    const cfg = resolveMailConfig(env)
    await send({
      to: c.email,
      subject: 'Accord CRM test email',
      text: 'This is a test message from Accord CRM. If you can read it, email sending works.',
      html: '<p style="font-family:Inter,Arial,sans-serif">This is a test message from <b>Accord CRM</b>. If you can read it, email sending works.</p>',
    }, { env })
    return json({ ok: true, provider: cfg.provider, to: c.email }, 200, cors)
  } catch (e) {
    const me = e instanceof MailError ? e : new MailError('unknown', 'The test email could not be sent.')
    console.error('[email-sending] test failed:', me.kind, me.detail || me.message)
    return json({ ok: false, kind: me.kind, message: me.message }, 200, cors)
  }
})
