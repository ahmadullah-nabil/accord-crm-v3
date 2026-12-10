// ─── lib/leadColumns.jsx ──────────────────────────────────────────────────────
// step096. THE list of Leads table columns, each defined once. The table, the
// footer totals and the toolbar's Columns panel read this. To add a column: add
// ONE entry. A saved choice with no entry for it just gets its `defaultOn`.
//
// Entry: key (also the sort key when `sortable`) · label · icon · defaultOn ·
// alwaysOn · width (rem) · align · sortable · interactive (cell holds a button or
// link, so a click on it must not open the lead) · render(lead, ctx).
// `ctx` = { has: (key) => boolean } so the Company sub-line can drop what has its
// own column. DEFAULT set (step105): Company, One-time cost, MMC / AMC, Source, Priority.
// Everything else is in the Columns panel, off by default. Bump LEAD_COLUMNS_VERSION when
// the default set changes on purpose: a saved choice of an older version is dropped once.
// Stage is not here on purpose (it is behind the disabled LEADS_STAGE_ENABLED flag).
//
// NOT here: "Next follow-up". A lead holds no follow-up date; tasks link to it only
// through the tasks table, which would need an extra query per list. Skipped.
import React from 'react'
import { Building2, User, Clock } from 'lucide-react'
import { Avatar } from '../components/ui/Avatar.jsx'
import { CopyText } from '../components/ui/CopyText.jsx'
import { LeadStatusChip } from '../components/leads/LeadStatus.jsx'
import { statusOf } from './leadStatus.js'
import { PRIORITY_COLORS } from '../stores/leadsStore.js'
import { sourceText } from './leadValue.js'
import { shortMoney } from './money.js'
import { formatDisplayDate } from './dateInput.js'

const fmt = shortMoney
const dash = <span className="text-faint">—</span>
const clip = (text, width) => text
  ? <span className="block truncate" style={{ maxWidth: width }} title={text}>{text}</span> : null

export const LEAD_COLUMNS_PREFIX = 'accord.leads.columns'
export const LEAD_COLUMNS_VERSION = 2   // step105: 1 = choices saved before the new default

