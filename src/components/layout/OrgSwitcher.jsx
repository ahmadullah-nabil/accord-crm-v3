// ─── OrgSwitcher ──────────────────────────────────────────────────────────────
//
// step073 (replaces the step066 "Workspace" row). This IS the sidebar's logo
// block: the active company's logo (or initials badge), its name in small text,
// and — only when the user belongs to 2+ companies — a chevron that opens a list
// of companies. One company: no chevron, no menu, and the block is a plain link
// to the dashboard exactly as before.
//
// Keyboard: Enter / Space / ArrowDown on the trigger opens the list on the
// current company; ArrowUp/Down, Home, End move; Enter/Space chooses; Esc closes
// and returns focus to the trigger; Tab closes. Collapsed sidebar: only the mark
// shows, and the list opens to the side.
//
// What "switch" does is in hooks/useOrganizations.js (set_current_org → refresh
// session → clear caches → reset org-scoped stores). Here: disable while it runs,
// spin on the mark, show the error, then leave a record page that cannot exist
// in the other company.

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useLocation } from 'react-router-dom'
import { Check, ChevronDown, Loader2 } from 'lucide-react'
import { useActiveOrg, useSwitchOrg } from '../../hooks/useOrganizations.js'
import { OrgMark } from './OrgMark.jsx'
import { DEFAULT_SLUG } from '../../lib/orgBranding.js'

const RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500'
// /leads/:id, /clients/:id, … — an id that belongs to the company we are leaving.
const RECORD_PATH = /^\/[^/]+\/[^/]+/

// Fixed position for the error note (portalled for the same clipping reason).
function errorPos(el, collapsed) {
  const r = el.getBoundingClientRect()
  return collapsed ? { left: r.right + 8, top: r.top } : { left: r.left, top: r.bottom + 6 }
}

