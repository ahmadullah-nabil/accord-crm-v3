// ─── LeadHistory ──────────────────────────────────────────────────────────────
//
// step079. Tabs (History · Calls · Meetings · Emails · Notes · Files-if-any) and
// ONE full-width table: #, Type, Date, By, Follow-up, Description, Outcome and a
// row-actions column. Columns nobody has data for are hidden. Rows come from
// lib/leadActivity.js buildHistoryRows (already newest first).
//
// ROW ACTIONS ARE ONLY WHERE THEY CAN WORK. Tasks and real meetings have update
// and delete paths (and permission helpers), so their rows get Edit / Delete.
// Activity entries (notes, calls, visits, emails, system updates) do not: the
// activities table is append-only by design — there is no UPDATE or DELETE
// policy (013_activities_rls.sql) and this step does not change RLS — so those
// rows show no edit/delete icons.
//
// The tab strip is sticky inside the page's single scroll container, opaque,
// with a bottom border, so it never overlaps rows.

import React, { useState } from 'react'
import { Pencil, Trash2, Paperclip, StickyNote, Phone, Calendar, Mail, MapPin,
         Clock, CheckSquare, Activity } from 'lucide-react'
import { AttachmentPanel } from '../attachments/AttachmentPanel.jsx'
import { useTasksStore } from '../../stores/tasksStore.js'
import { useMeetingsStore } from '../../stores/meetingsStore.js'
import { useDeleteTask } from '../../hooks/useTasks.js'
import { useConfirm } from '../../hooks/useConfirm.js'
import { useDeleteMeeting } from '../../hooks/useMeetings.js'
import { useBatchTaskPermissions, useBatchMeetingPermissions } from '../../hooks/usePermissions.js'
import { rowsForTab, tabCounts, visibleColumns, formatShortDate, KIND_LABEL } from '../../lib/leadActivity.js'

// step115b: the old per-type colours (amber / purple / blue / teal / emerald / orange) collapsed under the blue/purple -> teal/grey
// remap (call = task = update, meeting = email). Every kind is now the same grey text chip: the WORD says the type.
const KIND_STYLE = {
  note:     { icon: StickyNote,  cls: 'bg-chip-grey-bg text-chip-grey' },
  call:     { icon: Phone,       cls: 'bg-chip-grey-bg text-chip-grey' },
  meeting:  { icon: Calendar,    cls: 'bg-chip-grey-bg text-chip-grey' },
  email:    { icon: Mail,        cls: 'bg-chip-grey-bg text-chip-grey' },
  visit:    { icon: MapPin,      cls: 'bg-chip-grey-bg text-chip-grey' },
  followup: { icon: Clock,       cls: 'bg-chip-grey-bg text-chip-grey' },
  task:     { icon: CheckSquare, cls: 'bg-chip-grey-bg text-chip-grey' },
  system:   { icon: Activity,    cls: 'bg-chip-grey-bg text-chip-grey' },
}

const TABS = [
  { key: 'history',  label: 'History'  },
  { key: 'calls',    label: 'Calls'    },
  { key: 'meetings', label: 'Meetings' },
  { key: 'emails',   label: 'Emails'   },
  { key: 'notes',    label: 'Notes'    },
]

