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

import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Tag, DollarSign, Flag, Radio, User, Clock,
         Eye, Pencil, Trash2, Calendar , Building2, RefreshCw} from 'lucide-react'
import { useLeadsStore, STAGE_COLORS, PRIORITY_COLORS, STAGES } from '../../stores/leadsStore.js'
import { useMeetingsStore }         from '../../stores/meetingsStore.js'
import { useBatchLeadPermissions }  from '../../hooks/usePermissions.js'
import { Avatar }    from '../ui/Avatar.jsx'
import { sourceText } from '../../lib/leadValue.js'
import { LEADS_STAGE_ENABLED } from '../../lib/leadsConfig.js'
import { shortMoney } from '../../lib/money.js'
import { DataTable } from '../ui/DataTable.jsx'
import { ListEmpty } from '../ui/ListEmpty.jsx'

// step090 (B10): the one shared short-money formatter (lib/money.js). It used to round
// 1,500 to "৳2K"; it now keeps one decimal where it matters and drops a trailing .0.
const fmt = shortMoney

export function LeadsTable() {
  const {
    getFilteredLeads, sortField, sortDir, setSort,
    openEditModal, openAddModal, deleteLead, updateStage,
  } = useLeadsStore()
  const navigate = useNavigate()

  const { openAddModalWithPrefill } = useMeetingsStore()
  const { getPermissions } = useBatchLeadPermissions()

  const leads = getFilteredLeads()

  const columns = [
    {
      // step067 — COMPANY IS THE PRIMARY TEXT, the person is secondary.
      //
      // This is a B2B pipeline: the deal is with Fiftytwo Digital Ltd, and
      // Mr. Khan is who you happen to speak to there. Scanning the list for a
      // company you recognise is the actual task, and it was the grey text.
      //
      // The sort key moved with it. A column whose bold text is the company
      // but which sorts by contact name is worse than either arrangement on
      // its own — you click the header, the order changes, and nothing you can
      // see explains why. `key` drives both, so they cannot drift apart.
      //
      // The Avatar is seeded from the company too, so its initials match the
      // bold text rather than quietly disagreeing with it. Falls back to the
      // person's name for a lead with no company yet.
      key: 'company',
      label: 'Company',
      icon: Building2,
      sortable: true,
      width: '260px',
      // step076 — the person goes on a SECOND LINE under the company (muted,
      // smaller), with the designation after a middle dot. Truncated to one
      // line so the column does not grow and the row stays two lines high.
      render: (l) => {
        // No company yet: the person becomes the primary label.
        const primary = l.company || l.name
        const sub = [l.company ? l.name : '', l.designation].filter(Boolean).join(' · ')
        return (
          <div className="flex items-center gap-2 min-w-0">
            <Avatar name={l.company || l.name} size="xs" />
            <div className="min-w-0 leading-tight">
              <p className="font-medium text-gray-900 truncate">
                {primary || <span className="text-gray-400 italic">Unnamed lead</span>}
              </p>
              {sub && <p className="text-xs text-gray-500 truncate" title={sub}>{sub}</p>}
            </div>
          </div>
        )
      },
    },
    ...(LEADS_STAGE_ENABLED ? [
    {
      key: 'stage',
      label: 'Stage',
      icon: Tag,
      sortable: true,
      width: '150px',
      render: (l) => (
        // stopPropagation on the wrapper, not the select: a click that lands on
        // the padding around the control would otherwise reach the row and open
        // the panel.
        <div onClick={(e) => e.stopPropagation()}>
          <select
            value={l.stage}
            onChange={(e) => updateStage(l.id, e.target.value)}
            aria-label={`Stage for ${l.name}`}
            className={`text-xs font-medium rounded-md px-1.5 py-0.5 border-0 outline-none
                        cursor-pointer ${STAGE_COLORS[l.stage]?.light || 'bg-gray-100 text-gray-600'}`}
          >
            {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      ),
    },
    ] : []),
    {
      // step075 — the single Est. value column became two: what is paid once,
      // and what is paid on a schedule. Est. value (OTC + 12 × MMC / OTC + AMC)
      // is still on the panel, record page and Kanban. A legacy lead with only a
      // stored value has neither, so both cells show a dash rather than an
      // invented number.
      key: 'otc',
      label: 'One-time cost',
      icon: DollarSign,
      sortable: true,
      align: 'right',
      width: '120px',
      render: (l) => l.otc > 0
        ? <span className="font-medium text-gray-800 tnum whitespace-nowrap"
                title={`৳${Number(l.otc).toLocaleString('en-BD')}`}>{fmt(l.otc)}</span>
        : <span className="text-gray-300">—</span>,
    },
    {
      key: 'recurring',   // sorts on the annualised recurring amount (see leadsStore)
      label: 'MMC / AMC',
      icon: RefreshCw,
      sortable: true,
      align: 'right',
      width: '140px',
      render: (l) => {
        const isAmc  = l.recurringType === 'amc'
        const amount = isAmc ? l.amc : l.mmc
        if (!(amount > 0)) return <span className="text-gray-300">—</span>
        return (
          <span className="whitespace-nowrap tnum"
                title={`৳${Number(amount).toLocaleString('en-BD')} ${isAmc ? 'per year' : 'per month'}`}>
            <span className="font-medium text-gray-800">{fmt(amount)}</span>
            <span className="text-xs text-gray-500">{isAmc ? '/yr' : '/mo'}</span>
            <span className="ml-1 text-xs text-gray-400">{isAmc ? 'AMC' : 'MMC'}</span>
          </span>
        )
      },
    },
    {
      key: 'priority',
      label: 'Priority',
      icon: Flag,
      width: '110px',
      render: (l) => (
        <span className={`badge ${PRIORITY_COLORS[l.priority] || 'bg-gray-100 text-gray-600'}`}>
          {l.priority}
        </span>
      ),
    },
    {
      key: 'source',
      label: 'Source',
      icon: Radio,
      width: '120px',
      // step091 (B6): one line with an ellipsis; the full text is the tooltip, so a long
      // "Other: …" never makes a row taller.
      render: (l) => {
        const s = sourceText(l)
        return s ? <span className="block truncate max-w-40" title={s}>{s}</span> : <span className="text-gray-300">—</span>
      },
    },
    {
      key: 'assignee',
      label: 'Assignee',
      icon: User,
      width: '150px',
      // The old cell did `lead.assignee.split(' ')[0]` with no guard, which
      // throws on an unassigned lead. Assignee is nullable — leads store a NAME
      // and there is nothing requiring one.
      render: (l) => (
        l.assignee
          ? (
            <div className="flex items-center gap-1.5">
              <Avatar name={l.assignee} size="xs" />
              <span className="truncate">{l.assignee}</span>
            </div>
          )
          : <span className="text-gray-300">Unassigned</span>
      ),
    },
    {
      key: 'lastActivity',
      label: 'Last activity',
      icon: Clock,
      sortable: true,
      width: '130px',
      render: (l) => <span className="text-gray-500">{l.lastActivity}</span>,
    },
  ]

  // Footer totals. Monthly (MMC) and annual (AMC) are never added together.
  const sumOf = (f) => leads.reduce((t, l) => t + f(l), 0)
  const totalOtc = sumOf((l) => Number(l.otc) || 0)
  const totalMmc = sumOf((l) => (l.recurringType === 'amc' ? 0 : Number(l.mmc) || 0))
  const totalAmc = sumOf((l) => (l.recurringType === 'amc' ? Number(l.amc) || 0 : 0))
  const won      = leads.filter((l) => l.stage === 'Won').length

  return (
    <DataTable
      columns={columns}
      rows={leads}
      isLoading={false}
      selectable
      sort={{ field: sortField, dir: sortDir }}
      onSort={setSort}
      onRowClick={(l) => navigate(`/leads/${l.id}`)}
      onAddNew={openAddModal}
      rowActions={(l) => {
        const perms = getPermissions(l)
        return [
          { label: 'Open', icon: Eye, onClick: () => navigate(`/leads/${l.id}`) },
          perms.canEdit && {
            label: 'Edit', icon: Pencil, onClick: () => openEditModal(l.id),
          },
          perms.canSchedule && {
            label: 'Schedule meeting',
            icon: Calendar,
            onClick: () => openAddModalWithPrefill({
              relatedType:  'Lead',
              relatedId:    l.id,
              relatedLabel: `${l.name} — ${l.company}`,
              title:        `Meeting — ${l.company}`,
              participants: l.name ? [l.name] : [],
            }),
          },
          perms.canDelete && {
            label: 'Delete',
            icon: Trash2,
            danger: true,
            onClick: () => {
              if (confirm(`Delete lead "${l.name}"?`)) deleteLead(l.id)
            },
          },
        ].filter(Boolean)
      }}
      aggregates={[
        { label: 'Leads',    value: leads.length },
        { label: 'Total OTC', value: fmt(totalOtc) },
        { label: 'Total MMC', value: `${fmt(totalMmc)}/mo` },
        ...(totalAmc > 0 ? [{ label: 'Total AMC', value: `${fmt(totalAmc)}/yr` }] : []),
        ...(LEADS_STAGE_ENABLED ? [{ label: 'Won', value: won }] : []),
      ]}
      empty={{ node: <ListEmpty module="leads" /> }}
    />
  )
}

export default LeadsTable
