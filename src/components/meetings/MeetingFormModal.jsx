// ─── MeetingFormModal ─────────────────────────────────────────────────────────
//
// step115b (Batch 4): the slim meeting dialog of design-reference/meeting-form.html:
//   Title · Related to · Date · Time · Duration (default 30) · Where · Link or address · Attendees · Agenda
// and a button that says "Save and send invitations" when there is someone to invite, else "Save meeting" (step116b; step116 Batch 2: it
// really sends them, through the send-meeting-invites function). step116b: the Type field is gone; the Time field is the clock-style picker (TimeField). Same mutations, same payload, same validation as before:
//   - Required: Title, Date, Time, and an Organizer. The design draws no Organizer field, so a NEW meeting's
//     organizer is the signed-in user; the Organizer select only appears when that name cannot be filled in.
//   - NOT drawn, so no longer shown, but carried through unchanged on save/edit: Status, Notes, Tags, Time zone.
//     (A new meeting is 'Scheduled', zone Asia/Dhaka. An edited meeting keeps all of them.)
//   - Agenda is the old Description. Attendees (step116 Batch 1): ONE list of CRM users and typed emails, saved to
//     the meeting_attendees table (see AttendeePicker and useMeetings). `participants` / `attendees` are no longer written;
//     on an older meeting they are shown as a fallback and adopted into the new table when you save.
//     After the meeting is saved the hooks (useMeetings) store the attendees and call the invitation function; a failed
//     email never fails the save (see afterMeetingSaved).
//   - The save-failure banner is kept (a rejected insert must not look like a dead button).

import React, { useState, useEffect, useRef } from 'react'
import { AlertCircle } from 'lucide-react'
import { useMeetingsStore }                               from '../../stores/meetingsStore.js'
import { useMeeting, useMeetingAttendees, useCreateMeeting, useUpdateMeeting } from '../../hooks/useMeetings.js'
import { LOCATION_TYPES, DURATION_OPTIONS } from '../../lib/meetingsData.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useAuthStore }        from '../../stores/authStore.js'
import { useConfirm }          from '../../hooks/useConfirm.js'
import { AttendeePicker }      from './AttendeePicker.jsx'
import { DateField } from '../ui/DateField.jsx'
import { TimeField } from '../ui/TimeField.jsx'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormField } from '../ui/FormKit.jsx'
import { SelectField } from '../ui/SelectField.jsx'
import { RelatedPicker } from '../ui/RelatedPicker.jsx'
import { validateMeeting, meetingPayload } from '../../lib/taskMeetingForm.js'
import { attendeesToShow, dedupeAttendees } from '../../lib/meetingAttendees.js'

