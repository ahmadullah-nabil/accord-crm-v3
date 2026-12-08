import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  X, Calendar, Clock, MapPin, Users, Link2,
  FileText, Tag, Plus, Trash2, Mail, AlertCircle,
} from 'lucide-react'
import { useMeetingsStore }                               from '../../stores/meetingsStore.js'
import { useMeeting, useCreateMeeting, useUpdateMeeting } from '../../hooks/useMeetings.js'
import {
  MEETING_STATUSES, MEETING_TYPES,
  RELATED_TYPES, LOCATION_TYPES, DURATION_OPTIONS,
} from '../../lib/meetingsData.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useAuthStore }        from '../../stores/authStore.js'
import { AttendeePicker }      from './AttendeePicker.jsx'
import { DateField } from '../ui/DateField.jsx'
import { relatedTypeOptions } from '../../config/modules.js'

// A short list beats a 400-entry dropdown: these cover the zones this CRM
// actually schedules across today. `Intl.supportedValuesOf('timeZone')` is the
// full set if that ever stops being true.
const TIMEZONES = [
  { value: 'Asia/Dhaka',       label: 'Dhaka (GMT+6)' },
  { value: 'Asia/Kolkata',     label: 'Kolkata / Delhi (GMT+5:30)' },
  { value: 'Asia/Karachi',     label: 'Karachi (GMT+5)' },
  { value: 'Asia/Dubai',       label: 'Dubai (GMT+4)' },
  { value: 'Asia/Singapore',   label: 'Singapore (GMT+8)' },
  { value: 'Asia/Tokyo',       label: 'Tokyo (GMT+9)' },
  { value: 'Europe/London',    label: 'London (GMT+0/+1)' },
  { value: 'Europe/Berlin',    label: 'Berlin / Paris (GMT+1/+2)' },
  { value: 'America/New_York', label: 'New York (GMT-5/-4)' },
  { value: 'America/Chicago',  label: 'Chicago (GMT-6/-5)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (GMT-8/-7)' },
  { value: 'Australia/Sydney', label: 'Sydney (GMT+10/+11)' },
  { value: 'UTC',              label: 'UTC' },
]

const EMPTY = {
  title:        '',
  description:  '',
  status:       'Scheduled',
  type:         'Discovery',
  scheduledDate:'',
  scheduledTime:'09:00',
  durationMins: 60,
  location:     'Google Meet',
  locationUrl:  '',
  organizer:    '',
  participants: [],
  relatedType:  'None',
  relatedId:    '',
  relatedLabel: '',
  notes:        '',
  tags:         '',

  // ── Calendar sync (020) ─────────────────────────────────────────────────
  // Who receives an external calendar invitation. Separate from
  // `participants`, which is internal tracking and is never mailed.
  attendees:    [],
  // IANA zone, never an offset — offsets are wrong twice a year anywhere with
  // DST. Providers are told the local time AND this zone, and convert per
  // attendee themselves.
  timezone:     'Asia/Dhaka',
  // Set from the signed-in user on save. calendar-sync needs an auth user id to
  // know whose connected calendar hosts the event; `organizer` is a display
  // name and cannot answer that.
  organizerId:  null,
}

