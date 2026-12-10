// ─── LeadsTable ───────────────────────────────────────────────────────────────
//
// step041. Second consumer of the DataTable primitive. 226 lines → this.
//
// The header markup, sort chevrons, row hover, row action menu, empty state and
// footer count are the primitive's job now. What is left is what is genuinely
// about leads: which columns exist and how each cell renders.
//
// TWO THINGS HERE ARE LOAD-BEARING AND EASY TO LOSE IN A REWRITE
// ──────────────────────────────────────────────────────────────
// 1. THE INLINE STAGE DROPDOWN. This is the only real inline editing in the
//    app today and it predates DataTable's read-only stance — it is not a
//    violation of it, it is a cell that renders a control. It needs
//    stopPropagation on the wrapper, or changing a stage also opens the detail
//    panel behind the dropdown.
//
// 2. PER-ROW PERMISSIONS. Edit, Delete and Schedule are gated per lead by
//    useBatchLeadPermissions. rowActions is a function of the row, so the gate
//    survives as a filter on the returned array — an action the user cannot
//    perform is ABSENT, not disabled. A disabled item still advertises a
//    capability they do not have.
//
// BEHAVIOUR IS OTHERWISE UNCHANGED: same store actions, same delete
// confirmation, same row-click-opens-the-panel, same meeting prefill. If
// something behaves differently after this batch it is a bug in the migration,
// not a decision.

import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Tag, Eye, Pencil, Trash2, Calendar, ArrowDownUp, X } from 'lucide-react'
import { useLeadsStore, STAGE_COLORS, STAGES } from '../../stores/leadsStore.js'
import { useLeadColumnsStore } from '../../stores/leadColumnsStore.js'
import { useRowsPerPage } from '../../hooks/useUserPrefs.js'
import { useMeetingsStore }         from '../../stores/meetingsStore.js'
import { useBatchLeadPermissions }  from '../../hooks/usePermissions.js'
import { LEADS_STAGE_ENABLED } from '../../lib/leadsConfig.js'
import { LEAD_COLUMNS, leadAggregates } from '../../lib/leadColumns.jsx'
import { visibleColumns } from '../../lib/tableColumns.js'
import { DataTable } from '../ui/DataTable.jsx'
import { BulkDeleteBar } from '../ui/BulkDeleteBar.jsx'
import { BulkSetStatus } from './BulkSetStatus.jsx'
import { ListEmpty } from '../ui/ListEmpty.jsx'
import { useConfirm } from '../../hooks/useConfirm.js'
import { deleteLeadAsk } from '../../lib/confirmCore.js'
import { toast } from '../../stores/toastStore.js'
import { Select } from '../ui/Select.jsx'

