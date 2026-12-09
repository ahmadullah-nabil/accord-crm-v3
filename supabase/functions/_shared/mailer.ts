// ─── _shared/mailer.ts ────────────────────────────────────────────────────────
// step116 Batch 2. The ONE place the CRM sends email from an Edge Function: SMTP, provider chosen by a secret.
//
//   MAIL_PROVIDER      zoho | gmail | outlook | custom
//   MAIL_HOST          optional override (Zoho has regional hosts: smtp.zoho.eu, smtp.zoho.in, …)
//   MAIL_PORT          optional override
//   MAIL_USER          the mailbox login (the full address)
//   MAIL_PASS          its password (Gmail: an app password; Zoho: an app-specific password)
//   MAIL_FROM_ADDRESS  must be that mailbox or one of its aliases (Gmail, Outlook and Zoho rewrite or reject others)
//   MAIL_FROM_NAME     the display name
//
// Everything goes through send(message). To add a per-company sender or an OAuth path later (Gmail API, Microsoft
// Graph), only send() changes; callers do not. Not built here, on purpose.
//
// Pure apart from the transport: resolveMailConfig / mailStatus / classifyMailError are unit-tested in Node, and send()
// takes the transport as an argument so a test never opens a socket. The real SMTP transport lives in
// smtpTransport.ts (Deno only) and is wired in by mailSend.ts, which is what the Edge Functions import `send` from.

export type MailProvider = 'zoho' | 'gmail' | 'outlook' | 'custom'
export type MailErrorKind = 'not_configured' | 'auth' | 'relay_denied' | 'rate_limited' | 'network' | 'invalid_recipient' | 'unknown'

/** The error every caller sees. `message` is safe to show to a user: it never contains the password or a stack. */
export class MailError extends Error {
  constructor(public kind: MailErrorKind, message: string, public detail = '') {
    super(message)
    this.name = 'MailError'
  }
}

export interface MailConfig {
  provider: MailProvider
  host: string
  port: number
  secure: boolean            // true: TLS from the first byte (465). false: STARTTLS (587).
  user: string
  pass: string
  fromAddress: string
  fromName: string
}

export interface MailMessage {
  to: string
  subject: string
  text: string
  html: string
  /** A calendar file. Sent as an alternative part (so mail apps show Accept / Decline) and as invite.ics. */
  ics?: { method: 'REQUEST' | 'CANCEL'; content: string }
}

export interface MailTransport {
  sendMail(opts: Record<string, unknown>): Promise<unknown>
}

const PRESETS: Record<Exclude<MailProvider, 'custom'>, { host: string; port: number }> = {
  zoho:    { host: 'smtp.zoho.com',      port: 465 },
  gmail:   { host: 'smtp.gmail.com',     port: 465 },
  outlook: { host: 'smtp.office365.com', port: 587 },
}

type Env = Record<string, string | undefined>
const val = (env: Env, k: string) => (env[k] ?? '').trim()

const isProvider = (p: string): p is MailProvider => p === 'zoho' || p === 'gmail' || p === 'outlook' || p === 'custom'

/** Which secrets are missing for the chosen provider (names only, never values). */
function missingSecrets(env: Env): string[] {
  const missing: string[] = []
  const p = val(env, 'MAIL_PROVIDER').toLowerCase()
  if (!p) missing.push('MAIL_PROVIDER')
  else if (!isProvider(p)) missing.push('MAIL_PROVIDER (must be zoho, gmail, outlook or custom)')
  if (p === 'custom') {
    if (!val(env, 'MAIL_HOST')) missing.push('MAIL_HOST')
    if (!val(env, 'MAIL_PORT')) missing.push('MAIL_PORT')
  }
  for (const k of ['MAIL_USER', 'MAIL_PASS', 'MAIL_FROM_ADDRESS']) if (!val(env, k)) missing.push(k)
  const port = val(env, 'MAIL_PORT')
  if (port && !/^\d{2,5}$/.test(port)) missing.push('MAIL_PORT (must be a number)')
  return missing
}

/** Read the secrets. Throws MailError('not_configured') naming what is missing. */
export function resolveMailConfig(env: Env): MailConfig {
  const missing = missingSecrets(env)
  if (missing.length) throw new MailError('not_configured', `Email sending is not set up. Missing secret(s): ${missing.join(', ')}.`)
  const provider = val(env, 'MAIL_PROVIDER').toLowerCase() as MailProvider
  const preset = provider === 'custom' ? null : PRESETS[provider]
  const host = val(env, 'MAIL_HOST') || preset!.host
  const port = Number(val(env, 'MAIL_PORT')) || preset!.port
  return {
    provider,
    host,
    port,
    secure: port === 465,
    user: val(env, 'MAIL_USER'),
    pass: val(env, 'MAIL_PASS'),
    fromAddress: val(env, 'MAIL_FROM_ADDRESS'),
    fromName: val(env, 'MAIL_FROM_NAME') || 'Accord CRM',
  }
}

