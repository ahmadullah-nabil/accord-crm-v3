// ─── LeadInfoBlock ────────────────────────────────────────────────────────────
//
// step079 (replaces LeadInfoGrid). Plain "Label  Value" text — no boxes, no card
// borders. Three groups (Contact · Deal · Ownership) laid out as columns: 3 on
// wide screens, 2 on medium, 1 on small. A pair is rendered ONLY if it has a
// value (lib/hasValue.js); a group with no pairs is not drawn, so the grid
// reflows. Modules (chips), Scope (clamped to 3 lines), Tags and Notes sit below
// as full-width rows, only when present.
//
// step080: sits in its own card (bg-gray-50, border, rounded-xl); Est. value row removed
// (calculation and stored value are untouched elsewhere).
// Natural height, no clipping, no scroll box of its own — the page owns the
// scroll. Collapsible; the state is remembered in localStorage (try/catch).

import React, { useState } from 'react'
import { DetailsCard } from '../records/DetailsCard.jsx'
import { CopyText } from '../ui/CopyText.jsx'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { sourceText } from '../../lib/leadValue.js'
import { hasValue, hasAmount } from '../../lib/hasValue.js'
import { formatShortDate } from '../../lib/leadActivity.js'

const KEY = 'accord.leadInfo.collapsed'
const money = (n) => `৳${Number(n).toLocaleString('en-BD')}`

export function Pair({ label, children }) {
  return (
    <div className="flex items-baseline gap-3 min-w-0 py-0.5">
      <span className="text-sm text-gray-500 flex-shrink-0 w-28">{label}</span>
      <span className="text-sm font-medium text-gray-900 min-w-0 flex-1 break-words">{children}</span>
    </div>
  )
}

export function ClampedRow({ label, text }) {
  const [open, setOpen] = useState(false)
  const long = text.length > 200 || text.split('\n').length > 3
  return (
    <div className="flex items-baseline gap-3 py-0.5">
      <span className="text-sm text-gray-500 flex-shrink-0 w-28">{label}</span>
      <div className="min-w-0 flex-1 text-sm text-gray-900">
        <p className={`whitespace-pre-wrap break-words ${open ? '' : 'line-clamp-3'}`}>{text}</p>
        {long && (
          <button type="button" onClick={() => setOpen((o) => !o)}
                  className="text-sm text-teal-700 hover:underline">
            {open ? 'Show less' : 'Show more'}
          </button>
        )}
      </div>
    </div>
  )
}

export function LeadInfoBlock({ lead }) {
  const { splitModules } = useOrgModules()
  if (!lead) return null

  const isAmc = lead.recurringType === 'amc'
  const recurring = isAmc ? lead.amc : lead.mmc
  const { known, custom } = splitModules(lead.modules ?? [])
  const src = sourceText(lead)
  const tags = (lead.tags ?? []).filter(hasValue)

  const contact = [
    hasValue(lead.name) && <Pair key="n" label="Person">{lead.name}</Pair>,
    hasValue(lead.designation) && <Pair key="d" label="Designation">{lead.designation}</Pair>,
    hasValue(lead.phone) && (
      <Pair key="p" label="Phone"><CopyText text={lead.phone} tel className="text-teal-700 tnum" /></Pair>
    ),
    hasValue(lead.email) && (
      <Pair key="e" label="Email"><a href={`mailto:${lead.email}`} className="text-teal-700 hover:underline">{lead.email}</a></Pair>
    ),
    hasValue(lead.company) && <Pair key="c" label="Company">{lead.company}</Pair>,
    hasAmount(lead.headcount) && <Pair key="h" label="Headcount"><span className="tnum">{Number(lead.headcount).toLocaleString('en-BD')}</span></Pair>,
  ].filter(Boolean)

  const deal = [
    hasAmount(lead.otc) && <Pair key="o" label="One-time cost"><span className="tnum">{money(lead.otc)}</span></Pair>,
    hasAmount(recurring) && (
      <Pair key="r" label={isAmc ? 'AMC (annual)' : 'MMC (monthly)'}>
        <span className="tnum">{money(recurring)} /{isAmc ? 'yr' : 'mo'}</span>
      </Pair>
    ),
    hasValue(src) && <Pair key="s" label="Source">{src}</Pair>,
  ].filter(Boolean)

  const ownership = [
    hasValue(lead.assignee) && <Pair key="a" label="Assignee">{lead.assignee}</Pair>,
    hasValue(lead.priority) && <Pair key="pr" label="Priority">{lead.priority}</Pair>,
    hasValue(lead.createdAt) && <Pair key="cr" label="Created"><span className="tnum">{formatShortDate(lead.createdAt)}</span></Pair>,
    hasValue(lead.lastActivity) && <Pair key="la" label="Last activity"><span className="tnum">{formatShortDate(lead.lastActivity)}</span></Pair>,
  ].filter(Boolean)

  const groups = [contact, deal, ownership].filter((g) => g.length > 0)
  const hasModules = known.length + custom.length > 0
  const scope = hasValue(lead.scopeOfCustomization) ? lead.scopeOfCustomization.trim() : ''
  const notes = hasValue(lead.notes) ? lead.notes.trim() : ''
  const anything = groups.length > 0 || hasModules || scope || tags.length > 0 || notes
  if (!anything) return null

  return (
    <DetailsCard storageKey={KEY}>
      {groups.length > 0 && (
        <div className="grid gap-x-8 gap-y-1 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {groups.map((g, i) => <div key={i} className="min-w-0">{g}</div>)}
        </div>
      )}
      {hasModules && (
        <div className="flex items-baseline gap-3 py-0.5">
          <span className="text-sm text-gray-500 flex-shrink-0 w-28">Modules</span>
          <span className="flex flex-wrap gap-1 min-w-0">
            {known.map((m) => <span key={m} className="badge bg-gray-100 text-gray-700">{m}</span>)}
            {custom.map((m) => (
              <span key={m} title="Not a standard module"
                    className="badge border border-dashed border-gray-300 text-gray-500">{m}</span>
            ))}
          </span>
        </div>
      )}
      {scope && <ClampedRow label="Scope" text={scope} />}
      {tags.length > 0 && (
        <div className="flex items-baseline gap-3 py-0.5">
          <span className="text-sm text-gray-500 flex-shrink-0 w-28">Tags</span>
          <span className="flex flex-wrap gap-1">
            {tags.map((t) => <span key={t} className="badge bg-gray-100 text-gray-700">{t}</span>)}
          </span>
        </div>
      )}
      {notes && <ClampedRow label="Notes" text={notes} />}
    </DetailsCard>
  )
}

export default LeadInfoBlock
