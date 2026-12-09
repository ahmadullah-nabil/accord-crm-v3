// mail-test — step116 Batch 2. TEMPORARY. An Admin sends ONE plain test email to THEIR OWN address, to prove the MAIL_*
// secrets work. The recipient is fixed (the caller's own address), so it cannot be used to mail anyone else.
// Replaced by the "Send test email to me" button in Settings > Integrations in Batch 4; delete this function then.
import { serveAccount, requireOrgRole, AccountError } from '../_shared/accounts.ts'
import { json } from '../_shared/http.ts'
import { resolveMailConfig, mailStatus, MailError } from '../_shared/mailer.ts'
import { send } from '../_shared/mailSend.ts'

serveAccount('mail-test', async (req, cors) => {
  const c = await requireOrgRole(req, ['Admin'])
  const env = Deno.env.toObject()
  const status = mailStatus(env)                       // provider name, from address, what is missing. Never the password.
  if (!c.email) throw new AccountError(409, 'Your account has no email address.', 'conflict')
  try {
    const cfg = resolveMailConfig(env)
    const r = await send({
      to: c.email,
      subject: 'Accord CRM test email',
      text: 'This is a test message from Accord CRM. If you can read it, email sending works.',
      html: '<p style="font-family:Inter,Arial,sans-serif">This is a test message from <b>Accord CRM</b>. If you can read it, email sending works.</p>',
    }, { env })
    return json({ ok: true, provider: cfg.provider, host: cfg.host, port: cfg.port, from: cfg.fromAddress, to: c.email, messageId: r.messageId }, 200, cors)
  } catch (e) {
    const me = e instanceof MailError ? e : new MailError('unknown', 'The test email could not be sent.')
    console.error('[mail-test]', me.kind, me.detail || me.message)
    return json({ ok: false, kind: me.kind, message: me.message, detail: me.detail, status }, 200, cors)
  }
})
