// ─── MemberPanel ──────────────────────────────────────────────────────────────
// step118: the panel a row click opens (design-reference/members.html): photo or initials, name, e-mail, Role and Status chips, then
// Department, Manager and Joined, and the same four actions as the "···" menu: Edit details, Change role, Reset password, Deactivate
// (Activate for an inactive member). Deactivating keeps all history. It is a right-hand panel on a desktop, full width on a phone.
// "Signed in" (last sign-in) is drawn in the design but the app has no such data for other people, so it is not shown.
import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { Avatar } from '../ui/Avatar.jsx'
import { RoleChip } from './RoleChip.jsx'

const fmtDay = (d) => {
  const t = new Date(d)
  return Number.isNaN(t.getTime()) ? '' : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function MemberPanel({ user, allUsers = [], mustChange = false, onClose, onEditDetails, onChangeRole, onResetPassword, onToggleActive }) {
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  const manager = allUsers.find((u) => u.id === user.managerId)
  const go = (fn) => () => { onClose(); fn?.() }
  const btn = 'btn-secondary min-h-11 w-full justify-center'
  return createPortal(
    <div className="fixed inset-0 z-[90] flex justify-end" role="presentation">
      <div className="absolute inset-0 bg-gray-900/40" onClick={onClose} aria-hidden="true" />
      <aside role="dialog" aria-modal="true" aria-label={`${user.name || user.email}, member`}
             className="relative bg-white w-full sm:w-[420px] h-full overflow-y-auto shadow-[0_12px_40px_rgba(22,32,42,.25)] flex flex-col gap-5 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex gap-3.5 items-center min-w-0">
            <Avatar src={user.avatarUrl} name={user.name || user.email || '?'} size="lg" tinted />
            <div className="min-w-0">
              <div className="text-[18px] font-bold truncate">{user.name || '—'}</div>
              <div className="text-ds-13 text-gray-500 truncate">{user.email}</div>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-gray-500 hover:text-gray-900"><X size={20} /></button>
        </div>

        <div className="flex gap-2 flex-wrap items-center">
          <RoleChip role={user.role} />
          <span className={`badge ${user.isActive ? 'bg-chip-green-bg text-chip-green' : 'bg-chip-grey-bg text-chip-grey'}`}>{user.isActive ? 'Active' : 'Inactive'}</span>
          {mustChange && <span className="badge bg-chip-amber-bg text-chip-amber">Must change password</span>}
        </div>

        <dl className="grid grid-cols-[110px_1fr] gap-y-2.5 text-ds-14 m-0">
          <dt className="text-gray-500">Department</dt><dd className="m-0">{user.department || '—'}</dd>
          <dt className="text-gray-500">Manager</dt><dd className="m-0">{manager?.name || '—'}</dd>
          <dt className="text-gray-500">Joined</dt><dd className="m-0">{fmtDay(user.createdAt) || '—'}</dd>
        </dl>

        <div className="flex flex-col gap-2.5">
          <button type="button" className={btn} onClick={go(onEditDetails)}>Edit details</button>
          <button type="button" className={btn} onClick={go(onChangeRole)}>Change role</button>
          {onResetPassword && <button type="button" className={btn} onClick={go(onResetPassword)}>Reset password</button>}
          <button type="button" className={`${btn} ${user.isActive ? '!text-chip-red' : '!text-chip-green'}`} onClick={go(onToggleActive)}>{user.isActive ? 'Deactivate' : 'Activate'}</button>
        </div>
        <p className="text-ds-12.5 text-gray-500 m-0">{user.isActive ? 'Deactivating keeps all history and lets them no longer sign in.' : 'Activating lets them sign in again. Their history is unchanged.'}</p>
      </aside>
    </div>,
    document.body,
  )
}

export default MemberPanel
