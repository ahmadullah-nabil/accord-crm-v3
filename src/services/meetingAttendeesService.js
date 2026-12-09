// ─── Meeting attendees service (step116, Batch 1) ─────────────────────────────
// Reads and writes public.meeting_attendees. Called only by the meeting hooks.
//
// The browser may read everything except the token columns (so every select names its columns; `select('*')` is
// refused by the database) and add a row with a fixed column list. It can NOT delete (054): removing a person goes
// through the send-meeting-invites function, which sends them a cancellation first. It cannot change an answer, a
// token or a send result either: those are written by Edge Functions.

import { supabase }        from '../lib/supabaseClient.js'
import { throwClassified } from '../lib/supabaseErrors.js'
import { diffAttendees, fromRow, toInsertRow } from '../lib/meetingAttendees.js'

export const ATTENDEE_COLUMNS =
  'id, meeting_id, kind, user_id, email, name, legacy, rsvp, rsvp_at, token_expires_at, last_invited_at, last_invite_sequence, last_send_error, last_send_error_at, reminder_for, reminder_at, reminder_status, reminder_error, created_at'

/** Attendee rows of one meeting (raw database rows, oldest first). */
export async function getMeetingAttendeeRows(meetingId) {
  if (!meetingId) return []
  const { data, error } = await supabase
    .from('meeting_attendees')
    .select(ATTENDEE_COLUMNS)
    .eq('meeting_id', meetingId)
    .order('created_at', { ascending: true })
  if (error) throwClassified(error)
  return data ?? []
}

/**
 * Add the people who are new in `desired` (items from the picker) and report who has to be removed.
 * People who stay are left alone: they keep their row, answer and invitation record.
 * Removal is NOT done here (the browser has no delete right): the caller hands `removeIds` to syncInvites().
 * @returns {Promise<{added:number, removeIds:string[]}>}
 */
export async function syncMeetingAttendees(meetingId, desired) {
  const existing = (await getMeetingAttendeeRows(meetingId)).map(fromRow)
  const { add, remove } = diffAttendees(existing, desired)

  if (add.length) {
    const { error } = await supabase.from('meeting_attendees').insert(add.map((a) => toInsertRow(meetingId, a)))
    if (error) throwClassified(error)
  }
  return { added: add.length, removeIds: remove.map((r) => r.id) }
}
