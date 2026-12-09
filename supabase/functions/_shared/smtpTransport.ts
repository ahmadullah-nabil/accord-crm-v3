// ─── _shared/smtpTransport.ts ─────────────────────────────────────────────────
// step116 Batch 2. The real SMTP connection (nodemailer through Deno's npm support). Loaded only by mailer.ts when no
// test transport is given. Nothing else imports this file.
//
// Port 465 = TLS from the first byte; 587 = STARTTLS (required, never downgraded to plain text).
// UNVERIFIED until the first real send: Supabase may block outbound ports 25 and 587 from Edge Functions (a vendor
// page says so; Supabase's own documentation was not found). Zoho and Gmail use 465.

import nodemailer from 'npm:nodemailer@6.9.16'
import type { MailConfig } from './mailer.ts'

export function createSmtpTransport(cfg: MailConfig) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    requireTLS: !cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  })
}
