// ─── AccountMenu ──────────────────────────────────────────────────────────────
// step115b. The "Company and user menu" from design-reference/menus-search-bell-company.html.
// Opened by the avatar in the sidebar's user block (opens upward) and in the top bar (opens down).
//   COMPANY rows: only for people who belong to 2+ companies (the old OrgSwitcher job: set_current_org,
//   session refresh, cache clear and the leave-a-record-page rule all live in useSwitchOrg()).
//   <NAME> section: Settings and Sign out.
import React, { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../stores/authStore.js'
import { useActiveOrg, useSwitchOrg } from '../../hooks/useOrganizations.js'

const RECORD_PATH = /^\/[^/]+\/[^/]+/   // /leads/:id: an id that belongs to the company we are leaving
const RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600'

export function AccountMenu({ children, placement = 'bottom-end', className = '', label = 'Account menu', forceOpen = false, buttonClass = 'rounded-full' }) {
  const [open, setOpen] = useState(forceOpen)
  const wrap = useRef(null)
  const { user, logout } = useAuthStore()
  const { orgId, organizations } = useActiveOrg()
  const switchOrg = useSwitchOrg()
  const navigate = useNavigate()
  const location = useLocation()
  const multi = organizations.length >= 2

  useEffect(() => {
    if (!open || forceOpen) return undefined
    const down = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false) }
    const key = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [open, forceOpen])

  const pick = (org) => {
    setOpen(false)
    if (org.org_id === orgId) return
    switchOrg.mutate(org.org_id, {
      onSuccess: () => { if (RECORD_PATH.test(location.pathname)) navigate('/dashboard', { replace: true }) },
    })
  }
  const signOut = () => { setOpen(false); logout(); navigate('/login') }
  const place = placement === 'top-start' ? 'bottom-full left-0 mb-2' : 'top-full right-0 mt-2'

  return (
    <div ref={wrap} className={`relative ${className}`}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
              aria-label={label} title={label} className={`${buttonClass} ${RING}`}>
        {children}
      </button>
      {open && (
        <div role="menu" className={`absolute ${place} z-50 w-[300px] bg-white rounded-[14px] shadow-overlay p-2 flex flex-col text-left`}>
          {multi && (
            <>
              <div className="px-3 py-2 text-xs font-bold text-gray-500 uppercase">Company</div>
              {organizations.map((o) => {
                const current = o.org_id === orgId
                return (
                  <button key={o.org_id} type="button" role="menuitemradio" aria-checked={current} disabled={switchOrg.isPending}
                          onClick={() => pick(o)}
                          className={`text-left px-3 py-2.5 rounded-xl text-sm ${RING} ${current ? 'bg-teal-50 text-teal-800 font-bold' : 'font-medium text-gray-900 hover:bg-gray-50'}`}>
                    {o.org_name}{current ? ' ✓' : ''}
                  </button>
                )
              })}
              {switchOrg.isError && <p role="alert" className="px-3 py-1.5 text-xs text-red-700">Could not switch company. Try again.</p>}
            </>
          )}
          <div className={`px-3 pt-2 pb-1 text-xs font-bold text-gray-500 uppercase ${multi ? 'border-t border-gray-200 mt-1.5' : ''}`}>
            {user?.name || 'Account'}
          </div>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); navigate('/settings') }}
                  className={`text-left px-3 py-2.5 rounded-xl text-sm text-gray-900 hover:bg-gray-50 ${RING}`}>Settings</button>
          <button type="button" role="menuitem" onClick={signOut}
                  className={`text-left px-3 py-2.5 rounded-xl text-sm text-gray-900 hover:bg-gray-50 ${RING}`}>Sign out</button>
        </div>
      )}
    </div>
  )
}

export default AccountMenu
