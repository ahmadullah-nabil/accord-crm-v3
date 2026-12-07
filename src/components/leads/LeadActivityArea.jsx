// ─── LeadActivityArea ─────────────────────────────────────────────────────────
//
// step076. The bottom of the redesigned lead view: tabs, a sticky action bar and
// ONE table of history. Header, tabs and action bar stay put; only the list
// scrolls.
//
// NOTHING IS INVENTED. Every row comes from data that already exists:
//   notes / follow-ups / calls   activities (timelineService: note_added,
//                                followup_logged, followup_scheduled) and tasks
//                                whose type is 'Follow-up' / 'Call'
//   emails                       email_messages (useSentEmails)
//   meetings, tasks              meetings / tasks tables
//   files                        the existing AttachmentPanel
// Columns that nothing backs (By, Follow-up date, Outcome/Status) are hidden for
// the current tab instead of being shown empty.
//
// Tab membership is exclusive so the counts add up: a task of type Call is under
// Calls, not also Tasks. "All" shows every row once.

import React, { useMemo, useState } from 'react'
import {
  StickyNote, Phone, Clock, Mail, Calendar, CheckSquare, Paperclip, Activity,
} from 'lucide-react'

import { useTimeline }                from '../../hooks/useTimeline.js'
import { useLeadMeetings }            from '../../hooks/useMeetings.js'
import { useLeadTasks }               from '../../hooks/useTasks.js'
import { useAttachments }             from '../../hooks/useAttachments.js'
import { useSentEmails }              from '../../hooks/useEmail.js'
import { useMeetingsStore }           from '../../stores/meetingsStore.js'
import { useTasksStore }              from '../../stores/tasksStore.js'
import { TIMELINE_TYPES }             from '../../services/timelineService.js'
import { todayLocal }                 from '../../lib/dates.js'
import { hasValue }                   from '../../lib/hasValue.js'
import { LEADS_STAGE_ENABLED }        from '../../lib/leadsConfig.js'
import { NoteForm }                   from '../timeline/NoteForm.jsx'
import { FollowUpForm }               from '../timeline/FollowUpForm.jsx'
import { AttachmentPanel }            from '../attachments/AttachmentPanel.jsx'

const ts = (v) => { const t = Date.parse(v); return Number.isNaN(t) ? 0 : t }
const day = (v) => (v ? String(v).slice(0, 10) : '')

const KIND = {
  note:     { label: 'Note',      icon: StickyNote,  cls: 'bg-amber-50 text-amber-700'   },
  followup: { label: 'Follow-up', icon: Clock,       cls: 'bg-orange-50 text-orange-700' },
  call:     { label: 'Call',      icon: Phone,       cls: 'bg-purple-50 text-purple-700' },
  email:    { label: 'Email',     icon: Mail,        cls: 'bg-teal-50 text-teal-700'     },
  meeting:  { label: 'Meeting',   icon: Calendar,    cls: 'bg-blue-50 text-blue-700'     },
  task:     { label: 'Task',      icon: CheckSquare, cls: 'bg-gray-100 text-gray-600'    },
  system:   { label: 'Update',    icon: Activity,    cls: 'bg-gray-100 text-gray-500'    },
}

// Which tab each kind lives under (exclusive).
const TAB_OF = { note: 'notes', followup: 'followups', call: 'calls', email: 'emails',
                 meeting: 'meetings', task: 'tasks', system: null }

/** Build every row for a lead, newest first. Pure given its inputs. */
export function buildActivityRows({ events, meetings, tasks, emails, today }) {
  const rows = []

  for (const e of events) {
    const m = e.metadata ?? {}
    if (e.type === TIMELINE_TYPES.NOTE_ADDED) {
      rows.push({ id: 'ev' + e.id, kind: 'note', date: e.occurredAt, by: e.actor,
        description: m.body || e.detail })
    } else if (e.type === TIMELINE_TYPES.FOLLOWUP_LOGGED) {
      rows.push({ id: 'ev' + e.id, kind: m.followupType === 'Call' ? 'call' : 'followup',
        date: e.occurredAt, by: e.actor, followUp: m.nextFollowupDate || '',
        description: m.outcome || e.detail, status: m.followupType || '' })
    } else if (e.type === TIMELINE_TYPES.FOLLOWUP_SCHEDULED) {
      rows.push({ id: 'ev' + e.id, kind: m.followupType === 'Call' ? 'call' : 'followup',
        date: e.occurredAt, by: e.actor, followUp: m.scheduledDate || '',
        description: m.notes || e.detail, status: m.followupType || '' })
    } else if (e.type === TIMELINE_TYPES.LEAD_CREATED || e.type === TIMELINE_TYPES.LEAD_UPDATED
            || (LEADS_STAGE_ENABLED && e.type === TIMELINE_TYPES.LEAD_STAGE_CHANGED)) {
      rows.push({ id: 'ev' + e.id, kind: 'system', date: e.occurredAt, by: e.actor,
        description: `${e.action}${e.detail ? ` — ${e.detail}` : ''}` })
    }
    // Meeting/task/email events are skipped: the meetings, tasks and
    // email_messages rows below carry the same facts with more detail.
  }

  for (const m of meetings) {
    rows.push({ id: 'm' + m.id, kind: 'meeting',
      date: m.scheduledDate ? `${m.scheduledDate}${m.scheduledTime ? 'T' + m.scheduledTime : ''}` : m.createdAt,
      by: m.organizer, description: m.title, status: m.status, open: { type: 'meeting', id: m.id } })
  }

  for (const t of tasks) {
    const kind = t.type === 'Call' ? 'call' : t.type === 'Follow-up' ? 'followup' : 'task'
    rows.push({ id: 't' + t.id, kind, date: t.createdAt, by: t.assignee,
      followUp: t.dueDate || '', description: t.title, status: t.status,
      done: t.status === 'Completed', open: { type: 'task', id: t.id } })
  }

  for (const e of emails) {
    rows.push({ id: 'e' + e.id, kind: 'email', date: e.sentAt, by: e.fromName || e.fromEmail,
      description: e.subject || '(no subject)', status: e.status })
  }

  for (const r of rows) {
    r.tab = TAB_OF[r.kind]
    r.overdue = Boolean(r.followUp) && !r.done && day(r.followUp) < today
  }
  rows.sort((a, b) => ts(b.date) - ts(a.date))
  return rows
}

