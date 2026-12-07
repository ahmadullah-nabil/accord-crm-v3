// ─── LeadWorkspace ────────────────────────────────────────────────────────────
//
// step076. ONE layout for both the side panel and the full record page:
//
//   header strip   company, person · designation, chips, actions, nav, close
//   info grid      compact, collapsible key/value block (LeadInfoGrid)
//   activity area  tabs + sticky action bar + history table (LeadActivityArea)
//
// The old RecordShell stack of field groups pushed the timeline off-screen. The
// header and info block here are fixed-size; the activity list owns the scroll.
// RecordShell is still used by every other module and is untouched.
//
// Stage is not shown anywhere (LEADS_STAGE_ENABLED = false); the chips are
// priority and source. Everything copes with no email / phone / designation.

import React, { useEffect } from 'react'
import { ChevronUp, ChevronDown, Maximize2, X, ArrowLeft, Mail, Phone,
         TrendingUp, Pencil, Trash2 } from 'lucide-react'
import { Avatar }                from '../ui/Avatar.jsx'
import { ConvertToClientButton } from '../clients/ConvertToClientButton.jsx'
import { LeadInfoGrid }          from './LeadInfoGrid.jsx'
import { LeadActivityArea }      from './LeadActivityArea.jsx'
import { PRIORITY_COLORS }       from '../../stores/leadsStore.js'
import { sourceText }            from '../../lib/leadValue.js'
import { LEADS_STAGE_ENABLED }   from '../../lib/leadsConfig.js'
import { hasValue }              from '../../lib/hasValue.js'
import { STAGE_COLORS }          from '../../stores/leadsStore.js'

/**
 * Esc closes (panel), ArrowUp/ArrowDown walk the filtered list. Ignored while
 * typing in a field, while a dialog is open, and with modifier keys.
 */
export function useRecordKeys({ onClose, onPrev, onNext, active = true }) {
  useEffect(() => {
    if (!active) return undefined
    const handler = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target
      const typing = t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))
      if (typing) return
      if (document.querySelector('[role="dialog"]')) return
      if (e.key === 'Escape' && onClose)      { onClose() }
      else if (e.key === 'ArrowDown' && onNext) { e.preventDefault(); onNext() }
      else if (e.key === 'ArrowUp'   && onPrev) { e.preventDefault(); onPrev() }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [active, onClose, onPrev, onNext])
}

function IconBtn({ onClick, title, disabled, href, danger, children }) {
  const cls = `p-1.5 rounded-md text-gray-400 transition-colors duration-120
               ${danger ? 'hover:text-red-500 hover:bg-red-50' : 'hover:text-teal-600 hover:bg-teal-50'}
               disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-gray-400
               aria-disabled:opacity-30 aria-disabled:pointer-events-none`
  if (href !== undefined) {
    return (
      <a href={href || undefined} aria-disabled={!href} title={title} className={cls}>{children}</a>
    )
  }
  return <button type="button" onClick={onClick} disabled={disabled} title={title} className={cls}>{children}</button>
}

export function LeadWorkspace({
  variant = 'panel', lead, perms = {}, nav,
  onClose, onExpand, onBack,
  onEmail, onConvert, onEdit, onDelete, onConvertedToClient,
}) {
  const isPage = variant === 'page'
  const pc = PRIORITY_COLORS[lead.priority] || 'bg-gray-100 text-gray-600'
  const sub = [lead.company ? lead.name : '', lead.designation].filter(hasValue).join(' · ')
  const src = sourceText(lead)

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* ── Header strip ───────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-gray-100 flex-shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {isPage && onBack && (
            <IconBtn onClick={onBack} title="Back to list"><ArrowLeft size={15} /></IconBtn>
          )}
          <Avatar name={lead.company || lead.name} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h3 className="font-display font-semibold text-gray-900 text-base truncate">
                {lead.company || lead.name || 'Unnamed lead'}
              </h3>
              {nav && nav.total > 1 && (
                <span className="text-xs text-gray-400 tnum flex-shrink-0">({nav.index + 1}/{nav.total})</span>
              )}
            </div>
            {sub && <p className="text-xs text-gray-500 mt-0.5 truncate">{sub}</p>}
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              {LEADS_STAGE_ENABLED && (
                <span className={`badge ${STAGE_COLORS[lead.stage]?.light || 'bg-gray-100 text-gray-600'}`}>{lead.stage}</span>
              )}
              {hasValue(lead.priority) && <span className={`badge ${pc}`}>{lead.priority} priority</span>}
              {hasValue(src) && <span className="badge bg-gray-100 text-gray-600 max-w-[16rem] truncate" title={src}>{src}</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 flex-shrink-0 flex-wrap justify-end">
          {/* step078: no email / phone → no button (hidden, not disabled). */}
          {hasValue(lead.email) && (
            <IconBtn onClick={onEmail} title={`Email ${lead.name || lead.company}`}>
              <Mail size={15} />
            </IconBtn>
          )}
          {hasValue(lead.phone) && (
            <IconBtn href={`tel:${lead.phone}`} title={`Call ${lead.phone}`}>
              <Phone size={15} />
            </IconBtn>
          )}
          {perms.canConvert && (
            <button type="button" onClick={onConvert} title="Convert to opportunity"
              className="flex items-center gap-1 px-2 min-h-9 rounded-md text-xs font-medium
                         bg-teal-50 text-teal-700 hover:bg-teal-100 transition-colors duration-120">
              <TrendingUp size={12} /> Convert
            </button>
          )}
          {perms.canConvert && <ConvertToClientButton lead={lead} onNavigate={onConvertedToClient} />}
          {perms.canEdit && <IconBtn onClick={onEdit} title="Edit lead"><Pencil size={15} /></IconBtn>}
          {perms.canDelete && <IconBtn onClick={onDelete} title="Delete lead" danger><Trash2 size={15} /></IconBtn>}

          {nav && nav.total > 1 && (
            <>
              <IconBtn onClick={nav.onPrev} disabled={nav.index <= 0} title="Previous lead (↑)"><ChevronUp size={15} /></IconBtn>
              <IconBtn onClick={nav.onNext} disabled={nav.index >= nav.total - 1} title="Next lead (↓)"><ChevronDown size={15} /></IconBtn>
            </>
          )}
          {!isPage && onExpand && <IconBtn onClick={onExpand} title="Open full record"><Maximize2 size={14} /></IconBtn>}
          {!isPage && onClose && <IconBtn onClick={onClose} title="Close (Esc)"><X size={15} /></IconBtn>}
        </div>
      </div>

      {/* step078: ONE scroll container for the whole body. The header above
          stays fixed; Details, the sticky tab/action bar and the activity table
          all scroll together here, so nothing can clip or overlap anything. */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <LeadInfoGrid lead={lead} columns={isPage ? 3 : 2} />
        <LeadActivityArea lead={lead} perms={perms} onEmail={onEmail} />
      </div>
    </div>
  )
}

export default LeadWorkspace