const EMPTY = {
  title:        '',
  description:  '',
  status:       'Scheduled',
  scheduledDate:'',
  scheduledTime:'09:00',
  durationMins: 30,
  location:     'Google Meet',
  locationUrl:  '',
  organizer:    '',
  relatedType:  'None',
  relatedId:    '',
  relatedLabel: '',
  notes:        '',
  tags:         '',

  // step116: the people on the meeting (items, see lib/meetingAttendees.js). Saved to meeting_attendees, not to the meeting row.
  attendeeItems: [],
  // ── Calendar sync (020) ─────────────────────────────────────────────────
  // IANA zone, never an offset.
  timezone:     'Asia/Dhaka',
  // Set from the signed-in user on save: calendar-sync needs an auth user id to know whose calendar hosts the event.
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
  const { data: attendeeRows, isFetched: attendeesFetched } = useMeetingAttendees(isEdit ? selectedMeetingId : null)
  const { names: organizerNames } = useAssignableMembers()
  const ask = useConfirm()
  const createMutation = useCreateMeeting()
  const updateMutation = useUpdateMeeting()

  const currentUserId = useAuthStore((st) => st.user?.id) ?? null
  const myName        = useAuthStore((st) => st.user?.name) ?? ''
  // The organizer a new meeting starts with: me.
  const defaultOrganizer = myName

  const [form, setForm]  = useState(EMPTY)
  const [submitTried, setSubmitTried] = useState(false)

  useEffect(() => {
    if (isOpen) {
      if (isEdit && existingMeeting) {
        setForm({
          ...existingMeeting,
          tags: (existingMeeting.tags || []).join(', '),
          durationMins: existingMeeting.durationMins ?? 30,
          attendeeItems: [],
          timezone:     existingMeeting.timezone    || 'Asia/Dhaka',
          organizerId:  existingMeeting.organizerId ?? null,
        })
      } else {
        // New meeting: any prefill from the caller (e.g. a lead's "New meeting") wins.
        // A caller's prefill may carry `attendees` (items, e.g. the lead's email); the old `participants` name list is not used.
        const { attendees: pre = [], participants: _ignored, ...rest } = prefillData || {}
        setForm({ ...EMPTY, organizer: defaultOrganizer, ...rest, attendeeItems: dedupeAttendees(pre) })
      }
      setSubmitTried(false)
      // A failure from the last time this dialog was open must not greet the next meeting.
      createMutation.reset()
      updateMutation.reset()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, existingMeeting?.id])

  // Editing: the current attendees arrive from their own query. Seed the list once per opening, after they have loaded;
  // an older meeting with no rows shows what was stored before (and saving adopts it into the new table).
  const seeded = useRef(false)
  useEffect(() => { seeded.current = false }, [isOpen, selectedMeetingId])
  useEffect(() => {
    if (!isOpen || !isEdit || !existingMeeting || !attendeesFetched || seeded.current) return
    seeded.current = true
    setForm((f) => ({ ...f, attendeeItems: attendeesToShow(existingMeeting, attendeeRows) }))
  }, [isOpen, isEdit, existingMeeting, attendeesFetched, attendeeRows])

  // The team list arrives after the dialog opened (cold start): fill my name once, only into an empty organizer.
  useEffect(() => {
    if (isOpen && !isEdit && defaultOrganizer) setForm((f) => (f.organizer ? f : { ...f, organizer: defaultOrganizer }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultOrganizer])

  const close = () => { isEdit ? closeEditModal() : closeAddModal() }

  const errors = validateMeeting(form)

  const handleSubmit = (e) => {
    e.preventDefault()
    setSubmitTried(true)
    if (Object.keys(errors).length) return
    // A meeting that failed halfway (saved, attendees not) must not be created a second time: the button closes instead.
    if (failure?.partial) { close(); return }
    // On an edit the list is only sent once it has loaded, so a slow load can never wipe the attendees.
    const attendeeList = !isEdit || seeded.current ? dedupeAttendees(form.attendeeItems) : undefined
    const payload = { ...meetingPayload(form, currentUserId), attendeeList }
    if (isEdit) {
      updateMutation.mutate({ id: existingMeeting.id, data: payload }, { onSuccess: close })
    } else {
      createMutation.mutate(payload, { onSuccess: close })
    }
  }

  // Taking off someone who was already sent an invitation asks first: saving then emails them a cancellation.
  const changeAttendees = async (next) => {
    const gone = form.attendeeItems.filter((a) => a.id && a.lastInvitedAt && !next.includes(a))
    if (gone.length && next.length < form.attendeeItems.length) {
      const who = gone.map((a) => a.name || a.email).join(', ')
      if (!(await ask({ title: `Remove ${who}?`, body: 'They were already invited. When you save, they get an email that they are off the meeting.', confirmLabel: 'Remove', cancelLabel: 'Keep' }))) return
    }
    setForm((f) => ({ ...f, attendeeItems: next }))
  }

  const isPending = createMutation.isPending || updateMutation.isPending
  // Is anyone going to get an invitation? Someone with an email (a name from an old meeting has none).
  const hasInvitees = dedupeAttendees(form.attendeeItems).length > 0

  // ── Why a save failed ───────────────────────────────────────────────────────
  // throwClassified() rewrites `message` into something a user can act on; the column and constraint that
  // actually failed survive only on `originalError`. Both are shown, so a failure is a one-minute fix.
  const failure = createMutation.error || updateMutation.error
  const rawError = failure?.originalError
  const rawDetail = failure ? [rawError?.message, rawError?.details, rawError?.hint].filter(Boolean).join(' · ') : ''
  const rawCode = rawError?.code ?? ''

  const setField = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  // An old duration that is not in the list (e.g. 20 min) must stay selectable on edit.
  const durations = DURATION_OPTIONS.includes(Number(form.durationMins)) ? DURATION_OPTIONS : [Number(form.durationMins), ...DURATION_OPTIONS]
  // Old meetings may carry an organizer outside the current team list, or a new meeting may have no name to default to.
  const organizers = form.organizer && !organizerNames.includes(form.organizer) ? [form.organizer, ...organizerNames] : organizerNames
  const showOrganizer = !defaultOrganizer || !form.organizer

  return (
    <Modal
      open={isOpen}
      onClose={close}
      title={isEdit ? 'Edit meeting' : 'New meeting'}
      subtitle="Invitations go out as soon as you save."
      size="lg"
      footer={
        <>
          <button type="button" onClick={close} className="btn-secondary" disabled={isPending}>Cancel</button>
          <button type="submit" form="meeting-form" className="btn-primary" disabled={isPending}>
            {isPending ? 'Saving…' : failure?.partial ? 'Close' : hasInvitees ? 'Save and send invitations' : 'Save meeting'}
          </button>
        </>
      }
    >
      <form id="meeting-form" onSubmit={handleSubmit} noValidate className="flex-1 min-h-0 flex flex-col">
        <ModalBody className="flex flex-col gap-[18px]">
          {failure && (
            <div role="alert" className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-red-50 border border-red-100 text-chip-red text-sm animate-fade-in">
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1">
                <p className="font-medium">{failure.message || 'The meeting was not saved.'}</p>
                {rawDetail && <p className="text-xs break-words">{rawDetail}{rawCode ? ` (${rawCode})` : ''}</p>}
              </div>
            </div>
          )}

          <FormField label="Title" error={errors.title} required submitTried={submitTried}>
            <input className="input-base" placeholder="e.g. Product demo, Carnival Internet"
                   value={form.title} onChange={setField('title')} />
          </FormField>

          <FormField label={<>Related to<span className="font-normal text-gray-500"> optional</span></>}>
            <RelatedPicker value={form} onChange={(r) => setForm((f) => ({ ...f, ...r }))} />
          </FormField>

          <div className="grid grid-cols-3 gap-4">
            <FormField label="Date" error={errors.scheduledDate} required submitTried={submitTried}>
              <DateField className="input-base" placeholder="DD/MM/YYYY" value={form.scheduledDate} onChange={setField('scheduledDate')} />
            </FormField>
            <FormField label="Time" error={errors.scheduledTime} required submitTried={submitTried}>
              <TimeField value={form.scheduledTime} onChange={setField('scheduledTime')} timezone={form.timezone} error={errors.scheduledTime} disabled={isPending} />
            </FormField>
            <FormField label="Duration">
              <SelectField value={form.durationMins} onChange={setField('durationMins')}>
                {durations.map((d) => <option key={d} value={d}>{d} minutes</option>)}
              </SelectField>
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <FormField label="Where">
              <SelectField value={form.location} onChange={setField('location')}>
                {(LOCATION_TYPES.includes(form.location) ? LOCATION_TYPES : [form.location, ...LOCATION_TYPES].filter(Boolean)).map((l) => <option key={l} value={l}>{l}</option>)}
              </SelectField>
            </FormField>
            <FormField label="Link or address" hint="Used in the invitation email.">
              <input className="input-base" placeholder="Pasted link, or office address"
                     value={form.locationUrl ?? ''} onChange={setField('locationUrl')} />
            </FormField>
          </div>

          {showOrganizer && (
            <FormField label="Organizer" error={errors.organizer} required submitTried={submitTried}>
              <SelectField value={form.organizer} onChange={setField('organizer')}>
                <option value="">Select organizer…</option>
                {organizers.map((o) => <option key={o} value={o}>{o}</option>)}
              </SelectField>
            </FormField>
          )}

          <FormField label="Attendees" hint="CRM users and the emails you paste get a calendar invitation when you save. They can answer Yes, Maybe or No from the email, and the answers appear on the meeting.">
            <AttendeePicker
              value={form.attendeeItems}
              onChange={changeAttendees}
              disabled={isPending}
            />
          </FormField>

          <FormField label={<>Agenda<span className="font-normal text-gray-500"> optional</span></>}>
            <textarea className="input-base resize-none min-h-20 block" rows={1} placeholder="What will be covered"
                      value={form.description ?? ''} onChange={setField('description')} />
          </FormField>
        </ModalBody>
      </form>
    </Modal>
  )
}

export default MeetingFormModal
