// sendProblems — step118. The "Last problems" list of Settings → Email sending: the newest failed sends of the last 7 days
// (meeting invitations and reminders, recorded on meeting_attendees by the meeting functions). Pure, so it is unit-tested in Node.
export const PROBLEM_DAYS = 7

type Row = Record<string, any>
export type Problem = { kind: 'invitation' | 'reminder'; person: string; meetingId: string; message: string; at: string | null }

/** ISO time `days` before `now`: the oldest a listed problem may be. */
export const problemsSince = (now: Date, days = PROBLEM_DAYS): string => new Date(now.getTime() - days * 86400000).toISOString()

/** Merge invitation and reminder failures, drop anything older than 7 days (a row with no time is kept: it is still a failure), newest first, at most `limit`. */
export function mergeProblems(inv: Row[], rem: Row[], now: Date, limit = 5): Problem[] {
  const since = problemsSince(now)
  const rows: Problem[] = [
    ...inv.map((r) => ({ kind: 'invitation' as const, person: r.name ?? '', meetingId: r.meeting_id, message: r.last_send_error, at: r.last_send_error_at ?? null })),
    ...rem.map((r) => ({ kind: 'reminder' as const, person: r.name ?? '', meetingId: r.meeting_id, message: r.reminder_error ?? 'The reminder was not sent.', at: r.reminder_at ?? null })),
  ]
  return rows.filter((r) => !r.at || r.at >= since).sort((x, y) => (y.at ?? '').localeCompare(x.at ?? '')).slice(0, limit)
}
