// ─── MeetingDetailView ────────────────────────────────────────────────────────
// step115b Batch 3. The body of /meetings/:id, ported from design-reference/meeting-detail.html:
// header card (date tile, title, chips, time, place, Join / Reschedule / Cancel), then two columns:
// Agenda, Outcome notes and Follow-up tasks on the left; Attendees and Related record on the right.
//
// Step 116 Batch 3 added the answer chips (Yes / Maybe / No / No reply), the count summary and the "Answers come from…" line.
// They show only for people who CAN answer (a stored attendee with an email who was sent an invitation); the organizer is not
// an attendee row, so no answer is drawn or counted for them (the design draws a Yes for the organizer; there is no data behind it).
// Step 116 Batch 4 added: the header Resend (the design's second button, beside Reschedule: the current invitation again to everyone who has
// not answered), the Reminders card (what was sent, to whom, when, and what is still scheduled; a failed one has Retry), and the outcome area
// (a text box while the meeting is open; "Mark as completed" saves it as the outcome notes, then it reads as text).
// The Reminders card's sentence says what is built: attendees get an email 30 minutes before (owner decision: no organizer bell reminder for now,
// so the design's "You get a notification" was reworded).
// KEPT THOUGH NOT DRAWN, because they are real and permission-gated today: Delete (a quiet link under the buttons)
// and the calendar sync card (the only control that adds the event to a calendar). Step 116: the card is hidden on a meeting
// whose attendees are managed by the meetings engine (it would send a second invitation to the same people).
import React, { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { Avatar } from '../ui/Avatar.jsx'
import { CalendarSyncCard } from './CalendarSyncCard.jsx'
import { attendeesToShow, isEngineManaged, answerCounts } from '../../lib/meetingAttendees.js'
import { daysFromToday } from '../../lib/meetingsData.js'
import { parseLocalDate } from '../../lib/dates.js'
import { reminderRows, shortStamp } from '../../lib/meetingReminders.js'

const CHIP = 'badge leading-[1.45]'
// The design's answer chips: Yes green, Maybe amber, No red, No reply grey. The words carry the meaning, never colour alone.
const ANSWER_CHIP = {
  yes: 'bg-chip-green-bg text-chip-green', maybe: 'bg-chip-amber-bg text-chip-amber',
  no: 'bg-chip-red-bg text-chip-red', pending: 'bg-chip-grey-bg text-chip-grey',
}
const ANSWER_WORD = { yes: 'Yes', maybe: 'Maybe', no: 'No', pending: 'No reply' }
const CARD = 'bg-white border border-gray-200 rounded-3xl p-[22px] flex flex-col'

// Words carry the status; the colours are the design's chips (a status is never colour alone).
export const MEETING_STATUS_CHIP = {
  Scheduled: 'bg-teal-50 text-teal-800',
  Completed: 'bg-chip-green-bg text-chip-green',
  Cancelled: 'bg-chip-red-bg text-chip-red',
  Rescheduled: 'bg-chip-amber-bg text-chip-amber',
}

const VIDEO = ['Google Meet', 'Zoom', 'Microsoft Teams']

/** '09:00' + 60 min -> '10:00'. Null when there is no start time. */
export function endTime(time, mins) {
  const m = /^(\d{1,2}):(\d{2})/.exec(time || '')
  if (!m) return null
  const total = (Number(m[1]) * 60 + Number(m[2]) + (Number(mins) || 0)) % 1440
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** "09:00 to 10:00, Asia/Dhaka" (end only when there is a duration). */
export function whenLine(meeting) {
  const start = (meeting.scheduledTime || '').slice(0, 5)
  if (!start) return null
  const end = meeting.durationMins ? endTime(start, meeting.durationMins) : null
  return `${start}${end ? ` to ${end}` : ''}${meeting.timezone ? `, ${meeting.timezone}` : ''}`
}

/** "in 15 days" / "today" / "tomorrow" / "3 days ago"; null once the meeting is completed or cancelled. */
export function whenNote(meeting) {
  if (meeting.status === 'Completed' || meeting.status === 'Cancelled') return null
  const d = daysFromToday(meeting.scheduledDate)
  if (d === null) return null
  if (d === 0) return 'today'
  if (d === 1) return 'tomorrow'
  if (d === -1) return '1 day ago'
  return d < 0 ? `${-d} days ago` : `in ${d} days`
}

export function joinLabel(location) {
  return VIDEO.includes(location) ? `Join ${location}` : 'Join meeting'
}

const relatedHref = (type, id) => (type === 'Lead' && id ? `/leads/${id}` : null)

/**
 * People for the plain list (step116): the rows of meeting_attendees, or - for a meeting made before that table - what was
 * stored in the older columns. A name-only person is shown with "No email on file" (nothing is sent to them).
 */
export function attendeeList(meeting, rows) {
  return attendeesToShow(meeting, rows).map((a) => ({
    id: a.id ?? null,
    name: a.name || a.email,
    sub: a.legacy ? 'No email on file' : a.name ? a.email : '',
    // step116 Batch 2: only a stored attendee with an email can be (re)sent an invitation.
    canSend: Boolean(a.id && !a.legacy && a.email),
    sent: Boolean(a.lastInvitedAt),
    error: a.lastSendError ?? '',
    rsvp: a.rsvp ?? 'pending',
    reminderFor: a.reminderFor ?? null, reminderAt: a.reminderAt ?? null, reminderStatus: a.reminderStatus ?? null, reminderError: a.reminderError ?? '',
    canAnswer: Boolean(a.id && !a.legacy && a.email && a.lastInvitedAt),
  }))
}

function DateTile({ date }) {
  const d = parseLocalDate(date)
  if (!d) return null
  return (
    <div className="w-[116px] h-[116px] rounded-[18px] bg-teal-50 text-teal-800 flex flex-col items-center justify-center flex-none">
      <div className="text-sm font-semibold">{d.toLocaleDateString('en-GB', { weekday: 'short' })}</div>
      <div className="text-[44px] font-bold leading-[1.05]">{d.getDate()}</div>
      <div className="text-[13px] font-semibold">{d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</div>
    </div>
  )
}

const REMINDER_CHIP = {
  sent: ['Sent', 'bg-chip-green-bg text-chip-green'], failed: ['Not sent', 'bg-chip-red-bg text-chip-red'], sending: ['Sending', 'bg-chip-grey-bg text-chip-grey'],
  scheduled: ['Scheduled', 'bg-chip-grey-bg text-chip-grey'], no_answer: ['Not sent, answered No', 'bg-chip-grey-bg text-chip-grey'],
}

export function MeetingDetailView({
  meeting, attendeeRows, onResend, resendingId, onResendPending, resendingAll, onRetryReminder, retryingId, organizerRole, perms = {}, tasks = [], onReschedule, onCancel, onComplete, onDelete, onCreateFollowUp, busy,
}) {
  const navigate = useNavigate()
  const open = meeting.status === 'Scheduled' || meeting.status === 'Rescheduled'
  const when = whenLine(meeting)
  const note = whenNote(meeting)
  const place = [meeting.location, (meeting.locationUrl || '').replace(/^https?:\/\//, '')].filter(Boolean).join(', ')
  const people = attendeeList(meeting, attendeeRows)
  const counts = answerCounts(people)
  const href = meeting.relatedType && meeting.relatedType !== 'None' ? relatedHref(meeting.relatedType, meeting.relatedId) : null
  const hasRelated = meeting.relatedType && meeting.relatedType !== 'None'
  // Outcome notes: typed while the meeting is open; written by "Mark as completed".
  const stored = meeting.outcomeNotes || meeting.notes || ''
  const [notes, setNotes] = useState(stored)
  useEffect(() => { setNotes(stored) }, [meeting.id, stored])
  const canWriteOutcome = Boolean(perms.canEdit && open)
  // The header Resend: only when some person who can be mailed has not answered (someone never invited counts: they have not answered).
  const hasUnanswered = people.some((p) => p.canSend && p.rsvp === 'pending')
  const reminders = reminderRows(meeting, people)

  return (
    <>
      <div className="bg-white border border-gray-200 rounded-[14px] p-7 flex gap-7 items-center">
        <DateTile date={meeting.scheduledDate} />
        <div className="flex-1 min-w-0 flex flex-col gap-2.5">
          <h1 className="m-0 text-[28px] leading-[1.2] font-bold break-words">{meeting.title}</h1>
          <div className="flex gap-2 items-center">
            <span className={`${CHIP} ${MEETING_STATUS_CHIP[meeting.status] ?? MEETING_STATUS_CHIP.Scheduled}`}>{meeting.status}</span>
            {meeting.type && <span className={`${CHIP} bg-chip-grey-bg text-chip-grey`}>{meeting.type}</span>}
            {meeting.durationMins && <span className={`${CHIP} bg-chip-grey-bg text-chip-grey`}>{meeting.durationMins} min</span>}
          </div>
          {(when || note) && (
            <div className="text-ds-15 font-semibold">
              {when}{note && <span className="font-normal text-gray-500">{when ? ' · ' : ''}{note}</span>}
            </div>
          )}
          {place && <div className="text-ds-13.5 text-gray-500 break-all">{place}</div>}
        </div>
        <div className="relative flex flex-col gap-2.5 w-[190px] flex-none">
          {meeting.locationUrl && (
            <a href={meeting.locationUrl} target="_blank" rel="noopener noreferrer" className="btn-primary">{joinLabel(meeting.location)}</a>
          )}
          {perms.canEdit && open && (
            <div className="flex gap-2">
              <button type="button" className="btn-secondary !min-h-10 !text-ds-13 flex-1" onClick={onReschedule}>Reschedule</button>
              {onResendPending && hasUnanswered && (
                <button type="button" className="btn-secondary !min-h-10 !text-ds-13 flex-1" disabled={resendingAll} onClick={onResendPending}
                        title="Send the invitation again to everyone who has not answered">{resendingAll ? 'Sending…' : 'Resend'}</button>
              )}
            </div>
          )}
          {perms.canEdit && open && (
            <button type="button" disabled={busy} onClick={onCancel}
                    className="btn-secondary !min-h-10 !text-ds-13 !text-chip-red !border-[#F3C7C2]">Cancel meeting</button>
          )}
          {perms.canDelete && (
            <button type="button" onClick={onDelete}
                    className="absolute right-0 top-full mt-1.5 whitespace-nowrap text-[13px] font-semibold text-chip-red hover:underline">Delete meeting</button>
          )}
        </div>
      </div>

      <div className="flex gap-5 items-start">
        <div className="flex-1 min-w-0 flex flex-col gap-4">
          <div className={`${CARD} gap-2.5`}>
            <div className="text-ds-15 font-bold">Agenda</div>
            {meeting.description
              ? <div className="text-[14.5px] whitespace-pre-wrap">{meeting.description}</div>
              : <div className="text-sm text-gray-500">No agenda yet.</div>}
          </div>

          <div className={`${CARD} gap-3`}>
            <div className="flex justify-between items-center">
              <div className="text-ds-15 font-bold">Outcome notes</div>
              {canWriteOutcome && (
                <button type="button" disabled={busy} onClick={() => onComplete(notes)} className="btn-secondary !min-h-10 !px-3.5 !text-ds-13">Mark as completed</button>
              )}
            </div>
            {canWriteOutcome ? (
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Outcome notes"
                        placeholder="After the meeting, write what was discussed and decided. Completing the meeting adds a line to the lead History."
                        className="block w-full border border-dashed border-gray-300 rounded-[10px] p-5 text-sm min-h-[80px] bg-white resize-y placeholder:text-gray-500 focus:outline-none focus:border-teal-600" />
            ) : (
              <div className="border border-dashed border-gray-300 rounded-[10px] p-5 text-sm box-content min-h-[80px] whitespace-pre-wrap"
                   style={stored ? undefined : { color: '#5B6672' }}>
                {stored || (meeting.status === 'Completed' ? 'No outcome notes were written.' : 'After the meeting, write what was discussed and decided. Completing the meeting adds a line to the lead History.')}
              </div>
            )}
          </div>

          <div className={`${CARD} gap-3`}>
            <div className="text-ds-15 font-bold">Follow-up tasks</div>
            {tasks.length === 0
              ? <div className="text-gray-500 text-sm">No follow-up tasks yet.</div>
              : (
                <div className="flex flex-col gap-2">
                  {tasks.map((t) => (
                    <Link key={t.id} to={`/tasks/${t.id}`} className="block">
                      <span className={`font-semibold ${t.status === 'Completed' ? 'text-gray-500 line-through' : 'text-gray-900'}`}>{t.title}</span>
                      <span className="text-ds-13 text-gray-500"> · {t.dueDate || 'No due date'} · {t.status}</span>
                    </Link>
                  ))}
                </div>
              )}
            {perms.canFollowUp && (
              <div><button type="button" className="btn-secondary !px-4" onClick={onCreateFollowUp}>Create follow-up task</button></div>
            )}
          </div>
        </div>

        <div className="w-[390px] flex-none flex flex-col gap-4">
          <div className={`${CARD} gap-4`}>
            <div className="text-ds-15 font-bold">Attendees</div>
            {counts.total > 0 && (
              <div className="flex gap-2 flex-wrap" aria-label="Answers so far">
                {['yes', 'maybe', 'no', 'pending'].map((k) => (
                  <span key={k} className={`px-2.5 py-1 rounded-full text-ds-12.5 font-semibold ${ANSWER_CHIP[k]}`}>{ANSWER_WORD[k]} {counts[k]}</span>
                ))}
              </div>
            )}
            <div className="flex flex-col gap-3.5">
              {meeting.organizer && (
                <div className="flex items-center gap-3">
                  <Avatar name={meeting.organizer} size="md" />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold">{meeting.organizer}</div>
                    <div className="text-ds-12.5 text-gray-500">Organizer{organizerRole ? ', CRM user' : ''}</div>
                  </div>
                </div>
              )}
              {people.map((p, i) => (
                <div key={`${p.name}-${i}`} className="flex items-center gap-3">
                  <Avatar name={p.name} size="md" className="[&>div]:!bg-chip-grey-bg [&>div]:!text-chip-grey" />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold">{p.name}</div>
                    {p.sub && <div className="text-ds-12.5 text-gray-500 truncate">{p.sub}</div>}
                  </div>
                  {/* Resend is drawn. "Not sent - Retry" is the failure state the engine adds: a person never invited, or whose last email failed. */}
                  {p.canSend && open && perms.canEdit && onResend && (
                    <>
                      {(!p.sent || p.error) && (
                        <span title={p.error || 'No invitation has been sent to this person yet.'}
                              className="px-2.5 py-[3px] rounded-full text-ds-12 font-semibold bg-chip-red-bg text-chip-red">Not sent</span>
                      )}
                      {/* The design draws Resend only for a person who has not answered; someone who said Yes / Maybe / No has no Resend. */}
                      {(!p.sent || p.error || p.rsvp === 'pending') && (
                        <button type="button" disabled={resendingId === p.id} onClick={() => onResend(p.id)}
                                className="text-ds-12.5 font-semibold text-teal-700 hover:underline mr-1.5 disabled:opacity-50">
                          {!p.sent || p.error ? 'Retry' : 'Resend'}
                        </button>
                      )}
                    </>
                  )}
                  {p.canAnswer && (
                    <span className={`px-2.5 py-[3px] rounded-full text-ds-12 font-semibold ${ANSWER_CHIP[p.rsvp] ?? ANSWER_CHIP.pending}`}>{ANSWER_WORD[p.rsvp] ?? ANSWER_WORD.pending}</span>
                  )}
                </div>
              ))}
              {!meeting.organizer && people.length === 0 && <div className="text-sm text-gray-500">No attendees.</div>}
            </div>
            {counts.total > 0 && <div className="text-ds-12.5 text-gray-500">Answers come from the Yes, No and Maybe buttons in each invitation email.</div>}
          </div>

          {hasRelated && (
            <div className={`${CARD} gap-2.5`}>
              <div className="text-[13px] font-bold">Related {meeting.relatedType.toLowerCase()}</div>
              <div className="font-semibold">{meeting.relatedLabel || <span className="text-gray-500 break-all">{meeting.relatedId}</span>}</div>
              {href && (
                <div><button type="button" className="btn-secondary !min-h-10 !px-3.5 !text-ds-13" onClick={() => navigate(href)}>Open {meeting.relatedType.toLowerCase()}</button></div>
              )}
            </div>
          )}

          {/* Batch 4: the Reminders card (design-reference/meeting-detail.html). Its sentence is the design's; below it, what was sent / is scheduled. */}
          <div className={`${CARD} gap-2`}>
            <div className="text-[13px] font-bold">Reminders</div>
            {reminders.open
              ? <div className="text-[13.5px] text-gray-500">Attendees get an email 30 minutes before, unless they answered No. If you change the date or time, attendees get an updated invitation and their answers reset.</div>
              : <div className="text-[13.5px] text-gray-500">No reminders are sent for a {meeting.status === 'Completed' ? 'completed' : 'cancelled'} meeting.</div>}
            {reminders.rows.length > 0 && (
              <div className="flex flex-col gap-2 pt-1" aria-label="Reminder emails">
                {reminders.rows.map((r) => {
                  const [word, cls] = REMINDER_CHIP[r.state]
                  return (
                    <div key={r.id} className="flex items-center gap-2.5 text-ds-13" title={r.error || undefined}>
                      <div className="flex-1 min-w-0 truncate font-semibold">{r.name}</div>
                      {r.state === 'failed' && perms.canEdit && reminders.open && onRetryReminder && (
                        <button type="button" disabled={retryingId === r.id} onClick={() => onRetryReminder(r.id)}
                                className="text-ds-12.5 font-semibold text-teal-700 hover:underline disabled:opacity-50">Retry</button>
                      )}
                      <span className={`px-2.5 py-[3px] rounded-full text-ds-12 font-semibold whitespace-nowrap ${cls}`}>{word}</span>
                      {r.at && <span className="text-ds-12.5 text-gray-500 whitespace-nowrap">{shortStamp(r.at)}</span>}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* step116: invitations for a meeting with attendees are handled by the meetings engine, so the old calendar-sync card is hidden for it. */}
          {attendeeRows !== undefined && !isEngineManaged(attendeeRows) && <CalendarSyncCard meeting={meeting} />}
        </div>
      </div>
    </>
  )
}
