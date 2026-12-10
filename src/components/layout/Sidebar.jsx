// ─── Sidebar ──────────────────────────────────────────────────────────────────
// step115b: ported from design-reference (dashboard.html shell). Fixed 224px, white, 1px right border,
// padding 18px 12px. Brand block (the real logo file, same box as the drawn "accord" wordmark),
// "Workspace" / "Administration" labels, TEXT-ONLY nav, user block pinned at the bottom.
// Removed vs the previous sidebar: icons, the search box (search is Ctrl+K only), the company badge,
// the collapse control and the logout icon (Sign out is in the account menu).
import React from 'react'
import { NavLink, Link } from 'react-router-dom'
import { useAuthStore } from '../../stores/authStore.js'
import { useActiveOrg } from '../../hooks/useOrganizations.js'
import { OrgMark } from './OrgMark.jsx'
import { useCompanySettings } from '../../hooks/useSettings.js'
import { AccountMenu } from './AccountMenu.jsx'
import { Avatar } from '../ui/Avatar.jsx'

const WORKSPACE_ITEMS = [
  { label: 'Dashboard',     to: '/dashboard' },
  { label: 'Leads',         to: '/leads' },
  { label: 'Prospects',     to: '/prospects' },
  { label: 'Clients',       to: '/clients' },
  { label: 'Tasks',         to: '/tasks' },
  { label: 'Meetings',      to: '/meetings' },
  { label: 'Notifications', to: '/notifications' },
  { label: 'Analytics',     to: '/analytics' },
]

const ADMIN_ITEMS = [
  { label: 'Members',  to: '/users' },
  { label: 'Modules',  to: '/modules' },
  { label: 'Settings', to: '/settings' },
]

export function Sidebar() {
  const user = useAuthStore((s) => s.user)
  const { slug, name } = useActiveOrg()
  const { data: company } = useCompanySettings()   // step118: the logo uploaded under Settings, Company
  // UNCHANGED permission rule: the Administration group is for Admins only.
  const isAdmin = user?.role === 'Admin'

  return (
    <aside className="flex flex-col gap-1 h-full w-56 flex-shrink-0 box-border bg-white border-r border-gray-200 px-3 py-[18px]">
      <div className="px-3 pb-3.5">
        <Link to="/dashboard" aria-label="Accord, go to dashboard" className="inline-flex rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">
          <OrgMark slug={slug} name={name} height={39} logoUrl={company?.logoUrl} />
        </Link>
      </div>

      <nav aria-label="Main" className="flex flex-col gap-1 flex-1 min-h-0 overflow-y-auto">
        <SectionLabel first>Workspace</SectionLabel>
        {WORKSPACE_ITEMS.map((i) => <NavItem key={i.to} {...i} />)}
        {isAdmin && (
          <>
            <SectionLabel>Administration</SectionLabel>
            {ADMIN_ITEMS.map((i) => <NavItem key={i.to} {...i} />)}
          </>
        )}
      </nav>

      <div className="mt-auto pt-3.5 px-3 border-t border-gray-200">
        <AccountMenu placement="top-start" label="Account menu" buttonClass="rounded-lg w-full">
          <span className="flex items-center gap-2.5 text-left">
            <Avatar src={user?.avatar} name={user?.name || 'User'} size="sm" />
            <span className="min-w-0">
              <span className="block font-semibold text-ds-13.5 text-gray-900 truncate">{user?.name || 'User'}</span>
              <span className="block text-xs text-gray-500 truncate">{user?.role || ''}</span>
            </span>
          </span>
        </AccountMenu>
      </div>
    </aside>
  )
}

function SectionLabel({ children, first }) {
  return <p className={`px-3 pb-1 text-xs text-gray-500 select-none ${first ? 'pt-2' : 'pt-4'}`}>{children}</p>
}

function NavItem({ to, label }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `block px-3 py-2.5 rounded-xl text-sm whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
          isActive ? 'bg-teal-50 text-teal-800 font-semibold' : 'text-gray-600 font-medium hover:bg-gray-50 hover:text-gray-900'
        }`
      }
    >
      {label}
    </NavLink>
  )
}

export default Sidebar