export function MeetingFormModal() {
  const {
    addModalOpen, editModalOpen,
    closeAddModal, closeEditModal,
    selectedMeetingId,
    prefillData,
  } = useMeetingsStore()

  const isOpen = addModalOpen || editModalOpen
  const isEdit = editModalOpen

  const { data: existingMeeting } = useMeeting(isEdit ? selectedMeetingId : null)
  const { names: organizerNames } = useAssignableMembers()
  const createMutation = useCreateMeeting()
  const updateMutation = useUpdateMeeting()

  const currentUserId = useAuthStore((st) => st.user?.id) ?? null

  const [form, setForm]           = useState(EMPTY)
  const [errors, setErrors]       = useState({})
  const [participantInput, setParticipantInput] = useState('')

  useEffect(() => {
    if (isOpen) {
      if (isEdit && existingMeeting) {
        setForm({
          ...existingMeeting,
          tags: (existingMeeting.tags || []).join(', '),
          participants: existingMeeting.participants || [],
          durationMins: existingMeeting.durationMins ?? 60,
          attendees:    existingMeeting.attendees   || [],
          timezone:     existingMeeting.timezone    || 'Asia/Dhaka',
          organizerId:  existingMeeting.organizerId ?? null,
        })
      } else {
        // For new meetings: apply any prefill data supplied by the caller
        // (e.g. from LeadDetailPanel's "Schedule Meeting" button).
        setForm(prefillData ? { ...EMPTY, ...prefillData } : EMPTY)
      }
      setErrors({})
      setParticipantInput('')
      // A failure from the last time this modal was open must not greet the
      // next meeting. React Query keeps mutation state until it is reset.
      createMutation.reset()
      updateMutation.reset()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, existingMeeting?.id])

  const close = () => { isEdit ? closeEditModal() : closeAddModal() }

  const validate = () => {
    const e = {}
    if (!form.title.trim())    e.title        = 'Title is required'
    if (!form.organizer)       e.organizer    = 'Organizer is required'
    if (!form.scheduledDate)   e.scheduledDate = 'Date is required'
    if (!form.scheduledTime)   e.scheduledTime = 'Time is required'
    return e
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length) { setErrors(errs); return }

    const payload = {
      ...form,
      durationMins: Number(form.durationMins),
      // Claim the meeting for the signed-in user if nobody holds it yet.
      // Existing rows keep their organiser, so editing someone else's meeting
      // does not quietly hand it over — and every pre-020 meeting becomes
      // syncable simply by being saved once.
      organizerId: form.organizerId ?? currentUserId ?? null,
      timezone:    form.timezone || 'Asia/Dhaka',
      attendees:   Array.isArray(form.attendees) ? form.attendees : [],
      tags: form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
      relatedType:  form.relatedType === 'None' ? 'None' : form.relatedType,
      relatedId:    form.relatedType === 'None' ? '' : form.relatedId,
      relatedLabel: form.relatedType === 'None' ? '' : form.relatedLabel,
    }

    if (isEdit) {
      updateMutation.mutate({ id: existingMeeting.id, data: payload }, { onSuccess: close })
    } else {
      createMutation.mutate(payload, { onSuccess: close })
    }
  }

  const isPending = createMutation.isPending || updateMutation.isPending

  // ── Why a save failed ───────────────────────────────────────────────────────
  //
  // Until step037 this modal rendered field validation only and dropped the
  // mutation error on the floor. A rejected INSERT left the modal open, the
  // button re-enabled and NOTHING on screen — indistinguishable from a dead
  // button. That cost an afternoon of DevTools archaeology on a 400 that had
  // named its own cause all along.
  //
  // Both layers are shown deliberately. throwClassified() rewrites `message`
  // into something a user can act on, but the column and constraint that
  // actually failed survive only on `originalError`. The friendly line is for
  // the user; the detail line is what makes the next failure a one-minute fix
  // instead of an afternoon.
  const failure = createMutation.error || updateMutation.error
  const rawError = failure?.originalError
  const rawDetail = failure
    ? [rawError?.message, rawError?.details, rawError?.hint]
        .filter(Boolean)
        .join(' · ')
    : ''
  const rawCode = rawError?.code ?? ''

  const setField = (field) => (e) => {
    const val = e.target.value
    setForm((f) => ({ ...f, [field]: val }))
    setErrors((err) => { const next = { ...err }; delete next[field]; return next })
  }

  const addParticipant = () => {
    const name = participantInput.trim()
    if (!name || form.participants.includes(name)) return
    setForm((f) => ({ ...f, participants: [...f.participants, name] }))
    setParticipantInput('')
  }

  const removeParticipant = (name) => {
    setForm((f) => ({ ...f, participants: f.participants.filter((p) => p !== name) }))
  }

  const handleParticipantKeyDown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addParticipant() }
  }

  // Lock the page behind the modal. Without this the calendar scrolls under an
  // open dialog on every wheel gesture, which reads as the modal drifting.
  useEffect(() => {
    if (!isOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [isOpen])

  if (!isOpen) return null

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4
                    overflow-y-auto">
      {/* Backdrop */}
      {/* step050: this scrim was on Tailwind's fixed neutral ramp, which is not
          mapped to the CSS custom properties. NOT rewritten to gray-900 — the
          neutral ramp is INVERTED in dark mode, so gray-900 is near-white there
          and the scrim would light the page up instead of dimming it. `black`
          is deliberately not remapped by tailwind.config.js, which is exactly
          what an overlay wants. The values match the Lead/Contact/Opportunity
          modals rather than inventing a third scrim. */}
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={close} />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-card-lg w-full max-w-[600px]
        max-h-[90vh] flex flex-col animate-fade-in">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 flex-shrink-0">
          <h2 className="font-display font-bold text-gray-900 text-lg">
            {isEdit ? 'Edit Meeting' : 'Schedule Meeting'}
          </h2>
          <button
            onClick={close}
            className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
           aria-label="Close" title="Close">
            <X size={16} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">

            {/* ── Save failure ───────────────────────────────────────────────
                First child of the scroll container so it is visible without
                scrolling — an error message below the fold is an error message
                nobody reads. */}
            {failure && (
              <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-red-50
                              border border-red-100 text-red-700 text-sm animate-fade-in">
                <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">
                    {failure.message || 'The meeting was not saved.'}
                  </p>
                  {rawDetail && (
                    <p className="text-xs text-red-600/90 break-words">
                      {rawDetail}{rawCode ? ` (${rawCode})` : ''}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Title */}
            <Field label="Meeting Title" error={errors.title} required>
              <input
                className="input-base"
                placeholder="e.g. Product demo"
                value={form.title}
                onChange={setField('title')}
              />
            </Field>

            {/* Status + Type */}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Status">
                <select className="input-base" value={form.status} onChange={setField('status')}>
                  {MEETING_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Type">
                <select className="input-base" value={form.type} onChange={setField('type')}>
                  {MEETING_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
            </div>

            {/* Date + Time + Duration */}
            <div className="grid grid-cols-3 gap-3">
              <Field label="Date" error={errors.scheduledDate} icon={Calendar} required>
                <DateField
                  className="input-base"
                  value={form.scheduledDate}
                  onChange={setField('scheduledDate')}
                />
              </Field>
              <Field label="Time" error={errors.scheduledTime} icon={Clock} required>
                <input
                  type="time"
                  className="input-base"
                  value={form.scheduledTime}
                  onChange={setField('scheduledTime')}
                />
              </Field>
              <Field label="Duration">
                <select
                  className="input-base"
                  value={form.durationMins}
                  onChange={setField('durationMins')}
                >
                  {DURATION_OPTIONS.map((d) => (
                    <option key={d} value={d}>{d} min</option>
                  ))}
                </select>
              </Field>
            </div>

            {/* Location + URL */}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Location" icon={MapPin}>
                <select className="input-base" value={form.location} onChange={setField('location')}>
                  {LOCATION_TYPES.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </Field>
              <Field label="Meeting URL / Address">
                <input
                  className="input-base"
                  placeholder="https://meet.google.com/…"
                  value={form.locationUrl}
                  onChange={setField('locationUrl')}
                />
              </Field>
            </div>

            {/* Organizer */}
            <Field label="Organizer" error={errors.organizer} icon={Users} required>
              <select className="input-base" value={form.organizer} onChange={setField('organizer')}>
                <option value="">Select organizer…</option>
                {organizerNames.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>

            {/* Participants */}
            <div>
              <label className="label-base">Participants</label>
              {/* Participant chips */}
              {form.participants.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {form.participants.map((name) => (
                    <span key={name}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-teal-50 text-teal-700
                        border border-teal-200 rounded-full text-xs font-medium">
                      {name}
                      <button
                        type="button"
                        onClick={() => removeParticipant(name)}
                        className="text-teal-400 hover:text-teal-700 transition-colors"
                       aria-label="Remove participant" title="Remove participant">
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {/* Add participant input */}
              <div className="flex gap-2">
                <input
                  className="input-base flex-1"
                  placeholder="Type a name and press Enter or Add…"
                  value={participantInput}
                  onChange={(e) => setParticipantInput(e.target.value)}
                  onKeyDown={handleParticipantKeyDown}
                />
                <button
                  type="button"
                  onClick={addParticipant}
                  className="btn-secondary px-3 py-2 flex-shrink-0"
                 aria-label="Add participant" title="Add participant">
                  <Plus size={14} />
                </button>
              </div>
              <p className="mt-1.5 text-xs text-gray-500">
                Internal tracking only — participants are not emailed.
              </p>
            </div>

            {/* ── Calendar invitations ────────────────────────────────────────
                Kept visually distinct from Participants above because the two
                look alike and behave nothing alike: one is a list, the other
                puts a message in someone's inbox from the organiser's own
                address. */}
            <div className="rounded-lg border border-gray-200 p-3 space-y-3">
              <div>
                <label className="label-base flex items-center gap-1.5">
                  <Mail size={13} /> Calendar invitations
                </label>
                <p className="text-xs text-gray-500">
                  These people receive an email invitation when this meeting is
                  added to your calendar.
                </p>
              </div>

              <AttendeePicker
                attendees={form.attendees}
                onChange={(next) => setForm((f) => ({ ...f, attendees: next }))}
                disabled={isPending}
              />

              {/* Time zone sits here rather than beside the time field because
                  it only matters once someone outside it is invited. Storing an
                  IANA name — never an offset — is what keeps 3pm Dhaka meaning
                  3pm Dhaka across a DST rule change. */}
              <Field label="Time zone" icon={Clock}>
                <select
                  className="input-base"
                  value={form.timezone}
                  onChange={setField('timezone')}
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>{tz.label}</option>
                  ))}
                </select>
              </Field>

              <p className="text-xs text-gray-500">
                Saving does not send anything. Use “Add to calendar” on the
                meeting afterwards to create the event and invite these people.
              </p>
            </div>

            {/* Related entity */}
            <div className="space-y-3">
              <Field label="Related To" icon={Link2}>
                <select
                  className="input-base"
                  value={form.relatedType}
                  onChange={(e) => {
                    setForm((f) => ({
                      ...f,
                      relatedType:  e.target.value,
                      relatedId:    '',
                      relatedLabel: '',
                    }))
                  }}
                >
                  {relatedTypeOptions(RELATED_TYPES, form.relatedType).map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              {form.relatedType !== 'None' && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label={`${form.relatedType} ID`}>
                    <input
                      className="input-base"
                      placeholder={form.relatedType === 'Lead' ? 'L-001' : 'C-001'}
                      value={form.relatedId}
                      onChange={setField('relatedId')}
                    />
                  </Field>
                  <Field label="Display Label">
                    <input
                      className="input-base"
                      placeholder="Name — Company"
                      value={form.relatedLabel}
                      onChange={setField('relatedLabel')}
                    />
                  </Field>
                </div>
              )}
            </div>

            {/* Description */}
            <Field label="Description" icon={FileText}>
              <textarea
                className="input-base resize-none"
                rows={2}
                placeholder="Agenda or purpose of this meeting…"
                value={form.description}
                onChange={setField('description')}
              />
            </Field>

            {/* Notes */}
            <Field label="Notes">
              <textarea
                className="input-base resize-none"
                rows={2}
                placeholder="Pre-meeting prep notes or post-meeting follow-up…"
                value={form.notes}
                onChange={setField('notes')}
              />
            </Field>

            {/* Tags */}
            <Field label="Tags (comma-separated)" icon={Tag}>
              <input
                className="input-base"
                placeholder="Demo, Enterprise, Q2"
                value={form.tags}
                onChange={setField('tags')}
              />
            </Field>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-100
            bg-gray-50/50 rounded-b-2xl flex-shrink-0">
            <button type="button" onClick={close} className="btn-secondary" disabled={isPending}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={isPending}>
              {isPending
                ? (isEdit ? 'Saving…' : 'Scheduling…')
                : (isEdit ? 'Save Changes' : 'Schedule Meeting')
              }
            </button>
          </div>
        </form>
      </div>
    </div>,
    // Rendered into <body>, not into the page tree. A modal nested inside
    // the scrollable <main> is at the mercy of every ancestor: one transform,
    // filter or contain anywhere above it turns `position: fixed` into
    // `absolute` and the backdrop stops covering the viewport. A portal makes
    // that class of bug impossible rather than fixing one instance of it.
    document.body,
  )
}

// ── Field wrapper ─────────────────────────────────────────────────────────────
function Field({ label, error, icon: Icon, required, children }) {
  const child = React.Children.only(children)
  const isTextarea = child.type === 'textarea'
  return (
    <div>
      <label className="label-base">
        {label}
        {required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      <div className="relative">
        {Icon && !isTextarea && (
          <Icon
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none z-10"
          />
        )}
        {React.cloneElement(child, {
          className: [
            child.props.className || 'input-base',
            Icon && !isTextarea ? 'pl-9' : '',
            error ? 'border-red-300 focus:border-red-400 focus:ring-red-400/20' : '',
          ].filter(Boolean).join(' '),
        })}
      </div>
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  )
}
