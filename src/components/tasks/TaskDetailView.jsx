// ─── TaskDetailView ───────────────────────────────────────────────────────────
// step115b Batch 3. The body of /tasks/:id, ported from design-reference/task-detail.html: ONE centred 820px card
// (title + chips + Edit / Mark complete, four status cards, description, related-record card, timeline).
// Data comes in as props from TaskRecordPage; nothing here fetches except the timeline feed.
// Delete is not drawn in the design but is a real, ungated action today, so it stays as a quiet red link under the buttons.
import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { Avatar } from '../ui/Avatar.jsx'
import { useTimeline } from '../../hooks/useTimeline.js'
import { NoteForm } from '../timeline/NoteForm.jsx'
import { FollowUpForm } from '../timeline/FollowUpForm.jsx'
import { PRIORITY_CONFIG, daysUntilDue } from '../../lib/tasksData.js'
import { isTaskOverdue, formatLocalDate } from '../../lib/dates.js'
import { relativeTime, exactDateTime } from '../../lib/relativeTime.js'

const CHIP = 'badge leading-[1.45]'

/** Where "Open <type>" goes. Only routes that exist today; Contact and Opportunity pages were retired, so no button. */
export function relatedHref(type, id) {
  if (!id) return null
  if (type === 'Lead') return `/leads/${id}`
  if (type === 'Client') return `/clients/${id}`
  if (type === 'Meeting') return `/meetings/${id}`
  if (type === 'Prospect') return `/prospects/${id}`
  return null
}

/** The grey note under the Due date: "6 days overdue", "Due today", "In 3 days". Null when completed or undated. */
export function dueNote(task) {
  if (!task || task.status === 'Completed') return null
  const days = daysUntilDue(task.dueDate)
  if (days === null) return null
  if (days < 0) return { text: `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} overdue`, overdue: true }
  if (days === 0) return { text: 'Due today', overdue: false }
  if (days === 1) return { text: 'Due tomorrow', overdue: false }
  return { text: `In ${days} days`, overdue: false }
}

function StatusCard({ label, value, note, danger }) {
  return (
    <div className="rounded-[10px] border px-4 py-3.5"
         style={danger ? { borderColor: '#F3C7C2', background: '#FFF8F7' } : { borderColor: '#E4E7EB' }}>
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-ds-15 font-semibold mt-0.5">{value}</div>
      {note && <div className={`text-xs font-semibold ${note.overdue ? 'text-chip-red' : 'text-gray-500'}`}>{note.text}</div>}
    </div>
  )
}

function TimelineEvent({ event }) {
  const meta = event.metadata ?? {}
  const title = [event.actor, event.action, event.subject && event.subject !== event.actor ? event.subject : '']
    .filter(Boolean).join(' ')
  const sub = [
    meta.followupType,
    meta.body || meta.outcome || event.detail,
    meta.nextFollowupDate ? `Next follow-up ${meta.nextFollowupDate}` : '',
  ].filter(Boolean).join(' · ')
  return (
    <div className="flex gap-3 items-start">
      <Avatar name={event.actor || 'System'} size="row" />
      <div className="min-w-0">
        <div className="font-semibold text-sm">{title || 'Activity'}</div>
        <div className="text-ds-12.5 text-gray-500 whitespace-pre-wrap" title={event.occurredAt ? exactDateTime(event.occurredAt) : undefined}>
          {sub || (event.occurredAt ? relativeTime(event.occurredAt) : '')}
        </div>
      </div>
    </div>
  )
}

function Timeline({ task }) {
  const [form, setForm] = useState(null)   // null | 'note' | 'followup'
  const { data: events = [] } = useTimeline('task', task.id)
  const close = () => setForm(null)
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex justify-between items-center">
        <div className="text-[13px] font-bold">Timeline</div>
        <div className="flex gap-4">
          <button type="button" onClick={() => setForm(form === 'note' ? null : 'note')} className="text-[13px] font-semibold text-teal-700 underline">Add note</button>
          <button type="button" onClick={() => setForm(form === 'followup' ? null : 'followup')} className="text-[13px] font-semibold text-teal-700 underline">Log follow-up</button>
        </div>
      </div>
      {form === 'note' && <NoteForm entityType="task" entityId={task.id} entityLabel={task.title} onClose={close} />}
      {form === 'followup' && <FollowUpForm entityType="task" entityId={task.id} entityLabel={task.title} onClose={close} />}
      {!form && (
        <button type="button" onClick={() => setForm('note')}
                className="text-left rounded-[10px] border border-gray-300 px-4 py-3.5 text-gray-500 text-sm bg-white">
          Write a note about this task
        </button>
      )}
      {events.map((e) => <TimelineEvent key={e.id} event={e} />)}
    </div>
  )
}

