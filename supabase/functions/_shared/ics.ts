// ─── _shared/ics.ts ───────────────────────────────────────────────────────────
// step116 Batch 2. Builds the calendar file (RFC 5545) attached to a meeting email. Pure: no Deno APIs, so the same
// file is unit-tested in Node.
//
//   METHOD:REQUEST  an invitation, or an update of one. Same UID every time, SEQUENCE goes up with every change.
//   METHOD:CANCEL   a cancellation. SAME UID, a HIGHER SEQUENCE, STATUS:CANCELLED.
//
// Times are written in UTC (…Z), so every calendar shows the right local time. ORGANIZER is the mailbox the mail is
// sent from (MAIL_FROM_ADDRESS): that is where a calendar's own Yes/No button replies go, and those replies are NOT
// recorded in the CRM (the email body says so and offers the three CRM buttons).

export type IcsMethod = 'REQUEST' | 'CANCEL'

export interface IcsPerson { email: string; name?: string | null }

export interface IcsInput {
  method: IcsMethod
  uid: string
  sequence: number
  start: string | Date
  end: string | Date
  summary: string
  description?: string | null
  location?: string | null
  url?: string | null
  organizer: IcsPerson
  attendees: IcsPerson[]
  now?: Date
}

const pad = (n: number) => String(n).padStart(2, '0')

/** 20261224T030000Z */
export function icsUtc(d: string | Date): string {
  const t = d instanceof Date ? d : new Date(d)
  if (Number.isNaN(t.getTime())) throw new Error('Invalid date for the calendar file.')
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}${pad(t.getUTCSeconds())}Z`
}

/** TEXT values: backslash, semicolon, comma and line breaks are escaped. */
export function escapeText(s: string): string {
  return String(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
}

/** A parameter value (CN=) goes in double quotes; a double quote inside it is dropped. */
const param = (s: string) => `"${String(s ?? '').replace(/["\r\n]/g, '').trim()}"`

const enc = new TextEncoder()

/** Fold a content line at 75 octets (never inside a multi-byte character): CRLF + one space for each continuation. */
export function foldLine(line: string): string {
  if (enc.encode(line).length <= 75) return line
  const out: string[] = []
  let cur = ''
  let curBytes = 0
  let limit = 75
  for (const ch of line) {
    const b = enc.encode(ch).length
    if (curBytes + b > limit) {
      out.push(cur)
      cur = ''
      curBytes = 0
      limit = 74            // continuation lines start with a space, which counts
    }
    cur += ch
    curBytes += b
  }
  if (cur) out.push(cur)
  return out.join('\r\n ')
}

export function buildIcs(i: IcsInput): string {
  if (!i.uid || !String(i.uid).trim()) throw new Error('A calendar file needs a UID.')
  if (!Number.isInteger(i.sequence) || i.sequence < 0) throw new Error('SEQUENCE must be a whole number, 0 or more.')
  const start = new Date(i.start), end = new Date(i.end)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new Error('Invalid start or end for the calendar file.')
  if (end.getTime() <= start.getTime()) throw new Error('The meeting must end after it starts.')
  if (!i.organizer?.email) throw new Error('A calendar file needs an organizer.')

  const cancel = i.method === 'CANCEL'
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Accord CRM//Meetings//EN',
    'CALSCALE:GREGORIAN',
    `METHOD:${i.method}`,
    'BEGIN:VEVENT',
    `UID:${i.uid}`,
    `DTSTAMP:${icsUtc(i.now ?? new Date())}`,
    `SEQUENCE:${i.sequence}`,
    `DTSTART:${icsUtc(start)}`,
    `DTEND:${icsUtc(end)}`,
    `SUMMARY:${escapeText(i.summary)}`,
  ]
  if (i.description && i.description.trim()) lines.push(`DESCRIPTION:${escapeText(i.description)}`)
  if (i.location && i.location.trim()) lines.push(`LOCATION:${escapeText(i.location)}`)
  if (i.url && /^https?:\/\//i.test(i.url.trim())) lines.push(`URL:${i.url.trim()}`)
  lines.push(`STATUS:${cancel ? 'CANCELLED' : 'CONFIRMED'}`, 'TRANSP:OPAQUE')
  lines.push(`ORGANIZER;CN=${param(i.organizer.name || i.organizer.email)}:mailto:${i.organizer.email}`)
  for (const a of i.attendees) {
    if (!a?.email) continue
    lines.push(
      cancel
        ? `ATTENDEE;CN=${param(a.name || a.email)}:mailto:${a.email}`
        : `ATTENDEE;CN=${param(a.name || a.email)};ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${a.email}`,
    )
  }
  lines.push('END:VEVENT', 'END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}
