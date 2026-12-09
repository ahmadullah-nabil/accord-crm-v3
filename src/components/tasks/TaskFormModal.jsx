// ─── TaskFormModal ────────────────────────────────────────────────────────────
//
// step115b (Batch 4): the one-page task dialog of design-reference/task-form.html (it replaces the three-step
// Task → Scheduling → Summary wizard). Same fields behind it, same validation, same mutations and payload:
//   - Required: Title, Due date, Assignee (the old rules). Errors show next to the field (red text + red border).
//   - The primary button is always enabled (as drawn); a failed attempt shows every missing field's error beside it.
//   - Related to is a search ("a lead, client or prospect") that writes relatedType / relatedId / relatedLabel.
//   - NOT drawn, so no longer shown, but carried through unchanged on save/edit: Status and Tags. A new task is
//     'Todo'; an edited task keeps its status and tags.
//   - The prefill path (the meeting page's "Create follow-up task") is unchanged.
//   - A new task's Assignee starts as the signed-in user (the design draws it preselected); a prefill wins.

import React, { useState, useEffect } from 'react'
import { useTasksStore }                         from '../../stores/tasksStore.js'
import { useTask, useCreateTask, useUpdateTask } from '../../hooks/useTasks.js'
import { TASK_PRIORITIES, TASK_TYPES } from '../../lib/tasksData.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useAuthStore }         from '../../stores/authStore.js'
import { Modal, ModalBody }     from '../ui/Modal.jsx'
import { FormField, FormError } from '../ui/FormKit.jsx'
import { SelectField }   from '../ui/SelectField.jsx'
import { RelatedPicker } from '../ui/RelatedPicker.jsx'
import { DateField } from '../ui/DateField.jsx'
import { validateTask, taskPayload } from '../../lib/taskMeetingForm.js'

const EMPTY = {
  title:        '',
  description:  '',
  status:       'Todo',
  priority:     'Medium',
  // 021. Drives the Dashboard calendar's type filter. 'Task' is the neutral default.
  type:         'Task',
  dueDate:      '',
  assignee:     '',
  relatedType:  'None',
  relatedId:    '',
  relatedLabel: '',
  tags:         '',
}

export function TaskFormModal() {
  const {
    addModalOpen, editModalOpen,
    closeAddModal, closeEditModal,
    selectedTaskId,
    prefillData,
  } = useTasksStore()

  const isOpen = addModalOpen || editModalOpen
  const isEdit = editModalOpen

  const { data: existingTask }   = useTask(isEdit ? selectedTaskId : null)
  const { names: assigneeNames } = useAssignableMembers()
  const myName = useAuthStore((st) => st.user?.name) ?? ''

  const createMutation = useCreateTask()
  const updateMutation = useUpdateTask()

  const [form, setForm]     = useState(EMPTY)
  const [submitTried, setSubmitTried] = useState(false)

  useEffect(() => {
    if (isOpen) {
      if (isEdit && existingTask) {
        setForm({ ...existingTask, tags: (existingTask.tags || []).join(', ') })
      } else {
        // New task: the caller's prefill (e.g. the meeting page's "Create follow-up task") wins.
        setForm({ ...EMPTY, assignee: myName, ...(prefillData || {}) })
      }
      setSubmitTried(false)
      createMutation.reset()
      updateMutation.reset()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, existingTask?.id])

  // The signed-in user's name arrives after the form opened (cold start): fill it once, only into an empty assignee.
  useEffect(() => {
    if (isOpen && !isEdit && myName && !form.assignee && !prefillData?.assignee) setForm((f) => (f.assignee ? f : { ...f, assignee: myName }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myName])

  const close = () => { isEdit ? closeEditModal() : closeAddModal() }

  const errors = validateTask(form)

  const handleSubmit = (e) => {
    e.preventDefault()
    setSubmitTried(true)
    if (Object.keys(errors).length) return
    const payload = taskPayload(form)
    if (isEdit) {
      updateMutation.mutate({ id: existingTask.id, data: payload }, { onSuccess: close })
    } else {
      createMutation.mutate(payload, { onSuccess: close })
    }
  }

  const isPending     = createMutation.isPending || updateMutation.isPending
  const mutationError = createMutation.error?.message || updateMutation.error?.message

  const setField = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))
  // The assignee list is the team plus whoever the task already has (an old assignee must stay selectable).
  const assignees = form.assignee && !assigneeNames.includes(form.assignee) ? [form.assignee, ...assigneeNames] : assigneeNames

  return (
    <Modal
      open={isOpen}
      onClose={close}
      title={isEdit ? 'Edit task' : 'New task'}
      size="form"
      footer={
        <>
          <button type="button" onClick={close} className="btn-secondary" disabled={isPending}>Cancel</button>
          <button type="submit" form="task-form" className="btn-primary" disabled={isPending}>
            {isPending ? (isEdit ? 'Saving…' : 'Adding…') : (isEdit ? 'Save changes' : 'Create task')}
          </button>
        </>
      }
    >
      <form id="task-form" onSubmit={handleSubmit} noValidate className="flex-1 min-h-0 flex flex-col">
        <ModalBody className="flex flex-col gap-[18px]">
          <FormError>{mutationError}</FormError>

          <FormField label="Title" error={errors.title} required submitTried={submitTried}>
            <input className="input-base" placeholder="e.g. Follow-up, Carnival Internet"
                   value={form.title} onChange={setField('title')} />
          </FormField>

          <div className="grid grid-cols-2 gap-4">
            <FormField label="Type">
              <SelectField value={form.type} onChange={setField('type')}>
                {TASK_TYPES.map((t) => <option key={t}>{t}</option>)}
              </SelectField>
            </FormField>
            <FormField label="Priority">
              <SelectField value={form.priority} onChange={setField('priority')}>
                {TASK_PRIORITIES.map((p) => <option key={p}>{p}</option>)}
              </SelectField>
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <FormField label="Due date" error={errors.dueDate} required submitTried={submitTried}>
              <DateField className="input-base" placeholder="DD/MM/YYYY" value={form.dueDate} onChange={setField('dueDate')} />
            </FormField>
            <FormField label="Assignee" error={errors.assignee} required={false} submitTried={submitTried}>
              <SelectField value={form.assignee} onChange={setField('assignee')}>
                <option value="">Select…</option>
                {assignees.map((a) => <option key={a}>{a}</option>)}
              </SelectField>
            </FormField>
          </div>

          <FormField label={<>Related to<span className="font-normal text-gray-500"> optional</span></>}>
            <RelatedPicker value={form}
              onChange={(r) => setForm((f) => ({ ...f, ...r }))} />
          </FormField>

          <FormField label="Description">
            <textarea className="input-base resize-none min-h-20 block" rows={1} placeholder="What needs to happen"
                      value={form.description ?? ''} onChange={setField('description')} />
          </FormField>
        </ModalBody>
      </form>
    </Modal>
  )
}

export default TaskFormModal
