// ─── MeetingOutcomeDialog (step116d / A5) ─────────────────────────────────────
// "Record what happened": Outcome notes (required), an optional follow-up task with a due date. Save to History stores the notes,
// marks the meeting Completed (the update hook writes the History line on the linked lead or client) and creates the task if asked.
import React, { useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormField, FormError } from '../ui/FormKit.jsx'
import { DateField } from '../ui/DateField.jsx'
import { useUpdateMeeting } from '../../hooks/useMeetings.js'
import { useCreateTask } from '../../hooks/useTasks.js'
import { followUpPrefill } from '../../lib/meetingReminders.js'
import { toast } from '../../stores/toastStore.js'
import { outcomeStartText } from '../../lib/meetingOutcome.js'
import { localISODate } from '../../lib/dates.js'

const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return localISODate(d) }

export function MeetingOutcomeDialog({ meeting, onClose, onSaved }) {
  const update = useUpdateMeeting()
  const createTask = useCreateTask()
  const [notes, setNotes] = useState('')
  const [makeTask, setMakeTask] = useState(false)
  const [due, setDue] = useState(tomorrow())
  const [tried, setTried] = useState(false)
  const [error, setError] = useState('')
  const busy = update.isPending || createTask.isPending

  const submit = (e) => {
    e?.preventDefault()
    if (busy) return
    setTried(true); setError('')
    if (!notes.trim() || (makeTask && !due)) return
    update.mutate({ id: meeting.id, data: { status: 'Completed', outcomeNotes: notes.trim() } }, {
      onSuccess: () => {
        if (!makeTask) { onSaved?.(); onClose(); return }
        createTask.mutate(followUpPrefill(meeting, due), {
          onSuccess: () => { onSaved?.(); onClose() },
          // The notes ARE saved; only the task failed. Say so and let the person add it by hand.
          onError: (err) => { toast.error(`The notes were saved, but the follow-up task was not: ${err?.message ?? 'try again'}`); onSaved?.(); onClose() },
        })
      },
      onError: (err) => setError(err?.message ?? 'Could not save. Nothing was changed.'),
    })
  }

  return (
    <Modal open onClose={() => { if (!busy) onClose() }} size="md" title="What happened in the meeting?" subtitle={[meeting.title, outcomeStartText(meeting)].filter(Boolean).join(' · ')}
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Not now</button>
        <button type="submit" form="meeting-outcome-form" className="btn-primary px-[18px]" disabled={busy}>{busy ? 'Saving…' : 'Save to History'}</button>
      </>}>
      <form id="meeting-outcome-form" noValidate onSubmit={submit} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          <div className="flex flex-col gap-[18px]">
            {error && <FormError>{error}</FormError>}
            <FormField label="Outcome notes" required error={!notes.trim() ? 'Write what was discussed and decided' : undefined} submitTried={tried}>
              <textarea id="mo-notes" className="input-base min-h-[120px]" rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} autoFocus />
            </FormField>
            <label className="flex items-center gap-2.5 text-[14px] cursor-pointer min-h-[44px]">
              <input id="mo-task" type="checkbox" className="w-[18px] h-[18px] accent-teal-600" checked={makeTask} onChange={(e) => setMakeTask(e.target.checked)} />
              Create a follow-up task
            </label>
            <div className="text-ds-12.5 text-gray-500 -mt-2">
              The note and the completed meeting are added to the {meeting.relatedType === 'Lead' && meeting.relatedLabel ? `History of lead ${meeting.relatedLabel}` : 'History'}.
            </div>
            {makeTask && (
              <FormField label="Due date" required error={!due ? 'Choose a due date' : undefined} submitTried={tried}>
                <DateField id="mo-due" className="input-base" quick min={localISODate(new Date())} value={due} onChange={(e) => setDue(e.target.value)} />
              </FormField>
            )}
          </div>
        </ModalBody>
      </form>
    </Modal>
  )
}

export default MeetingOutcomeDialog
