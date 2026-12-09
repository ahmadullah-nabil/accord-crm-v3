// step115b Batch 4: the task and meeting dialogs' validation and save payload, exactly as they were (moved here so they can be tested).

/** 24-hour time as drawn ('09:00'). Accepts 9:00, 09:00, 0900, 9 -> '09:00'; anything else -> null. The stored value is still 'HH:MM'. */
export function normalizeTime24(raw) {
  const t = String(raw ?? '').trim()
  const m = /^(\d{1,2})(?::?(\d{2}))?$/.exec(t)
  if (!m) return null
  const h = Number(m[1]); const mi = m[2] === undefined ? 0 : Number(m[2])
  if (h > 23 || mi > 59) return null
  return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0')
}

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
  else if (normalizeTime24(form.scheduledTime) === null) e.scheduledTime = 'Use 24-hour time, for example 09:00'
  return e
}

/** The payload, as it always was. */
export function meetingPayload(form, currentUserId = null) {
  return {
    ...form,
    durationMins: Number(form.durationMins),
    scheduledTime: normalizeTime24(form.scheduledTime) ?? form.scheduledTime,
    // Claim the meeting for the signed-in user if nobody holds it yet. Existing rows keep their organiser.
    organizerId: form.organizerId ?? currentUserId ?? null,
    timezone:    form.timezone || 'Asia/Dhaka',
    attendees:   Array.isArray(form.attendees) ? form.attendees : [],
    tags: Array.isArray(form.tags) ? form.tags : (form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : []),
    relatedType:  form.relatedType === 'None' ? 'None' : form.relatedType,
    relatedId:    form.relatedType === 'None' ? '' : form.relatedId,
    relatedLabel: form.relatedType === 'None' ? '' : form.relatedLabel,
  }
}
