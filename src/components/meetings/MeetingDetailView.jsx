// ─── MeetingDetailView ────────────────────────────────────────────────────────
// step115b Batch 3. The body of /meetings/:id, ported from design-reference/meeting-detail.html:
// header card (date tile, title, chips, time, place, Join / Reschedule / Cancel), then two columns:
// Agenda, Outcome notes and Follow-up tasks on the left; Attendees and Related record on the right.
//
// LEFT OUT ON PURPOSE (Step 116, not built yet): the Yes / Maybe / No / No reply chips and counts, the per-person
// answer chip, "Resend", the "Answers come from…" line and the Reminders card (it promises invitation behaviour).
// Attendees are a plain list.
// KEPT THOUGH NOT DRAWN, because they are real and permission-gated today: Delete (a quiet link under the buttons)
// and the calendar sync card (the only control that adds the event to a calendar).
import React from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { Avatar } from '../ui/Avatar.jsx'
import { CalendarSyncCard } from './CalendarSyncCard.jsx'
import { daysFromToday } from '../../lib/meetingsData.js'
import { parseLocalDate } from '../../lib/dates.js'

const CHIP = 'badge leading-[1.45]'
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

/** People for the plain list: the emailed attendees, or the older participants (names only). */
export function attendeeList(meeting) {
  if (meeting.attendees?.length) return meeting.attendees.map((a) => ({ name: a.name || a.email, sub: a.name ? a.email : '' }))
  return (meeting.participants ?? []).map((p) => ({ name: p, sub: '' }))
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

export function MeetingDetailView({
  meeting, organizerRole, perms = {}, tasks = [], onReschedule, onCancel, onComplete, onDelete, onCreateFollowUp, busy,
}) {
  const navigate = useNavigate()
  const open = meeting.status === 'Scheduled' || meeting.status === 'Rescheduled'
  const when = whenLine(meeting)
  const note = whenNote(meeting)
  const place = [meeting.location, (meeting.locationUrl || '').replace(/^https?:\/\//, '')].filter(Boolean).join(', ')
  const people = attendeeList(meeting)
  const href = meeting.relatedType && meeting.relatedType !== 'None' ? relatedHref(meeting.relatedType, meeting.relatedId) : null
  const hasRelated = meeting.relatedType && meeting.relatedType !== 'None'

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
            <button type="button" className="btn-secondary !min-h-10 !text-ds-13" onClick={onReschedule}>Reschedule</button>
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
              {perms.canEdit && open && (
                <button type="button" disabled={busy} onClick={onComplete} className="btn-secondary !min-h-10 !px-3.5 !text-ds-13">Mark as completed</button>
              )}
            </div>
            <div className="border border-dashed border-gray-300 rounded-[10px] p-5 text-sm box-content min-h-[80px] whitespace-pre-wrap"
                 style={meeting.notes ? undefined : { color: '#5B6672' }}>
              {meeting.notes || 'After the meeting, write what was discussed and decided. Completing the meeting adds a line to the lead History.'}
            </div>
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
                </div>
              ))}
              {!meeting.organizer && people.length === 0 && <div className="text-sm text-gray-500">No attendees.</div>}
            </div>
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

          <CalendarSyncCard meeting={meeting} />
        </div>
      </div>
    </>
  )
}
