// ─── _shared/inviteEmail.ts ───────────────────────────────────────────────────
// step118 (Members → Add member → "Email the invitation"). The words and layout of the invitation e-mail, in the same house style
// as the meeting e-mails (white card on light grey, teal button), the company logo on top when there is one. Pure: unit-tested in Node.
// The link is single-use and valid for INVITE_DAYS; the e-mail never contains a password.

export const INVITE_DAYS = 7
export const EMAIL_COOLDOWN_MS = 60_000      // "Resend email" works once a minute per invitation

export interface InviteEmailInput {
  name?: string | null
  role: string
  company?: string | null
  inviterName?: string | null
  url: string
  days?: number
  logoUrl?: string | null
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const isHttp = (u?: string | null) => !!u && /^https?:\/\//i.test(u.trim())

export function buildInviteEmail(i: InviteEmailInput): { subject: string; text: string; html: string } {
  const days = i.days ?? INVITE_DAYS
  const named = (i.company ?? '').trim()
  const where = named ? `${named} on Accord CRM` : 'Accord CRM'
  const hello = i.name && i.name.trim() ? `Hello ${i.name.trim()},` : 'Hello,'
  const by = i.inviterName && i.inviterName.trim() ? `${i.inviterName.trim()} has invited you` : 'You have been invited'
  const lead = `${by} to join ${where} as ${i.role}.`
  const subject = `You are invited to ${where}`
  const how = `Choose your own password with the button below. The link works once and expires in ${days} days.`
  const text = [hello, '', lead, '', how, '', `Accept the invitation: ${i.url}`, '', 'If you were not expecting this, you can ignore this email.', '', 'Sent by Accord CRM.'].join('\n')
  const logo = isHttp(i.logoUrl) ? `<p style="margin:0 0 20px"><img src="${esc(i.logoUrl!.trim())}" alt="" height="40" style="display:block;height:40px;width:auto;max-width:200px;border:0"></p>\n` : ''
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#F4F6F8;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #E2E7EC;border-radius:12px"><tr><td style="padding:28px 32px">
${logo}<p style="margin:0 0 16px;font-size:15px;color:#1B232B">${esc(hello)}</p>
<p style="margin:0 0 20px;font-size:15px;color:#1B232B">${esc(lead)}</p>
<p style="margin:0 0 20px;font-size:15px;color:#1B232B">${esc(how)}</p>
<p style="margin:0 0 24px"><a href="${esc(i.url)}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:#0E7C6B;color:#ffffff;font-weight:600;font-size:15px;text-decoration:none">Accept the invitation</a></p>
<p style="margin:0 0 6px;font-size:13px;color:#5F6B76">If the button does not work, paste this address into your browser:</p>
<p style="margin:0 0 20px;font-size:13px;color:#0E7C6B;word-break:break-all">${esc(i.url)}</p>
<p style="margin:0;font-size:12px;color:#5F6B76">If you were not expecting this, you can ignore this email. Sent by Accord CRM.</p>
</td></tr></table></td></tr></table></body></html>`
  return { subject, text, html }
}

/** "Resend email" at most once a minute per invitation. ok, or the milliseconds to wait. */
export function emailCooldown(lastEmailedAt: string | null | undefined, now: number): { ok: true } | { ok: false; retryAfterMs: number } {
  if (!lastEmailedAt) return { ok: true }
  const since = now - new Date(lastEmailedAt).getTime()
  if (since >= 0 && since < EMAIL_COOLDOWN_MS) return { ok: false, retryAfterMs: EMAIL_COOLDOWN_MS - since }
  return { ok: true }
}