function Description({ row }) {
  const [open, setOpen] = useState(false)
  const text = row.description || ''
  const long = text.length > 180 || text.split('\n').length > 3
  return (
    <div className="min-w-0">
      <p className={`whitespace-pre-wrap break-words ${open ? '' : 'line-clamp-3'} ${row.system ? 'text-gray-400' : 'text-gray-900'}`}>
        {text || '—'}
      </p>
      {long && (
        <button type="button" onClick={() => setOpen((o) => !o)} className="text-sm text-teal-700 hover:underline">
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
      {row.files?.length > 0 && (
        <p className="text-sm text-gray-500 flex items-center gap-1 mt-0.5">
          <Paperclip size={12} className="flex-shrink-0" />
          <span className="truncate">{row.files.join(', ')}</span>
        </p>
      )}
    </div>
  )
}

// step085: shared with the client page. Defaults keep the lead page exactly as it
// was; the client page passes recordId / relatedType / noun, and canAdd={false}
// where an entry could not be read back (see ClientRecordPage).
export function LeadHistory({
  lead, rows, fileCount, hideSystem, onToggleSystem, highlightId,
  recordId = lead?.id, relatedType = 'lead', noun = 'lead',
}) {
  const [tab, setTab] = useState('history')
  const ask = useConfirm()
  const openTask    = useTasksStore((s) => s.openEditModal)
  const openMeeting = useMeetingsStore((s) => s.openEditModal)
  const deleteTask    = useDeleteTask()
  const deleteMeeting = useDeleteMeeting()
  const taskPerms     = useBatchTaskPermissions()
  const meetingPerms  = useBatchMeetingPermissions()

  const counts = tabCounts(rows, hideSystem)
  const tabs = [...TABS, ...(fileCount > 0 ? [{ key: 'files', label: 'Files' }] : [])]
  const current = tabs.some((t) => t.key === tab) ? tab : 'history'
  const shown = current === 'files' ? [] : rowsForTab(rows, current, hideSystem)
  const cols = visibleColumns(shown)
  const hasSystem = rows.some((r) => r.system)

  const permsFor = (r) => {
    if (r.source?.type === 'task')    return { edit: taskPerms.canEditRecord(r.raw), del: taskPerms.canDeleteRecord(r.raw) }
    if (r.source?.type === 'meeting') return { edit: meetingPerms.canEditRecord(r.raw), del: meetingPerms.canDeleteRecord(r.raw) }
    return null
  }
  const edit = (r) => (r.source.type === 'task' ? openTask(r.source.id) : openMeeting(r.source.id))
  const remove = async (r) => {
    if (!(await ask({ title: `Delete this ${r.source.type}?`, body: r.source.type === 'task' ? 'The task is removed.' : 'The meeting is removed.', confirmLabel: `Delete ${r.source.type}`, cancelLabel: `Keep ${r.source.type}` }))) return
    if (r.source.type === 'task') deleteTask.mutate(r.source.id)
    else deleteMeeting.mutate(r.source.id)
  }

  return (
    <div>
      {/* Tabs — sticky, opaque */}
      <div className="sticky top-0 z-10 bg-white border-b border-gray-200 px-4 flex items-center gap-1 overflow-x-auto">
        <div role="tablist" className="flex items-center gap-0.5">
          {tabs.map((t) => {
            const active = current === t.key
            const n = t.key === 'files' ? fileCount : counts[t.key]
            return (
              <button key={t.key} type="button" role="tab" aria-selected={active} onClick={() => setTab(t.key)}
                className={`flex items-center gap-1.5 px-2.5 py-2.5 text-sm border-b-2 -mb-px whitespace-nowrap
                            transition-colors duration-120
                  ${active ? 'border-teal-500 text-gray-900 font-medium'
                           : 'border-transparent text-gray-500 hover:text-gray-900'}`}>
                {t.label}
                {n > 0 && (
                  <span className={`tnum text-xs px-1 rounded ${active ? 'bg-teal-500/15 text-teal-800' : 'bg-gray-100 text-gray-500'}`}>{n}</span>
                )}
              </button>
            )
          })}
        </div>
        {hasSystem && current !== 'files' && (
          <label className="ml-auto flex items-center gap-1.5 text-sm text-gray-500 whitespace-nowrap cursor-pointer pl-3">
            <input type="checkbox" checked={hideSystem} onChange={(e) => onToggleSystem(e.target.checked)} />
            Hide system updates
          </label>
        )}
      </div>

      {current === 'files' ? (
        <div className="p-4"><AttachmentPanel relatedType={relatedType} relatedId={recordId} compact /></div>
      ) : shown.length === 0 ? (
        <div className="py-12 px-4 text-center">
          {/* step091: "Add activity" lives once, in the page header. */}
          <p className="text-sm text-gray-500">
            {current === 'history' ? `Nothing has happened with this ${noun} yet.` : `No ${TABS.find((t) => t.key === current).label.toLowerCase()} yet.`}
          </p>
        </div>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 text-left text-gray-500">
              <th className="px-3 py-1.5 w-10 font-medium">#</th>
              <th className="px-3 py-1.5 font-medium whitespace-nowrap">Type</th>
              <th className="px-3 py-1.5 font-medium whitespace-nowrap">Date</th>
              {cols.by && <th className="px-3 py-1.5 font-medium whitespace-nowrap">By</th>}
              {cols.followUp && <th className="px-3 py-1.5 font-medium whitespace-nowrap">Follow-up</th>}
              <th className="px-3 py-1.5 font-medium w-full">Description</th>
              {cols.outcome && <th className="px-3 py-1.5 font-medium whitespace-nowrap">Outcome</th>}
              <th className="px-3 py-1.5 w-20"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => {
              const k = KIND_STYLE[r.kind]
              const KIcon = k.icon
              const p = permsFor(r)
              return (
                <tr key={r.id} tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter' && p?.edit) edit(r) }}
                    className={`group border-t border-gray-100 align-top transition-colors duration-500
                      ${r.id === highlightId ? 'bg-teal-50' : r.overdue ? 'bg-red-50' : ''}
                      ${r.system ? 'text-gray-400' : ''}`}>
                  <td className="px-3 py-2 text-gray-400 tnum">{shown.length - i}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className={`badge ${k.cls}`}><KIcon size={12} /> {KIND_LABEL[r.kind]}</span>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className={`tnum ${r.system ? '' : 'text-gray-900'}`}>{formatShortDate(r.day) || '—'}</span>
                    {r.time && <span className="block text-xs text-gray-400 tnum">{r.time}</span>}
                  </td>
                  {cols.by && <td className="px-3 py-2 whitespace-nowrap text-gray-600">{r.by || ''}</td>}
                  {cols.followUp && (
                    <td className={`px-3 py-2 whitespace-nowrap tnum ${r.overdue ? 'text-red-600 font-medium' : 'text-gray-600'}`}>
                      {r.followUp ? formatShortDate(r.followUp) : ''}
                      {r.overdue && <span className="block text-xs font-semibold">Overdue</span>}
                    </td>
                  )}
                  <td className="px-3 py-2 min-w-[14rem]"><Description row={r} /></td>
                  {cols.outcome && <td className="px-3 py-2 text-gray-600 min-w-[8rem] break-words">{r.outcome}</td>}
                  <td className="px-3 py-2 whitespace-nowrap text-right">
                    {p && (
                      <span className="inline-flex gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100
                                       [@media(hover:none)]:opacity-100 transition-opacity duration-120">
                        {p.edit && (
                          <button type="button" onClick={() => edit(r)} aria-label={`Edit ${r.source.type}`} title="Edit"
                                  className="p-1.5 rounded-md text-gray-400 hover:text-teal-600 hover:bg-teal-50"><Pencil size={14} /></button>
                        )}
                        {p.del && (
                          <button type="button" onClick={() => remove(r)} aria-label={`Delete ${r.source.type}`} title="Delete"
                                  className="p-1.5 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50"><Trash2 size={14} /></button>
                        )}
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}

export default LeadHistory
