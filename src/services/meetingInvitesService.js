// ─── Meeting invitations service (step116, Batch 2) ───────────────────────────
// Calls the Edge Function send-meeting-invites. The browser never sends email and never holds the mail password:
// the function does the sending (SMTP, MAIL_* secrets) and writes each person's result to meeting_attendees.
// Functions are NOT deployed by `git push`: callFunction reports a missing one in plain words.
import { callFunction } from './accountAdminService.js'

const FN = 'send-meeting-invites'

/** Invite whoever still needs it, update anyone already invited if the meeting changed, cancel if it is cancelled,
 *  and (removeAttendeeIds) tell removed people and delete them. Never throws for a failed EMAIL: read `results`. */
export const syncInvites = (meetingId, removeAttendeeIds = []) =>
  callFunction(FN, { meetingId, action: 'sync', removeAttendeeIds })

/** One person again. The function allows it once a minute per person. */
export const resendInvite = (meetingId, attendeeId) => callFunction(FN, { meetingId, action: 'resend', attendeeId })

/** The header Resend: the current invitation to everyone who has not answered. A person sent something under a minute ago is skipped (listed in `skipped`). */
export const resendPending = (meetingId) => callFunction(FN, { meetingId, action: 'resend_pending' })

/** Retry of a FAILED 30-minute reminder for one person (the clock never retries on its own). */
export const retryReminder = (meetingId, attendeeId) => callFunction(FN, { meetingId, action: 'remind', attendeeId })

/** Cancel the meeting (status Cancelled) and send METHOD:CANCEL to everyone who was invited. */
export const cancelInvites = (meetingId, { notify = true } = {}) => callFunction(FN, { meetingId, action: 'cancel', notify })