const TABS = [
  { key: 'all',       label: 'All'        },
  { key: 'notes',     label: 'Notes'      },
  { key: 'followups', label: 'Follow-ups' },
  { key: 'calls',     label: 'Calls'      },
  { key: 'emails',    label: 'Emails'     },
  { key: 'meetings',  label: 'Meetings'   },
  { key: 'tasks',     label: 'Tasks'      },
  { key: 'files',     label: 'Files'      },
]

export function LeadActivityArea({ lead, perms = {}, onEmail }) {
  const [tab, setTab]         = useState('all')
  const [composer, setComposer] = useState(null)   // 'note' | 'followup' | 'call'

  const leadId = lead?.id ?? null
  const { data: events = [] }   = useTimeline('lead', leadId)
  const { data: meetings = [] } = useLeadMeetings(leadId)
  const { data: tasks = [] }    = useLeadTasks(leadId)
  const { data: files = [] }    = useAttachments('lead', leadId)
  const { data: emails = [] }   = useSentEmails('lead', leadId)

  const { openAddModalWithPrefill: openMeeting, openDetail: openMeetingDetail } = useMeetingsStore()
  const { openAddModalWithPrefill: openTask,    openDetail: openTaskDetail }    = useTasksStore()

  const today = todayLocal()
  const rows = useMemo(
    () => buildActivityRows({ events, meetings, tasks, emails, today }),
    [events, meetings, tasks, emails, today],
  )

  if (!lead) return null

  const counts = { all: rows.length, files: files.length }
  for (const r of rows) if (r.tab) counts[r.tab] = (counts[r.tab] ?? 0) + 1

  const shown = tab === 'all' ? rows : rows.filter((r) => r.tab === tab)
  const has = (k) => shown.some((r) => r[k])
  const showBy = has('by'), showFollow = has('followUp'), showStatus = has('status')

  const label = lead.company || lead.name
  const relatedLabel = `${lead.name} — ${lead.company}`
  const canAdd = perms.canSchedule

  const openRow = (r) => {
    if (r.open?.type === 'meeting') openMeetingDetail(r.open.id)
    else if (r.open?.type === 'task') openTaskDetail(r.open.id)
  }

  const actions = [
    { key: 'note',     label: 'Add note',        icon: StickyNote, onClick: () => setComposer('note') },
    { key: 'followup', label: 'Add follow-up',   icon: Clock,      onClick: () => setComposer('followup') },
    { key: 'call',     label: 'Log call',        icon: Phone,      onClick: () => setComposer('call') },
    // step078: no email → no Send email button (filtered out below).
    { key: 'email',    label: 'Send email',      icon: Mail,       onClick: onEmail, hidden: !hasValue(lead.email),
      title: `Email ${lead.name || lead.company}` },
    { key: 'meeting',  label: 'Schedule meeting', icon: Calendar,  disabled: !canAdd,
      onClick: () => openMeeting({ relatedType: 'Lead', relatedId: lead.id, relatedLabel,
        title: `Meeting — ${lead.company}`, participants: lead.name ? [lead.name] : [] }) },
    { key: 'task',     label: 'Add task',        icon: CheckSquare, disabled: !canAdd,
      onClick: () => openTask({ relatedType: 'Lead', relatedId: lead.id, relatedLabel,
        assignee: lead.assignee }) },
  ]

  return (
    <div>
      {/* step078: tabs + action bar are ONE sticky block inside the panel's
          single scroll container. In normal flow below Details; they stick to
          the top only once Details has scrolled away. Opaque (bg-white), with a
          bottom border and a z-index above the table, so they never overlap or
          show content through them. */}
      <div className="sticky top-0 z-10 bg-white border-b border-gray-100">
      <div className="flex items-center gap-0.5 px-3 border-b border-gray-100 overflow-x-auto">
        {TABS.map((t) => {
          const active = tab === t.key
          return (
            <button key={t.key} type="button" onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 px-2 py-2 text-sm border-b-2 -mb-px whitespace-nowrap
                          transition-colors duration-120
                ${active ? 'border-teal-500 text-gray-900 font-medium'
                         : 'border-transparent text-gray-500 hover:text-gray-900'}`}>
              {t.label}
              <span className={`tnum text-xs px-1 rounded
                ${active ? 'bg-teal-500/15 text-teal-800' : 'bg-gray-100 text-gray-500'}`}>
                {counts[t.key] ?? 0}
              </span>
            </button>
          )
        })}
      </div>

      {/* Action bar */}
      <div className="flex items-center gap-1 px-3 py-1.5 overflow-x-auto bg-gray-50">
        {actions.filter((a) => !a.hidden).map(({ key, label: l, icon: Icon, onClick, disabled, title }) => (
          <button key={key} type="button" onClick={onClick} disabled={disabled} title={title ?? l}
            className="flex items-center gap-1 px-2 min-h-9 rounded-md text-xs font-medium whitespace-nowrap
                       text-gray-600 hover:text-teal-700 hover:bg-teal-50 transition-colors duration-120
                       disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-gray-600">
            <Icon size={13} /> {l}
          </button>
        ))}
      </div>
      </div>

      {/* List — scrolls with the panel body, no scroll container of its own */}
      <div>
        {composer === 'note' && (
          <div className="p-3 border-b border-gray-100">
            <NoteForm entityType="lead" entityId={lead.id} entityLabel={label}
                      onClose={() => setComposer(null)} />
          </div>
        )}
        {(composer === 'followup' || composer === 'call') && (
          <div className="p-3 border-b border-gray-100">
            <FollowUpForm entityType="lead" entityId={lead.id} entityLabel={label}
                          initialMode={composer === 'call' ? 'log' : 'schedule'}
                          initialType="Call"
                          onClose={() => setComposer(null)} />
          </div>
        )}

        {tab === 'files' ? (
          <div className="p-3"><AttachmentPanel relatedType="lead" relatedId={lead.id} compact /></div>
        ) : shown.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-8">
            {tab === 'all' ? 'No activity yet' : `No ${TABS.find((t) => t.key === tab).label.toLowerCase()} yet`}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              {/* Same header style as DataTable (Leads / Clients tables). Not
                  sticky: the tab bar above is the only sticky layer. */}
              <tr className="bg-gray-50 text-left text-gray-500">
                <th className="px-3 py-1.5 w-10 font-medium">#</th>
                <th className="px-3 py-1.5 font-medium whitespace-nowrap">Type</th>
                <th className="px-3 py-1.5 font-medium whitespace-nowrap">Date</th>
                {showBy && <th className="px-3 py-1.5 font-medium whitespace-nowrap">By</th>}
                {showFollow && <th className="px-3 py-1.5 font-medium whitespace-nowrap">Follow-up</th>}
                <th className="px-3 py-1.5 font-medium w-full">Description</th>
                {showStatus && <th className="px-3 py-1.5 font-medium whitespace-nowrap">Outcome / status</th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => {
                const k = KIND[r.kind]
                const clickable = Boolean(r.open)
                return (
                  <tr key={r.id} onClick={clickable ? () => openRow(r) : undefined}
                      className={`border-t border-gray-100 align-top
                        ${r.overdue ? 'bg-red-50' : ''}
                        ${clickable ? 'cursor-pointer hover:bg-gray-50' : ''}`}>
                    <td className="px-3 py-1.5 text-gray-400 tnum">{shown.length - i}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <span className={`badge ${k.cls}`}>{k.label}</span>
                    </td>
                    <td className="px-3 py-1.5 whitespace-nowrap text-gray-600 tnum">{day(r.date) || '—'}</td>
                    {showBy && <td className="px-3 py-1.5 whitespace-nowrap text-gray-600">{r.by || '—'}</td>}
                    {showFollow && (
                      <td className={`px-3 py-1.5 whitespace-nowrap tnum
                        ${r.overdue ? 'text-red-600 font-medium' : 'text-gray-600'}`}
                          title={r.overdue ? 'Overdue' : undefined}>
                        {r.followUp ? day(r.followUp) : '—'}
                      </td>
                    )}
                    <td className="px-3 py-1.5 text-gray-900 min-w-[12rem]">
                      <span className="line-clamp-2 whitespace-pre-wrap break-words" title={r.description}>
                        {r.description || '—'}
                      </span>
                    </td>
                    {showStatus && (
                      <td className="px-3 py-1.5 whitespace-nowrap text-gray-600">{r.status || '—'}</td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

export default LeadActivityArea
