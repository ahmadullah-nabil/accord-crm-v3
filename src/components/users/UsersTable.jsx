// ─── UsersTable (Members, Team tab) ───────────────────────────────────────────
// step115b Batch 5: the list drawn in design-reference/members.html. Columns Name (avatar, name, email), Role, Department,
// Manager, Status and the "···" row menu. The menu offers what already works today: Change role and Edit details (both
// write through the existing role / manager / department hooks), Reset password (reset-user-password function) and
// Deactivate / Activate (existing set-active hook). Sorting by Name / Role / Department stays; the arrow only shows on the
// sorted column.
import React from 'react'
import { ChevronUp, ChevronDown } from 'lucide-react'
import { Avatar }   from '../ui/Avatar.jsx'
import { LoadingCard, EmptyCard } from '../ui/StateCards.jsx'
import { GridTable, GridRow } from './GridTable.jsx'
import { RoleChip } from './RoleChip.jsx'
import { ROLES }    from '../../lib/users.js'

const ROLE_ORDER = [ROLES.ADMIN, ROLES.AGM, ROLES.MANAGER, ROLES.EMPLOYEE, ROLES.EXECUTIVE]
export const TEAM_COLS = '2.2fr 1fr 1.2fr 1.2fr 1fr 40px'

export function sortUsers(users, sort) {
  const dir = sort.dir === 'asc' ? 1 : -1
  return [...users].sort((a, b) => {
    if (sort.field === 'role') return (ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)) * dir
    const av = (a[sort.field] ?? '').toLowerCase()
    const bv = (b[sort.field] ?? '').toLowerCase()
    return av < bv ? -dir : av > bv ? dir : 0
  })
}

export function UsersTable({ onOpen, users, isLoading, onChangeRole, onEditDetails, onToggleActive, hasFilters = false, mustChangeIds = [], onResetPassword, onClearFilters }) {
  const [sort, setSort] = React.useState({ field: 'name', dir: 'asc' })
  const toggle = (field) => setSort((s) => ({ field, dir: s.field === field && s.dir === 'asc' ? 'desc' : 'asc' }))

  if (isLoading) return <LoadingCard rows={4} />
  if (users.length === 0) {
    return hasFilters
      ? <EmptyCard title="Nothing matches these filters" action={onClearFilters && <button type="button" className="btn-secondary" onClick={onClearFilters}>Clear filters</button>} />
      : <EmptyCard title="No members yet" description="Use Add member to invite someone." />
  }

  const Th = ({ field, label }) => (
    <button type="button" onClick={() => toggle(field)} className="inline-flex items-center gap-1 text-left font-semibold hover:text-gray-900">
      {label}
      {sort.field === field && (sort.dir === 'asc' ? <ChevronUp size={12} className="text-teal-600" /> : <ChevronDown size={12} className="text-teal-600" />)}
    </button>
  )

  const sorted = sortUsers(users, sort)
  return (
    <GridTable cols={TEAM_COLS} label="Members" overflowVisible
      heads={[<Th key="n" field="name" label="Name" />, <Th key="r" field="role" label="Role" />, <Th key="d" field="department" label="Department" />, 'Manager', 'Status', '']}>
      {sorted.map((user) => (
        <UserRow key={user.id} user={user} allUsers={users} onOpen={onOpen ? () => onOpen(user) : undefined}
          mustChange={mustChangeIds.includes(user.id)}
          onChangeRole={() => onChangeRole(user)} onEditDetails={() => onEditDetails(user)}
          onToggleActive={() => onToggleActive(user)}
          onResetPassword={onResetPassword ? () => onResetPassword(user) : undefined} />
      ))}
    </GridTable>
  )
}

function UserRow({ onOpen, user, allUsers, mustChange, onChangeRole, onEditDetails, onToggleActive, onResetPassword }) {
  const manager = allUsers.find((u) => u.id === user.managerId)
  return (
    <GridRow cols={TEAM_COLS} onClick={onOpen} className={onOpen ? 'cursor-pointer hover:bg-gray-50' : ''} tabIndex={onOpen ? 0 : undefined}
             onKeyDown={onOpen ? (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen() } } : undefined}
             aria-label={onOpen ? `Open ${user.name || user.email}` : undefined}>
      <div className="flex gap-3 items-center">
        <Avatar src={user.avatarUrl} name={user.name || user.email || '?'} size="row" tinted />
        <div className="min-w-0">
          <div className={`font-semibold truncate ${user.isActive ? '' : 'text-gray-500'}`}>{user.name || '—'}</div>
          <div className="text-ds-12.5 text-gray-500 truncate">{user.email}</div>
          {mustChange && (
            <span className="badge bg-chip-amber-bg text-chip-amber mt-1" title="Has a temporary password and has not chosen their own yet">Must change password</span>
          )}
        </div>
      </div>
      <RoleChip role={user.role} />
      <div className="truncate">{user.department || <span className="text-faint">—</span>}</div>
      <div className="truncate">{manager ? manager.name : <span className="text-faint">—</span>}</div>
      <span className={`badge ${user.isActive ? 'bg-chip-green-bg text-chip-green' : 'bg-chip-grey-bg text-chip-grey'}`}>{user.isActive ? 'Active' : 'Inactive'}</span>
      <RowMenu name={user.name || user.email} isActive={user.isActive}
        onChangeRole={onChangeRole} onEditDetails={onEditDetails} onResetPassword={onResetPassword} onToggleActive={onToggleActive} />
    </GridRow>
  )
}

function RowMenu({ name, isActive, onChangeRole, onEditDetails, onResetPassword, onToggleActive }) {
  const [open, setOpen] = React.useState(false)
  const ref = React.useRef(null)
  React.useEffect(() => {
    if (!open) return undefined
    const down = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const key = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [open])
  const run = (fn) => () => { setOpen(false); fn() }
  const item = 'block w-full text-left px-3 py-2.5 text-sm hover:bg-gray-50 rounded-md'
  return (
    <div className="relative" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} aria-label={`Actions for ${name}`}
              className="text-[18px] leading-none text-gray-500 tracking-[2px] px-1 -my-1 hover:text-gray-900">···</button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-1 z-30 w-[210px] bg-white border border-gray-200 rounded-[10px] shadow-[0_8px_24px_rgba(22,32,42,.15)] p-1.5 text-sm">
          <button role="menuitem" type="button" className={item} onClick={run(onChangeRole)}>Change role</button>
          <button role="menuitem" type="button" className={item} onClick={run(onEditDetails)}>Edit details</button>
          {onResetPassword && <button role="menuitem" type="button" className={item} onClick={run(onResetPassword)}>Reset password</button>}
          <button role="menuitem" type="button" onClick={run(onToggleActive)}
                  className={`${item} border-t border-gray-200 rounded-t-none mt-1 pt-3 ${isActive ? 'text-chip-red' : 'text-chip-green'}`}>
            {isActive ? 'Deactivate' : 'Activate'}
          </button>
        </div>
      )}
    </div>
  )
}

export default UsersTable
