// emailPrefs — step118 (Settings → Notifications → Email). A team member can turn off two e-mails for themselves; the meeting
// functions obey it. The switches live in user_preferences.notifications (own row, JSON):
//   emailMeetingReminders   the "starts in 30 minutes" reminder          (send-meeting-reminders)
//   emailMeetingChanges     a moved or cancelled meeting                  (send-meeting-invites: 'update' and 'cancel')
// Missing means ON (the default). Only a CRM user (a meeting attendee with a user_id) can have a preference: an outside guest has
// no account, so they are ALWAYS e-mailed. Pure helpers here are unit-tested in Node; loadOptOuts is the one database call.
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'

export type EmailPref = 'emailMeetingReminders' | 'emailMeetingChanges'

/** false only when the person explicitly switched it off. */
export function emailAllowed(notifications: unknown, key: EmailPref): boolean {
  if (!notifications || typeof notifications !== 'object' || Array.isArray(notifications)) return true
  return (notifications as Record<string, unknown>)[key] !== false
}

/** Which of these CRM users switched `key` off? An outside guest (no user id) is never in the set. Errors mean "nobody opted out" (e-mail goes). */
export async function loadOptOuts(admin: SupabaseClient, userIds: Array<string | null | undefined>, key: EmailPref): Promise<Set<string>> {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))]
  const out = new Set<string>()
  if (!ids.length) return out
  const { data, error } = await admin.from('user_preferences').select('user_id, notifications').in('user_id', ids)
  if (error) { console.error('[emailPrefs] could not read preferences; sending as normal'); return out }
  for (const r of (data ?? []) as Array<{ user_id: string; notifications: unknown }>) if (!emailAllowed(r.notifications, key)) out.add(r.user_id)
  return out
}

/** The "Meeting changes" switch covers a moved or changed meeting ('update') and a cancellation ('cancel'), not the first invitation. */
export const skipsChangeEmail = (kind: string, userId: string | null | undefined, off: Set<string>): boolean =>
  (kind === 'update' || kind === 'cancel') && !!userId && off.has(userId)