/** Safe to show in Settings: no password, no user. */
export function mailStatus(env: Env): { configured: boolean; provider: string | null; fromAddress: string | null; missing: string[] } {
  const missing = missingSecrets(env)
  const p = val(env, 'MAIL_PROVIDER').toLowerCase()
  return {
    configured: missing.length === 0,
    provider: isProvider(p) ? p : null,
    fromAddress: val(env, 'MAIL_FROM_ADDRESS') || null,
    missing,
  }
}

const MESSAGES: Record<MailErrorKind, string> = {
  not_configured:    'Email sending is not set up.',
  auth:              'The mailbox rejected the login. Check MAIL_USER and MAIL_PASS (Gmail and Zoho need an app password).',
  relay_denied:      'The mail server refused the sender address. MAIL_FROM_ADDRESS must be the mailbox itself or one of its aliases.',
  rate_limited:      'The mail server is limiting how fast or how much we send. Try again in a few minutes.',
  network:           'Could not reach the mail server. Try again.',
  invalid_recipient: 'The mail server says this address cannot receive mail.',
  unknown:           'The mail server could not send this message.',
}

/**
 * Turn whatever the SMTP library threw into one of our kinds. Looks at the library's `code` (EAUTH, ETIMEDOUT, …),
 * the SMTP reply code (535, 550, …) and the server's wording. The check order matters: a quota message is a
 * rate limit even though servers reply 550 to it.
 */
export function classifyMailError(err: unknown): MailError {
  if (err instanceof MailError) return err
  const e = (err ?? {}) as { code?: string; responseCode?: number; response?: string; message?: string }
  const code = String(e.code ?? '').toUpperCase()
  const rc = Number(e.responseCode) || 0
  const text = `${e.response ?? ''} ${e.message ?? ''}`.toLowerCase()
  const detail = String(e.response ?? e.message ?? '').slice(0, 300)
  const mk = (k: MailErrorKind) => new MailError(k, MESSAGES[k], detail)

  if (/quota|rate limit|too many|throttl|sending limit|exceeded|try again later|temporarily/.test(text) || [421, 450, 451, 452].includes(rc)) return mk('rate_limited')
  if (code === 'EAUTH' || [530, 534, 535, 538].includes(rc) || /authenticat|invalid login|username and password|auth.*fail|credentials/.test(text)) return mk('auth')
  if (/relay|not permitted to send|sender.*(rejected|not owned|denied)|send as|from address|not authorized to send|spoof/.test(text) || rc === 553) return mk('relay_denied')
  if (/user unknown|no such user|mailbox (unavailable|not found)|recipient.*(rejected|invalid)|invalid.*recipient|does not exist|address rejected/.test(text) || code === 'EENVELOPE' || [550, 551, 552].includes(rc)) return mk('invalid_recipient')
  if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EDNS', 'EAI_AGAIN', 'EHOSTUNREACH'].includes(code) || /timed? ?out|econn|enotfound|socket|network|getaddrinfo|connection (closed|refused|reset)/.test(text)) return mk('network')
  return mk('unknown')
}

export interface SendDeps {
  env?: Env
  /** Test hook: use this transport as it is. */
  transport?: MailTransport
  /** How to open the real connection from the resolved settings (mailSend.ts passes the SMTP one). */
  transportFactory?: (cfg: MailConfig) => MailTransport
}

export interface SendResult { messageId: string | null }

/** Send one message. Throws MailError (never a raw library error, never a password). */
export async function send(message: MailMessage, deps: SendDeps = {}): Promise<SendResult> {
  const env = deps.env ?? (typeof Deno !== 'undefined' ? (Deno.env.toObject() as Env) : {})
  const cfg = resolveMailConfig(env)
  const transport = deps.transport ?? deps.transportFactory?.(cfg)
  if (!transport) throw new MailError('not_configured', 'No mail transport is wired in.')
  const opts: Record<string, unknown> = {
    from: { name: cfg.fromName, address: cfg.fromAddress },
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  }
  if (message.ics) opts.icalEvent = { method: message.ics.method, filename: 'invite.ics', content: message.ics.content }
  try {
    const info = (await transport.sendMail(opts)) as { messageId?: string } | undefined
    return { messageId: info?.messageId ?? null }
  } catch (err) {
    throw classifyMailError(err)
  }
}

declare const Deno: { env: { toObject(): Record<string, string> } } | undefined
