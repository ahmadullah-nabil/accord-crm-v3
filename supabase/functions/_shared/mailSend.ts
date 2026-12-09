// ─── _shared/mailSend.ts ──────────────────────────────────────────────────────
// step116 Batch 2. `send` with the real SMTP transport wired in. Edge Functions import send from HERE (a static import,
// so the function bundle includes the SMTP code); tests import mailer.ts and pass their own transport.
import { send as sendWith, type MailMessage, type SendDeps, type SendResult } from './mailer.ts'
import { createSmtpTransport } from './smtpTransport.ts'

export const send = (message: MailMessage, deps: SendDeps = {}): Promise<SendResult> =>
  sendWith(message, { transportFactory: createSmtpTransport, ...deps })