export function TaskDetailView({ task, nav, isToggling, onToggle, onEdit, onDelete }) {
  const navigate = useNavigate()
  const overdue = isTaskOverdue(task)
  const complete = task.status === 'Completed'
  const note = dueNote(task)
  const href = task.relatedType && task.relatedType !== 'None' ? relatedHref(task.relatedType, task.relatedId) : null
  const hasRelated = task.relatedType && task.relatedType !== 'None'
  const prio = PRIORITY_CONFIG[task.priority]?.label ?? task.priority

  return (
    <div className="w-[820px] max-w-full mx-auto bg-white border border-gray-200 rounded-[14px] p-8 flex flex-col gap-[26px]">
      <div className="flex justify-between items-start gap-5">
        <div className="flex flex-col gap-2.5 min-w-0">
          <h1 className="m-0 text-[28px] leading-[1.2] font-bold break-words">{task.title}</h1>
          <div className="flex gap-2">
            {task.type && <span className={`${CHIP} bg-chip-grey-bg text-chip-grey`}>{task.type}</span>}
            {overdue && <span className={`${CHIP} bg-chip-red-bg text-chip-red`}>Overdue</span>}
          </div>
        </div>
        <div className="relative flex-none">
          <div className="flex gap-2">
            <button type="button" className="btn-secondary !px-3.5" onClick={onEdit}>Edit</button>
            <button type="button" className={complete ? 'btn-secondary !px-5' : 'btn-primary !px-5'} disabled={isToggling} onClick={onToggle}>
              {complete ? 'Reopen' : 'Mark complete'}
            </button>
          </div>
          <button type="button" onClick={onDelete} className="absolute right-0 top-full mt-1.5 whitespace-nowrap text-[13px] font-semibold text-chip-red hover:underline">Delete task</button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3">
        <StatusCard label="Status" value={task.status} />
        <StatusCard label="Priority" value={prio} />
        <StatusCard label="Due" danger={Boolean(note?.overdue)} note={note}
                    value={task.dueDate ? formatLocalDate(task.dueDate, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No due date'} />
        <StatusCard label="Assignee" value={task.assignee || 'Unassigned'} />
      </div>

      <div className="flex flex-col gap-2">
        <div className="text-[13px] font-bold">Description</div>
        {task.description
          ? <div className="text-ds-15 whitespace-pre-wrap">{task.description}</div>
          : <div className="text-ds-15 text-faint">No description</div>}
      </div>

      {hasRelated && (
        <div className="rounded-[10px] border border-gray-200 px-[18px] py-4 flex justify-between items-center gap-4">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="text-xs text-gray-500">Related {task.relatedType.toLowerCase()}</div>
            <div className="font-semibold text-ds-15">{task.relatedLabel || <span className="text-gray-500 break-all">{task.relatedId}</span>}</div>
          </div>
          {href && (
            <button type="button" className="btn-secondary !min-h-10 !px-3.5 !text-ds-13" onClick={() => navigate(href)}>
              Open {task.relatedType.toLowerCase()}
            </button>
          )}
        </div>
      )}

      <Timeline task={task} />
    </div>
  )
}

export function TaskNav({ nav }) {
  if (!nav) return null
  return (
    <div className="flex gap-2 items-center">
      <span className="text-[13px] text-gray-500">{nav.index + 1} of {nav.total}</span>
      <button type="button" className="btn-secondary !min-h-10 !px-3.5 !text-ds-13" onClick={nav.onPrev} disabled={nav.index === 0}>Previous</button>
      <button type="button" className="btn-secondary !min-h-10 !px-3.5 !text-ds-13" onClick={nav.onNext} disabled={nav.index >= nav.total - 1}>Next</button>
    </div>
  )
}