export function OrgSwitcher({ collapsed = false }) {
  const { orgId, name, slug, organizations, isError } = useActiveOrg()
  const switchOrg = useSwitchOrg()
  const navigate  = useNavigate()
  const location  = useLocation()

  const [open, setOpen]     = useState(false)
  const [focusIdx, setFocus] = useState(0)
  const wrapRef = useRef(null)
  const listRef = useRef(null)
  const [pos, setPos] = useState(null)       // fixed position of the collapsed list
  const trigRef = useRef(null)
  const itemRefs = useRef([])

  const multi = organizations.length >= 2
  const busy  = switchOrg.isPending

  const close = useCallback((returnFocus = true) => {
    setOpen(false)
    if (returnFocus) trigRef.current?.focus()
  }, [])

  const openList = () => {
    if (!multi || busy) return
    setFocus(Math.max(0, organizations.findIndex((o) => o.org_id === orgId)))
    if (trigRef.current) {
      // The list is portalled and fixed, so the sidebar column (collapsed 64px or
      // expanded 200px, both narrower than the list) can never clip it.
      const r = trigRef.current.getBoundingClientRect()
      setPos(collapsed
        ? { left: r.right + 8, top: Math.max(8, Math.min(r.top, window.innerHeight - 300)) }
        : { left: r.left, top: Math.min(r.bottom + 8, window.innerHeight - 300) })
    }
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => {
      const inside = (wrapRef.current && wrapRef.current.contains(e.target)) ||
                     (listRef.current && listRef.current.contains(e.target))
      if (!inside) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  useEffect(() => { if (open) itemRefs.current[focusIdx]?.focus() }, [open, focusIdx])

  const pick = (org) => {
    if (org.org_id === orgId) { close(); return }
    setOpen(false)
    switchOrg.mutate(org.org_id, {
      onSuccess: () => {
        // A record page (/leads/abc) cannot exist in the other company.
        if (RECORD_PATH.test(location.pathname)) navigate('/dashboard', { replace: true })
      },
    })
  }

  const onListKey = (e) => {
    const last = organizations.length - 1
    if (e.key === 'Escape')    { e.preventDefault(); close() }
    else if (e.key === 'Tab')  { setOpen(false) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setFocus((i) => Math.min(last, i + 1)) }
    else if (e.key === 'ArrowUp')   { e.preventDefault(); setFocus((i) => Math.max(0, i - 1)) }
    else if (e.key === 'Home') { e.preventDefault(); setFocus(0) }
    else if (e.key === 'End')  { e.preventDefault(); setFocus(last) }
  }

  const onTrigKey = (e) => {
    if (!multi) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openList() }
  }

  // Nothing known yet (first load / no membership): render nothing rather than a
  // flash of the wrong company. AppLayout already gates the no-membership case.
  if (!orgId) {
    // The list could not be loaded: keep the old logo link rather than a blank block.
    if (isError && !collapsed) {
      return (
        <button type="button" onClick={() => navigate('/dashboard')} aria-label="Go to dashboard"
                className={`flex items-center rounded-md p-1 -m-1 hover:bg-gray-200 ${RING}`}>
          <OrgMark slug={DEFAULT_SLUG} name="" height={24} />
        </button>
      )
    }
    return null
  }

  const mark = (
    <span className="relative inline-flex">
      <OrgMark slug={slug} name={name} variant={collapsed ? 'icon' : 'full'}
               height={collapsed ? 32 : 24} className={busy ? 'opacity-40' : ''} />
      {busy && <Loader2 size={14} className="absolute inset-0 m-auto animate-spin text-gray-600" />}
    </span>
  )

  const onTrigClick = () => (multi ? (open ? close(false) : openList()) : navigate('/dashboard'))

  const trigger = (
    <button
      ref={trigRef}
      type="button"
      onClick={onTrigClick}
      onKeyDown={onTrigKey}
      disabled={busy}
      aria-haspopup={multi ? 'listbox' : undefined}
      aria-expanded={multi ? open : undefined}
      aria-label={multi ? `Company: ${name}. Switch company` : `${name}. Go to dashboard`}
      title={name}
      className={`flex items-center gap-1.5 rounded-md p-1 -m-1 min-w-0 text-left
                  hover:bg-gray-200 transition-colors duration-120 disabled:cursor-wait ${RING}`}
    >
      {mark}
      {multi && !collapsed && <ChevronDown size={13} className="text-gray-400 flex-shrink-0" />}
    </button>
  )

  const listbox = (
    <div
      ref={listRef}
      role="listbox"
      aria-label="Companies"
      onKeyDown={onListKey}
      style={pos ?? undefined}
      className={`z-50 w-64 bg-white border border-gray-200 rounded-lg shadow-lg py-1
                  max-h-72 overflow-y-auto
                  fixed`}
    >
      {organizations.map((o, i) => {
        const isCurrent = o.org_id === orgId
        return (
          <button
            key={o.org_id}
            ref={(el) => { itemRefs.current[i] = el }}
            role="option"
            type="button"
            aria-selected={isCurrent}
            tabIndex={i === focusIdx ? 0 : -1}
            onClick={() => pick(o)}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-left hover:bg-gray-50
                        transition-colors duration-120 ${RING}`}
          >
            <OrgMark slug={o.org_slug} name={o.org_name} height={24} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-gray-900 truncate">{o.org_name}</span>
              <span className="block text-xs text-gray-500">{o.org_role}</span>
            </span>
            {isCurrent && <Check size={14} className="text-teal-600 flex-shrink-0" aria-label="Current company" />}
          </button>
        )
      })}
    </div>
  )

  return (
    <div ref={wrapRef} className="relative min-w-0">
      {trigger}

      {switchOrg.isError && trigRef.current && createPortal(
        <p role="alert" style={errorPos(trigRef.current, collapsed)}
           className="fixed z-50 w-60 rounded-md border border-red-200 bg-red-50 px-2 py-1.5
                      text-xs text-red-700 shadow-sm">
          {switchOrg.error?.message || 'Could not switch company.'}{' '}
          <button type="button" className="underline" onClick={() => switchOrg.reset()}>Dismiss</button>
        </p>,
        document.body,
      )}

      {open && multi && pos && createPortal(listbox, document.body)}
    </div>
  )
}

export default OrgSwitcher
