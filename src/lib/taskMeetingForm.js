import { to24 } from './timeParse.js'
// step115b Batch 4: the task and meeting dialogs' validation and save payload, exactly as they were (moved here so they can be tested).

/** What a person typed -> 'HH:MM' (24-hour), or null. Accepts 9:30 AM, 09:30, 930pm, 21:30, 9, 0930 (lib/timeParse.js). The stored value is still 'HH:MM'. */
export const normalizeTime24 = to24

/** The validation, as it always was. Pure, so it can be tested. */
export function validateTask(form) {
  const e = {}
  if (!String(form.title ?? '').trim()) e.title    = 'Title is required'
  if (!form.assignee)                   e.assignee = 'Assignee is required'
  if (!form.dueDate)                    e.dueDate  = 'Due date is required'
  return e
}

/** The payload, as it always was. */
export function taskPayload(form) {
  return {
    ...form,
    tags: Array.isArray(form.tags) ? form.tags : (form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : []),
    relatedType:  form.relatedType === 'None' ? 'None' : form.relatedType,
    relatedId:    form.relatedType === 'None' ? '' : form.relatedId,
    relatedLabel: form.relatedType === 'None' ? '' : form.relatedLabel,
  }
}

/** The validation, as it always was. Pure, so it can be tested. */
export function validateMeeting(form) {
  const e = {}
  if (!String(form.title ?? '').trim()) e.title         = 'Title is required'
  if (!form.organizer)                  e.organizer     = 'Organizer is required'
  if (!form.scheduledDate)              e.scheduledDate = 'Date is required'
  if (!form.scheduledTime)              e.scheduledTime = 'Time is required'
  else if (normalizeTime24(form.scheduledTime) === null) e.scheduledTime = 'Enter a time such as 3:30 PM'
  return e
}

/** The payload, as it always was. */
export function meetingPayload(form, currentUserId = null) {
  // step116b: `type` (an old meeting's stored value) is never sent back, so a save cannot change it.
  const { type: _storedType, ...rest } = form
  return {
    ...rest,
    durationMins: Number(form.durationMins),
    scheduledTime: normalizeTime24(form.scheduledTime) ?? form.scheduledTime,
    // Claim the meeting for the signed-in user if nobody holds it yet. Existing rows keep their organiser.
    organizerId: form.organizerId ?? currentUserId ?? null,
    timezone:    form.timezone || 'Asia/Dhaka',
    tags: Array.isArray(form.tags) ? form.tags : (form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : []),
    relatedType:  form.relatedType === 'None' ? 'None' : form.relatedType,
    relatedId:    form.relatedType === 'None' ? '' : form.relatedId,
    relatedLabel: form.relatedType === 'None' ? '' : form.relatedLabel,
  }
}
