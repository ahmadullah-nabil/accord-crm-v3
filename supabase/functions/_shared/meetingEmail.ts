// ─── _shared/meetingEmail.ts ──────────────────────────────────────────────────
// step116 Batch 2. The words and layout of the three meeting emails: invitation, updated invitation, cancellation.
// Pure (Intl only), so it is unit-tested in Node.
//
// The invitation and the update carry three buttons, Yes / Maybe / No, and ABOVE them the line
//   "Please reply with these buttons so your answer is recorded in the CRM."
// because the Accept / Decline buttons a calendar draws from the .ics reply to the sending mailbox by email and are
// NOT recorded in the CRM.
// The buttons open APP_URL + /meeting-rsvp?t=<raw token>&a=yes|maybe|no. Nothing is recorded by opening the link
// (Batch 3: the page asks for a confirming click, so a mail scanner cannot answer for the person).

export type EmailKind = 'invite' | 'update' | 'cancel' | 'reminder'
// Batch 4 adds 'reminder': "Starts in 30 minutes: <title>", the same details, a Join button when there is a link, and the same
// three answer buttons as the invitation (a fresh token each time, same rules). No calendar file: nothing in the calendar changed.

export const RSVP_LINE = 'Please reply with these buttons so your answer is recorded in the CRM.'

