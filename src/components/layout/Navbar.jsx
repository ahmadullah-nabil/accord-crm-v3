// ─── Navbar (top bar) ─────────────────────────────────────────────────────────
// step115b: ported from design-reference (dashboard.html). 56px, white, 1px bottom border, padding 0 24px.
// Left: page title (700, 16px) with the company name beside it (muted 13px).
// Right: the "Notifications" link (opens the bell menu) and the avatar (opens the company and user menu).
// No search control here: search is Ctrl+K only.
import React from 'react'
import { useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { useAuthStore } from '../../stores/authStore.js'
import { useUiStore } from '../../stores/uiStore.js'
import { Avatar } from '../ui/Avatar.jsx'
import { useActiveOrg } from '../../hooks/useOrganizations.js'
import { sectionTitle } from '../../lib/pageTitle.js'
import { AccountMenu } from './AccountMenu.jsx'
import { NotificationsMenu } from './NotificationsMenu.jsx'

export function Navbar() {
  const user = useAuthStore((s) => s.user)
  const { toggleMobileMenu, mobileMenuOpen } = useUiStore()
  const location = useLocation()
  const title = sectionTitle(location.pathname)
  const { name: orgName } = useActiveOrg()

  return (
    <header className="relative h-14 box-border bg-white border-b border-gray-200 flex items-center justify-between px-6 flex-shrink-0 z-20">
      <div className="flex items-center gap-2 min-w-0">
        {/* Below 1024px the sidebar is a drawer; this opens it. Hidden on desktop. */}
        <button className="lg:hidden p-1.5 -ml-2 rounded-md text-gray-500 hover:bg-gray-100" onClick={toggleMobileMenu} aria-label="Menu">
          {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
        <h1 className="font-bold text-base text-gray-900 truncate">{title}</h1>
        {orgName && <span className="text-ds-13 text-gray-500 truncate" title={orgName}>{orgName}</span>}
      </div>
      <div className="flex items-center gap-3">
        <NotificationsMenu />
        <AccountMenu placement="bottom-end" label="Account menu">
          <Avatar src={user?.avatar} name={user?.name || 'User'} size="sm" />
        </AccountMenu>
      </div>
    </header>
  )
}

export default Navbar
