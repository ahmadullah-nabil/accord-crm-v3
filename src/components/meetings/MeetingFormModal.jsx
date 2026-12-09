// ─── MeetingFormModal ─────────────────────────────────────────────────────────
//
// step115b (Batch 4): the slim meeting dialog of design-reference/meeting-form.html:
//   Title · Related to · Date · Time · Duration (default 30) · Type · Where · Link or address · Attendees · Agenda
// and a "Save meeting" button. Same mutations, same payload, same validation as before:
//   - Required: Title, Date, Time, and an Organizer. The design draws no Organizer field, so a NEW meeting's
//     organizer is the signed-in user; the Organizer select only appears when that name cannot be filled in.
//   - NOT drawn, so no longer shown, but carried through unchanged on save/edit: Status, Notes, Tags, Time zone.
//     (A new meeting is 'Scheduled', zone Asia/Dhaka. An edited meeting keeps all of them.)
//   - Agenda is the old Description. Attendees: CRM users go to `participants`, pasted emails to `attendees`
//     (see AttendeePicker). No invitation is sent from here and no invitation wording is shown (Step 116).
//   - The save-failure banner is kept (a rejected insert must not look like a dead button).

import React, { useState, useEffect } from 'react'
import { AlertCircle } from 'lucide-react'
import { useMeetingsStore }                               from '../../stores/meetingsStore.js'
import { useMeeting, useCreateMeeting, useUpdateMeeting } from '../../hooks/useMeetings.js'
import { MEETING_TYPES, LOCATION_TYPES, DURATION_OPTIONS } from '../../lib/meetingsData.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useAuthStore }        from '../../stores/authStore.js'
import { AttendeePicker }      from './AttendeePicker.jsx'
import { DateField } from '../ui/DateField.jsx'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormField } from '../ui/FormKit.jsx'
import { SelectField } from '../ui/SelectField.jsx'
import { RelatedPicker } from '../ui/RelatedPicker.jsx'
import { validateMeeting, meetingPayload, normalizeTime24 } from '../../lib/taskMeetingForm.js'

const EMPTY = {
  title:        '',
  description:  '',
  status:       'Scheduled',
  type:         'Discovery',
  scheduledDate:'',
  scheduledTime:'09:00',
  durationMins: 30,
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
  // Who an external calendar invitation would go to (separate from `participants`).
  attendees:    [],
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
  const { names: organizerNames } = useAssignableMembers()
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
          participants: existingMeeting.participants || [],
          durationMins: existingMeeting.durationMins ?? 30,
          attendees:    existingMeeting.attendees   || [],
          timezone:     existingMeeting.timezone    || 'Asia/Dhaka',
          organizerId:  existingMeeting.organizerId ?? null,
        })
      } else {
        // New meeting: any prefill from the caller (e.g. a lead's "New meeting") wins.
        setForm({ ...EMPTY, organizer: defaultOrganizer, ...(prefillData || {}) })
      }
      setSubmitTried(false)
      // A failure from the last time this dialog was open must not greet the next meeting.
      createMutation.reset()
      updateMutation.reset()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, existingMeeting?.id])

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
    const payload = meetingPayload(form, currentUserId)
    if (isEdit) {
      updateMutation.mutate({ id: existingMeeting.id, data: payload }, { onSuccess: close })
    } else {
      createMutation.mutate(payload, { onSuccess: close })
    }
  }

  const isPending = createMutation.isPending || updateMutation.isPending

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
      size="lg"
      footer={
        <>
          <button type="button" onClick={close} className="btn-secondary" disabled={isPending}>Cancel</button>
          <button type="submit" form="meeting-form" className="btn-primary" disabled={isPending}>
            {isPending ? 'Saving…' : 'Save meeting'}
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
              <input type="text" inputMode="numeric" maxLength={5} placeholder="09:00" className="input-base tabular-nums" value={form.scheduledTime}
                     onChange={setField('scheduledTime')}
                     onBlur={() => setForm((f) => ({ ...f, scheduledTime: normalizeTime24(f.scheduledTime) ?? f.scheduledTime }))} />
            </FormField>
            <FormField label="Duration">
              <SelectField value={form.durationMins} onChange={setField('durationMins')}>
                {durations.map((d) => <option key={d} value={d}>{d} minutes</option>)}
              </SelectField>
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <FormField label="Type">
              <SelectField value={form.type} onChange={setField('type')}>
                {(MEETING_TYPES.includes(form.type) ? MEETING_TYPES : [form.type, ...MEETING_TYPES]).map((t) => <option key={t} value={t}>{t}</option>)}
              </SelectField>
            </FormField>
            <FormField label="Where">
              <SelectField value={form.location} onChange={setField('location')}>
                {(LOCATION_TYPES.includes(form.location) ? LOCATION_TYPES : [form.location, ...LOCATION_TYPES].filter(Boolean)).map((l) => <option key={l} value={l}>{l}</option>)}
              </SelectField>
            </FormField>
          </div>

          <FormField label="Link or address">
            <input className="input-base" placeholder="Pasted link, or office address"
                   value={form.locationUrl ?? ''} onChange={setField('locationUrl')} />
          </FormField>

          {showOrganizer && (
            <FormField label="Organizer" error={errors.organizer} required submitTried={submitTried}>
              <SelectField value={form.organizer} onChange={setField('organizer')}>
                <option value="">Select organizer…</option>
                {organizers.map((o) => <option key={o} value={o}>{o}</option>)}
              </SelectField>
            </FormField>
          )}

          <FormField label="Attendees">
            <AttendeePicker
              attendees={form.attendees}
              onChange={(next) => setForm((f) => ({ ...f, attendees: next }))}
              participants={form.participants}
              onParticipantsChange={(next) => setForm((f) => ({ ...f, participants: next }))}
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