export interface EmailInput {
  kind: EmailKind
  title: string
  /** Already formatted, e.g. "Thu 24 Dec 2026, 09:00 to 10:00 (Asia/Dhaka)". See formatWhen(). */
  when: string
  where?: string | null
  link?: string | null
  agenda?: string | null
  recipientName?: string | null
  organizerName?: string | null
  /** Required for invite, update and reminder. */
  links?: { yes: string; maybe: string; no: string }
  /** Reminder only: the text of the Join button, e.g. "Join Google Meet". */
  joinLabel?: string
  /** step118: public https address of the company logo (Settings → Company), drawn at the top. Omit when there is none. */
  logoUrl?: string | null
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const isHttp = (u?: string | null) => !!u && /^https?:\/\//i.test(u.trim())

/** "Thu 24 Dec 2026, 09:00 to 10:00 (Asia/Dhaka)" in the meeting's own time zone. */
export function formatWhen(startIso: string, endIso: string, timeZone = 'Asia/Dhaka'): string {
  const s = new Date(startIso), e = new Date(endIso)
  let tz = timeZone
  try { new Intl.DateTimeFormat('en-GB', { timeZone: tz }) } catch { tz = 'Asia/Dhaka' }
  const day = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(s)
  const hm = (d: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)
  return `${day.replace(/,/g, '')}, ${hm(s)} to ${hm(e)} (${tz})`
}

/** The three answer links. `appUrl` has no trailing slash. */
export function rsvpLinks(appUrl: string, token: string): { yes: string; maybe: string; no: string } {
  const base = `${appUrl.replace(/\/$/, '')}/meeting-rsvp?t=${encodeURIComponent(token)}`
  return { yes: `${base}&a=yes`, maybe: `${base}&a=maybe`, no: `${base}&a=no` }
}

export function subjectFor(kind: EmailKind, title: string, when: string): string {
  if (kind === 'reminder') return `Starts in 30 minutes: ${title}`
  const prefix = kind === 'invite' ? 'Invitation' : kind === 'update' ? 'Updated invitation' : 'Cancelled'
  return `${prefix}: ${title} (${when})`
}

const BTN = (href: string, label: string, bg: string, fg: string) =>
  `<td style="padding:0 8px 0 0"><a href="${esc(href)}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:${bg};color:${fg};font-weight:600;font-size:15px;text-decoration:none">${label}</a></td>`

export function buildMeetingEmail(i: EmailInput): { subject: string; text: string; html: string } {
  const hello = i.recipientName && i.recipientName.trim() ? `Hello ${i.recipientName.trim()},` : 'Hello,'
  const leadText =
    i.kind === 'invite' ? (i.organizerName && i.organizerName.trim() ? `${i.organizerName.trim()} has invited you to a meeting.` : 'You have been invited to a meeting.')
    : i.kind === 'update' ? 'This meeting has changed. The details below replace the earlier invitation.'
    : i.kind === 'reminder' ? 'This meeting starts in 30 minutes.'
    : 'This meeting has been cancelled. It is removed from your calendar if your calendar supports it.'
  const cancelled = i.kind === 'cancel'
  const subject = subjectFor(i.kind, i.title, i.when)

  const rows: Array<[string, string, string]> = [['When', i.when, esc(i.when)]]
  const place = (i.where ?? '').trim()
  if (place) rows.push(['Where', place, esc(place)])
  const joinButton = i.kind === 'reminder' && isHttp(i.link)       // the reminder shows a Join button instead of the Link row
  if (joinButton) { /* drawn below */ }
  else if (isHttp(i.link)) rows.push(['Link', i.link!.trim(), `<a href="${esc(i.link!.trim())}" style="color:#0E7C6B">${esc(i.link!.trim())}</a>`])
  else if (i.link && i.link.trim()) rows.push(['Address', i.link.trim(), esc(i.link.trim())])
  if (i.agenda && i.agenda.trim()) rows.push(['Agenda', i.agenda.trim(), esc(i.agenda.trim()).replace(/\n/g, '<br>')])

  const text = [
    hello, '',
    leadText, '',
    i.title, '',
    ...rows.map(([k, t]) => `${k}: ${t}`),
    ...(joinButton ? [`${i.joinLabel || 'Join meeting'}: ${i.link!.trim()}`] : []),
    ...(!cancelled && i.links ? ['', RSVP_LINE, `Yes: ${i.links.yes}`, `Maybe: ${i.links.maybe}`, `No: ${i.links.no}`] : []),
    '', 'Sent by Accord CRM.',
  ].join('\n')

  const detailRows = rows
    .map(([k, , h]) => `<tr><td style="padding:6px 16px 6px 0;color:#5F6B76;font-size:14px;vertical-align:top;white-space:nowrap">${k}</td><td style="padding:6px 0;font-size:15px;color:#1B232B">${h}</td></tr>`)
    .join('')

  const join = joinButton
    ? `<p style="margin:20px 0 0"><a href="${esc(i.link!.trim())}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:#0E7C6B;color:#ffffff;font-weight:600;font-size:15px;text-decoration:none">${esc(i.joinLabel || 'Join meeting')}</a></p>`
    : ''

  const buttons = !cancelled && i.links
    ? `<p style="margin:24px 0 12px;font-size:14px;color:#1B232B">${esc(RSVP_LINE)}</p>
       <table role="presentation" cellpadding="0" cellspacing="0"><tr>
         ${BTN(i.links.yes, 'Yes', '#0E7C6B', '#ffffff')}
         ${BTN(i.links.maybe, 'Maybe', '#FFF3DC', '#8A5300')}
         ${BTN(i.links.no, 'No', '#FDECEA', '#B42318')}
       </tr></table>`
    : ''

  const logo = isHttp(i.logoUrl) ? `<p style="margin:0 0 20px"><img src="${esc(i.logoUrl!.trim())}" alt="" height="40" style="display:block;height:40px;width:auto;max-width:200px;border:0"></p>
` : ''

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#F4F6F8;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #E2E7EC;border-radius:12px"><tr><td style="padding:28px 32px">
${logo}<p style="margin:0 0 16px;font-size:15px;color:#1B232B">${esc(hello)}</p>
<p style="margin:0 0 20px;font-size:15px;color:#1B232B">${esc(leadText)}</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;color:#1B232B;${cancelled ? 'text-decoration:line-through;' : ''}">${esc(i.title)}</h1>
<table role="presentation" cellpadding="0" cellspacing="0">${detailRows}</table>
${join}
${buttons}
<p style="margin:28px 0 0;font-size:12px;color:#5F6B76">Sent by Accord CRM.</p>
</td></tr></table></td></tr></table></body></html>`

  return { subject, text, html }
}
