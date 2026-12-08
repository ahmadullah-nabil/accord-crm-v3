// ─── Lead Status UI (step099) ─────────────────────────────────────────────────
// LeadStatusChip: the small coloured chip. LeadStatusMenu: a tiny dropdown of the
// five statuses, used for the one-click change on the lead page (trigger = the chip)
// and for the bulk "Set status" action (trigger = any children). Values and labels
// come from lib/leadStatus.js only.
import React, { useState, useRef, useEffect } from 'react'
import { ChevronDown, Check } from 'lucide-react'
import { LEAD_STATUSES, leadStatusLabel, leadStatusChip } from '../../lib/leadStatus.js'

export function LeadStatusChip({ status, className = '' }) {
  return <span className={`badge ${leadStatusChip(status)} ${className}`}>{leadStatusLabel(status)}</span>
}

export function LeadStatusMenu({ current, onPick, disabled = false, label = 'Change status', align = 'left', children, triggerClassName = '' }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const trigger = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (root.current && !root.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); trigger.current?.focus() } }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey, true) }
  }, [open])

  const pick = (key) => { setOpen(false); trigger.current?.focus(); if (key !== current) onPick(key) }

  return (
    <div ref={root} className="relative inline-block">
      <button
        ref={trigger} type="button" disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu" aria-expanded={open}
        aria-label={current ? `${label}: ${leadStatusLabel(current)}` : label}
        className={triggerClassName || 'inline-flex items-center gap-1 rounded-md disabled:opacity-50'}
      >
        {children ?? (
          <>
            <LeadStatusChip status={current} />
            <ChevronDown size={12} className="text-gray-500" aria-hidden="true" />
          </>
        )}
      </button>
      {open && (
        <div role="menu" aria-label={label}
             className={`absolute z-30 mt-1 min-w-[11rem] bg-white border border-gray-200 rounded-lg py-1 shadow-card-md ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {LEAD_STATUSES.map((s) => (
            <button
              key={s.key} type="button" role="menuitemradio" aria-checked={s.key === current}
              onClick={() => pick(s.key)}
              className="w-full flex items-center justify-between gap-2 px-3 min-h-9 text-sm text-gray-700 hover:bg-gray-100 text-left"
            >
              <span>{s.label}</span>
              {s.key === current && <Check size={14} className="text-gray-500" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