export function LeadsTable() {
  const ask = useConfirm()
  const {
    getFilteredLeads, sortField, sortDir, setSort,
    deleteLead, updateStage, setLeadStatus,
  } = useLeadsStore()
  const navigate = useNavigate()

  const { openAddModalWithPrefill } = useMeetingsStore()
  const { getPermissions } = useBatchLeadPermissions()

  const leads = getFilteredLeads()
  const [bulkNote, setBulkNote] = useState(null)   // step099: result of a bulk status change

  // step096: the visible columns come from lib/leadColumns.jsx and the user's choice
  // (Columns panel). Stage is only offered while the disabled stage flag is on.
  const choice = useLeadColumnsStore((st) => st.columns)
  const rowsPagination = useRowsPerPage()   // step118: Settings → Preferences → Rows per page
  const shown = visibleColumns(choice, LEAD_COLUMNS)
  const ctx = { has: (k) => shown.some((c) => c.key === k) }
  const columns = [
    shown[0],                                       // Company is always first
    ...(LEADS_STAGE_ENABLED ? [{
      key: 'stage', label: 'Stage', icon: Tag, sortable: true, width: '9.4rem',
      render: (l) => (
        // stopPropagation on the wrapper: a click on the padding must not open the lead.
        <div onClick={(e) => e.stopPropagation()}>
          <Select value={l.stage} onChange={(e) => updateStage(l.id, e.target.value)} aria-label={`Stage for ${l.name}`}
                  size="sm" triggerClassName={`text-xs font-medium rounded-md pl-1.5 pr-5 py-0.5 border-0 outline-none cursor-pointer ${STAGE_COLORS[l.stage]?.light || 'bg-gray-100 text-gray-600'}`}>
            {STAGES.map((st) => <option key={st} value={st}>{st}</option>)}
          </Select>
        </div>
      ),
    }] : []),
    ...shown.slice(1),
  ].map((c) => ({ ...c, render: c.render && ((l) => c.render(l, ctx)) }))

  // The sort stays active even when its column is hidden: say so, never silently reset.
  const sortCol = LEAD_COLUMNS.find((c) => c.key === sortField)
  // The note is for a sort the person chose; the untouched default (last activity) is not announced.
  const sortHidden = sortCol && !shown.some((c) => c.key === sortField) && sortField !== 'lastActivity'

  return (
    <>
    {bulkNote && (
      <div role="status" className={`flex items-start gap-2 text-xs pb-1 ${bulkNote.tone === 'ok' ? 'text-teal-700' : 'text-amber-700'}`}>
        <div className="min-w-0">
          <p>{bulkNote.text}</p>
          {bulkNote.failed?.length > 0 && (
            <p className="text-gray-600 break-words">
              Not changed: {bulkNote.failed.slice(0, 10).map((f) => f.name).join(', ')}
              {bulkNote.failed.length > 10 ? ` and ${bulkNote.failed.length - 10} more` : ''}. They stay selected.
            </p>
          )}
        </div>
        <button type="button" onClick={() => setBulkNote(null)} aria-label="Dismiss" className="ml-auto text-gray-500 hover:text-gray-900"><X size={12} /></button>
      </div>
    )}
    {sortHidden && (
      <p className="flex items-center gap-1.5 text-xs text-gray-500 pb-1" role="status">
        <ArrowDownUp size={12} aria-hidden="true" /> Sorted by {sortCol.label} ({sortDir === 'asc' ? 'ascending' : 'descending'}) — that column is hidden.
      </p>
    )}
    <DataTable
      pagination={rowsPagination}
      columns={columns}
      rows={leads}
      isLoading={false}
      selectable
      selectionBar={({ rows, clear, keepOnly }) => (
        <BulkDeleteBar module="leads" rows={rows} clear={clear} canDeleteRow={(l) => getPermissions(l).canDelete}
          extra={<BulkSetStatus rows={rows} clear={clear} keepOnly={keepOnly} canEditRow={(l) => getPermissions(l).canEdit} onNote={setBulkNote} />} />
      )}
      sort={{ field: sortField, dir: sortDir }}
      onSort={setSort}
      onRowClick={(l) => navigate(`/leads/${l.id}`)}
      rowActions={(l) => {
        const perms = getPermissions(l)
        return [
          { label: 'Open', icon: Eye, onClick: () => navigate(`/leads/${l.id}`) },
          perms.canEdit && {
            label: 'Edit', icon: Pencil, onClick: () => navigate(`/leads/${l.id}/edit`),
          },
          perms.canSchedule && {
            label: 'Schedule meeting',
            icon: Calendar,
            onClick: () => openAddModalWithPrefill({
              relatedType:  'Lead',
              relatedId:    l.id,
              relatedLabel: `${l.name} — ${l.company}`,
              title:        `Meeting — ${l.company}`,
              // step116: the lead is invited only if we have their email; a name alone cannot receive an invitation.
              attendees:    l.email ? [{ kind: 'external', email: l.email, name: l.name || '' }] : [],
            }),
          },
          perms.canDelete && {
            label: 'Delete',
            icon: Trash2,
            danger: true,
            onClick: async () => {
              const a = await ask(deleteLeadAsk(l.name))
              if (a === 'alt') { setLeadStatus(l.id, 'lost', { lostReason: null, lostReasonNote: null }); return }
              if (a) deleteLead(l.id).then((r) => { if (r && !r.ok) toast.error(`The lead was not deleted: ${r.message}`) })
            },
          },
        ].filter(Boolean)
      }}
      aggregates={leadAggregates(leads, shown.map((c) => c.key), { stageEnabled: LEADS_STAGE_ENABLED })}
      empty={{ node: <ListEmpty module="leads" /> }}
    />
    </>
  )
}

export default LeadsTable