export const LEAD_COLUMNS = [
  {
    key: 'company', label: 'Company', icon: Building2, defaultOn: true, alwaysOn: true, sortable: true, width: '36%',
    // Company is the primary text; the person goes on a muted second line with the
    // designation — unless Contact / Designation have their own column.
    render: (l, ctx) => {
      const primary = l.company || l.name
      const sub = [l.company && !ctx.has('name') ? l.name : '', ctx.has('designation') ? '' : l.designation].filter(Boolean).join(' · ')
      return (
        <div className="flex items-center gap-3 min-w-0">
          <Avatar name={l.company || l.name} size="row" tinted photo={false} />
          <div className="min-w-0">
            <p className="font-semibold text-gray-900 truncate">
              {primary || <span className="text-gray-400 italic">Unnamed lead</span>}
            </p>
            {sub && <p className="text-ds-12.5 text-gray-500 truncate" title={sub}>{sub}</p>}
          </div>
        </div>
      )
    },
  },
  { key: 'name', label: 'Contact', defaultOn: false, sortable: true, width: '11rem', render: (l) => clip(l.name, '11rem') },
  { key: 'designation', label: 'Designation', defaultOn: false, sortable: true, width: '10rem', render: (l) => clip(l.designation, '10rem') },
  {
    key: 'phone', label: 'Phone', defaultOn: false, width: '9.5rem', interactive: true,
    render: (l) => l.phone ? <CopyText text={l.phone} oneLine className="text-gray-700 tnum" /> : null,
  },
  { key: 'email', label: 'Email', defaultOn: false, sortable: true, width: '13rem', render: (l) => clip(l.email, '13rem') },
  {
    key: 'headcount', label: 'Headcount', defaultOn: false, sortable: true, align: 'right', width: '6.5rem',
    // plain number, empty when blank (step101)
    render: (l) => l.headcount === null || l.headcount === undefined || l.headcount === ''
      ? null : <span className="tnum whitespace-nowrap">{Number(l.headcount).toLocaleString('en-US')}</span>,
  },
  // step099: Lead Status chip. Off by default so the default table is unchanged.
  { key: 'status', label: 'Status', defaultOn: false, sortable: true, width: '8.5rem',
    render: (l) => <LeadStatusChip status={statusOf(l)} /> },
  {
    key: 'otc', label: 'One time', defaultOn: true, sortable: true, align: 'right', width: '15%',
    render: (l) => l.otc > 0
      ? <span className="font-medium text-gray-900 tnum whitespace-nowrap" title={`৳${Number(l.otc).toLocaleString('en-BD')}`}>{fmt(l.otc)}</span>
      : dash,
  },
  {
    key: 'recurring', label: 'MMC / AMC', defaultOn: true, sortable: true, align: 'right', width: '18%',
    // sorts on the annualised recurring amount (see leadsStore)
    render: (l) => {
      const isAmc = l.recurringType === 'amc'
      const amount = isAmc ? l.amc : l.mmc
      if (!(amount > 0)) return dash
      return (
        <span className="whitespace-nowrap tnum" title={`৳${Number(amount).toLocaleString('en-BD')} ${isAmc ? 'per year' : 'per month'}`}>
          <span className="font-medium">{fmt(amount)}{isAmc ? '/yr' : '/mo'} {isAmc ? 'AMC' : 'MMC'}</span>
        </span>
      )
    },
  },
  {
    key: 'source', label: 'Source', defaultOn: true, width: '24%', cellStyle: { paddingLeft: 24 },
    // One line with an ellipsis; the full text (with "Other: …") is the tooltip.
    render: (l) => {
      const s = sourceText(l)
      return s ? <span className="block truncate max-w-40" title={s}>{s}</span> : dash
    },
  },
  {
    key: 'priority', label: 'Priority', defaultOn: true, width: '15%',
    render: (l) => <span className={`badge ${PRIORITY_COLORS[l.priority] || 'bg-gray-100 text-gray-600'}`}>{l.priority}</span>,
  },
  { key: 'proposalSentDate', label: 'Proposal date', defaultOn: false, width: '8rem',
    render: (l) => l.proposalSentDate ? <span className="text-gray-700 whitespace-nowrap">{formatDisplayDate(l.proposalSentDate) || l.proposalSentDate}</span> : dash },
  {
    key: 'modules', label: 'Modules', defaultOn: false, width: '12rem',
    render: (l) => clip(Array.isArray(l.modules) ? l.modules.join(', ') : '', '12rem'),
  },
  { key: 'scopeOfCustomization', label: 'Scope of Customization', defaultOn: false, width: '14rem', render: (l) => clip(l.scopeOfCustomization, '14rem') },
  {
    key: 'assignee', label: 'Assignee', icon: User, defaultOn: false, width: '9.4rem',
    // Nullable: leads store a NAME and nothing requires one.
    render: (l) => l.assignee
      ? <div className="flex items-center gap-1.5"><Avatar name={l.assignee} size="xs" /><span className="truncate">{l.assignee}</span></div>
      : <span className="text-gray-300">Unassigned</span>,
  },
  { key: 'createdAt', label: 'Created', defaultOn: false, sortable: true, width: '7.5rem',
    render: (l) => <span className="text-gray-500 whitespace-nowrap">{formatDisplayDate(l.createdAt) || l.createdAt || ''}</span> },
  { key: 'lastActivity', label: 'Last activity', icon: Clock, defaultOn: false, sortable: true, width: '8.1rem',
    render: (l) => <span className="text-gray-500">{l.lastActivity}</span> },
]

/** Footer strip. A total shows only while its column is visible; hiding it leaves no gap.
 *  Monthly (MMC) and annual (AMC) are never added together. `won` only with stages on. */
export function leadAggregates(leads, visibleKeys, { fmt: f = fmt, stageEnabled = false } = {}) {
  const has = (k) => visibleKeys.includes(k)
  const sum = (fn) => leads.reduce((t, l) => t + fn(l), 0)
  const out = [{ label: 'Leads', value: leads.length }]
  if (has('otc')) out.push({ label: 'Total OTC', value: f(sum((l) => Number(l.otc) || 0)) })
  if (has('recurring')) {
    out.push({ label: 'Total MMC', value: `${f(sum((l) => (l.recurringType === 'amc' ? 0 : Number(l.mmc) || 0)))}/mo` })
    const amc = sum((l) => (l.recurringType === 'amc' ? Number(l.amc) || 0 : 0))
    if (amc > 0) out.push({ label: 'Total AMC', value: `${f(amc)}/yr` })
  }
  if (stageEnabled) out.push({ label: 'Won', value: leads.filter((l) => l.stage === 'Won').length })
  return out
}
