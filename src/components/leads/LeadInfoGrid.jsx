// ─── LeadInfoGrid ─────────────────────────────────────────────────────────────
//
// step078 (reworks step076). The Details block at the top of the lead view.
//
//   • ONLY FILLED FIELDS are rendered (lib/hasValue.js). No dashes, no "Not
//     specified": a lead with no email has no Email cell at all. 0 counts as
//     empty for money. A section with no cells loses its label too.
//   • Cells flow left to right in 2 columns (3 on the record page); Modules,
//     Scope and Notes are full-width and appear only when present. There are no
//     holes because cells have no background fill to show through.
//   • NATURAL HEIGHT. There is no max-height and no overflow here. The block was
//     a capped (28vh) scroll box nested in the panel; it clipped its last rows
//     and fought the tab strip. Scrolling is owned by LeadWorkspace's single
//     body container. Collapse state is local to the user (localStorage).

import React, { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useAuthStore } from '../../stores/authStore.js'
import { splitModules } from '../../lib/modules.js'
import { sourceText } from '../../lib/leadValue.js'
import { hasValue, hasAmount } from '../../lib/hasValue.js'
import { PRIORITY_COLORS } from '../../stores/leadsStore.js'

const money = (n) => `৳${Number(n).toLocaleString('en-BD')}`

function Cell({ label, children, full }) {
  return (
    <div className={`px-1 py-1 min-w-0 flex items-baseline gap-2 ${full ? 'col-span-full' : ''}`}>
      <span className="text-xs text-gray-500 flex-shrink-0 w-[6rem]">{label}</span>
      <span className="text-sm font-medium text-gray-900 min-w-0 flex-1 break-words">{children}</span>
    </div>
  )
}

function Section({ label, columns, children }) {
  const cells = React.Children.toArray(children).filter(Boolean)
  if (cells.length === 0) return null
  return (
    <div className="pt-2 first:pt-0">
      <p className="text-xs font-medium text-gray-500 mb-0.5">{label}</p>
      <div className={`grid gap-x-4 ${columns === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>{cells}</div>
    </div>
  )
}

function useCollapsed() {
  const userId = useAuthStore((s) => s.user?.id) ?? 'anon'
  const key = `accord.leadInfo.collapsed.${userId}`
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(key) === '1' } catch { return false }
  })
  useEffect(() => {
    try { localStorage.setItem(key, collapsed ? '1' : '0') } catch { /* private mode */ }
  }, [key, collapsed])
  return [collapsed, setCollapsed]
}

export function LeadInfoGrid({ lead, columns = 2 }) {
  const [collapsed, setCollapsed] = useCollapsed()
  const [open, setOpen] = useState({ scope: false, notes: false })
  if (!lead) return null

  const isAmc = lead.recurringType === 'amc'
  const recurringAmount = isAmc ? lead.amc : lead.mmc
  const { known, custom } = splitModules(lead.modules ?? [])
  const hasModules = known.length + custom.length > 0
  const src = sourceText(lead)
  const tags = (lead.tags ?? []).filter(hasValue)
  const long = (s) => s.length > 140 || s.split('\n').length > 2

  const Long = ({ k, label, text }) => (
    <Cell label={label} full>
      <span className={`font-normal whitespace-pre-wrap break-words block ${open[k] ? '' : 'line-clamp-2'}`}>{text}</span>
      {long(text) && (
        <button type="button" onClick={() => setOpen((o) => ({ ...o, [k]: !o[k] }))}
                className="text-xs font-normal text-teal-700 hover:underline">
          {open[k] ? 'Show less' : 'Show more'}
        </button>
      )}
    </Cell>
  )

  const contact = [
    hasValue(lead.name) && <Cell key="n" label="Person">{lead.name}</Cell>,
    hasValue(lead.designation) && <Cell key="d" label="Designation">{lead.designation}</Cell>,
    hasValue(lead.company) && <Cell key="c" label="Company">{lead.company}</Cell>,
    hasAmount(lead.headcount) && <Cell key="h" label="Headcount"><span className="tnum">{Number(lead.headcount).toLocaleString('en-BD')}</span></Cell>,
    hasValue(lead.email) && (
      <Cell key="e" label="Email">
        <a href={`mailto:${lead.email}`} className="text-teal-700 hover:underline">{lead.email}</a>
      </Cell>
    ),
    hasValue(lead.phone) && (
      <Cell key="p" label="Phone">
        <a href={`tel:${lead.phone}`} className="text-teal-700 hover:underline">{lead.phone}</a>
      </Cell>
    ),
  ]

  const deal = [
    hasAmount(lead.otc) && <Cell key="o" label="One-time cost"><span className="tnum">{money(lead.otc)}</span></Cell>,
    hasAmount(recurringAmount) && (
      <Cell key="r" label={isAmc ? 'AMC (annual)' : 'MMC (monthly)'}>
        <span className="tnum">{money(recurringAmount)} /{isAmc ? 'yr' : 'mo'}</span>
      </Cell>
    ),
    hasAmount(lead.value) && <Cell key="v" label="Est. value"><span className="tnum">{money(lead.value)}</span></Cell>,
    hasModules && (
      <Cell key="m" label="Modules" full>
        <span className="flex flex-wrap gap-1 min-w-0">
          {known.map((m) => <span key={m} className="badge bg-gray-100 text-gray-700">{m}</span>)}
          {custom.map((m) => (
            <span key={m} title="Not a standard module"
                  className="badge border border-dashed border-gray-300 text-gray-500">{m}</span>
          ))}
        </span>
      </Cell>
    ),
    hasValue(lead.scopeOfCustomization) && <Long key="s" k="scope" label="Scope" text={lead.scopeOfCustomization.trim()} />,
  ]

  const ownership = [
    hasValue(lead.assignee) && <Cell key="a" label="Assignee">{lead.assignee}</Cell>,
    hasValue(lead.priority) && (
      <Cell key="pr" label="Priority">
        <span className={`badge ${PRIORITY_COLORS[lead.priority] || 'bg-gray-100 text-gray-600'}`}>{lead.priority}</span>
      </Cell>
    ),
    hasValue(src) && <Cell key="so" label="Source">{src}</Cell>,
    hasValue(lead.createdAt) && <Cell key="cr" label="Created"><span className="tnum">{lead.createdAt}</span></Cell>,
    hasValue(lead.lastActivity) && <Cell key="la" label="Last activity"><span className="tnum">{lead.lastActivity}</span></Cell>,
    tags.length > 0 && (
      <Cell key="t" label="Tags" full>
        <span className="flex flex-wrap gap-1">
          {tags.map((t) => <span key={t} className="badge bg-gray-100 text-gray-700">{t}</span>)}
        </span>
      </Cell>
    ),
    hasValue(lead.notes) && <Long key="no" k="notes" label="Notes" text={lead.notes.trim()} />,
  ]

  return (
    <div className="border-b border-gray-100">
      <button type="button" onClick={() => setCollapsed((c) => !c)}
        className="w-full flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-gray-500
                   hover:text-gray-900"
        aria-expanded={!collapsed}>
        {collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
        Details
      </button>

      {!collapsed && (
        <div className="px-3 pb-2">
          <Section label="Contact" columns={columns}>{contact}</Section>
          <Section label="Deal" columns={columns}>{deal}</Section>
          <Section label="Ownership" columns={columns}>{ownership}</Section>
        </div>
      )}
    </div>
  )
}

export default LeadInfoGrid
