// ─── _shared/inviteMailer.ts ──────────────────────────────────────────────────
// step118. Sends the invitation e-mail for create-invite and records the result on the invitation row (emailed_at, last_emailed_at,
// email_status, emailed_by: columns added by 059; if 059 has not been run the e-mail still goes and the record is simply skipped).
// A failure NEVER undoes the invitation: the link exists, the caller is told "email not sent" and can copy the link or try again.
// `sendFn` is injected so the logic is unit-tested in Node without a mail server.
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { MailError } from './mailer.ts'
import { send } from './mailSend.ts'
import { buildInviteEmail } from './inviteEmail.ts'

type SendFn = (m: { to: string; subject: string; text: string; html: string }) => Promise<unknown>
export interface InviteMailArgs {
  inviteId: string
  to: string
  name: string
  role: string
  token: string
  origin: string
  company: string
  inviterName: string
  logoUrl: string | null
  actorId: string
}
export type InviteMailResult = { sent: true } | { sent: false; kind: string; message: string }

export const inviteUrl = (origin: string, token: string) => `${origin.replace(/\/$/, '')}/accept-invite?token=${encodeURIComponent(token)}`

export async function deliverInviteEmail(admin: SupabaseClient, a: InviteMailArgs, sendFn: SendFn = send as SendFn, now = () => new Date()): Promise<InviteMailResult> {
  const record = async (patch: Record<string, unknown>) => {
    const { error } = await admin.from('org_invitations').update(patch).eq('id', a.inviteId)
    if (error) console.error('[invite-mail] could not record the e-mail result (is 059 run?)')
  }
  if (!a.origin) {
    await record({ email_status: 'failed' })
    return { sent: false, kind: 'not_configured', message: 'The APP_URL secret is not set, so the link in the email cannot be built.' }
  }
  try {
    const mail = buildInviteEmail({ name: a.name, role: a.role, company: a.company, inviterName: a.inviterName, url: inviteUrl(a.origin, a.token), logoUrl: a.logoUrl })
    await sendFn({ to: a.to, subject: mail.subject, text: mail.text, html: mail.html })
    const at = now().toISOString()
    // emailed_at (the date the list shows) and last_emailed_at (the one-a-minute rule) are both the newest successful e-mail.
    await record({ email_status: 'sent', last_emailed_at: at, emailed_by: a.actorId, emailed_at: at })
    return { sent: true }
  } catch (e) {
    const me = e instanceof MailError ? e : new MailError('unknown', 'The email could not be built or sent.', String((e as Error)?.message ?? ''))
    console.error(`[invite-mail] failed (${me.kind}):`, me.detail || me.message)       // never the link or a token
    await record({ email_status: 'failed' })
    return { sent: false, kind: me.kind, message: me.message }
  }
}
