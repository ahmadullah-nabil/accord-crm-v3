// ─── UsersPage (Members) ──────────────────────────────────────────────────────
//
// ┌─────────────────────────────────────────────────────────────────────────┐
// │ step058 — FOUR STAT CARDS THAT RESTATED THE TOOLBAR UNDER THEM          │
// ├─────────────────────────────────────────────────────────────────────────┤
// │ The page opened with an icon tile, a title, a subtitle, four stat cards  │
// │ and a toolbar card — roughly 300px before the first member. Three of the │
// │ four cards printed Total / Active / Inactive, and the filter chips        │
// │ DIRECTLY BELOW THEM printed "All (2) · Active (1) · Inactive (1)". The    │
// │ same three numbers twice, 90px apart. The fourth, Admins, is now a row    │
// │ in the Roles tab where it means something.                                │
// │                                                                          │
// │ The chips win because they are also CONTROLS: clicking one filters. A    │
// │ number you can act on beats the same number in a box you cannot.          │
// │                                                                          │
// │ VIEWHEADER IS RIGHT HERE, and it was wrong on Analytics. Its shape is    │
// │ "title · count of total" and it renders the count unconditionally —      │
// │ Analytics had no rows to count, this page is a list of members. Same     │
// │ primitive, opposite decision, for the same stated reason.                 │
// │                                                                          │
// │ THREE TABS, held in `?section=` — the convention Analytics established.  │
// │ Nothing else owns this value, so the URL owning it outright causes none  │
// │ of the ?leadOwner / ?owner trouble: that was ONE value with TWO owners,  │
// │ not a value in the URL.                                                   │
// │                                                                          │
// │ INVITATIONS KEEP THEIR VISIBILITY. `PendingInvitations` used to sit      │
// │ above the table and hide itself when empty. Moving it behind a tab would │
// │ hide it exactly when it matters, so the COUNT is on the tab label —      │
// │ "Invitations · 1" is visible from the Team tab without costing the list  │
// │ any vertical space. `useInvitations()` is React Query, so reading it     │
// │ here and inside the panel is one fetch, not two.                          │
// │                                                                          │
// │ FITS THE VIEWPORT, step055 pattern: root `h-full min-h-0 flex flex-col`, │
// │ header `shrink-0`, and exactly one region flexes and scrolls itself. Add │
// │ nothing here with a fixed height.                                         │
// └─────────────────────────────────────────────────────────────────────────┘

import React, { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useWorkspaceUsers, useSetUserActive } from '../hooks/useUserManagement.js'
import { useInvitations }    from '../hooks/useInvitations.js'
import { UsersTable }        from '../components/users/UsersTable.jsx'
import { UserEditModal }     from '../components/users/UserEditModal.jsx'
import { MemberPanel }       from '../components/users/MemberPanel.jsx'
import { MemberAddModal }    from '../components/users/MemberAddModal.jsx'
import { ResetPasswordModal } from '../components/users/ResetPasswordModal.jsx'
import { useMustChangeIds } from '../hooks/useAccountAdmin.js'
import { PendingInvitations } from '../components/users/PendingInvitations.jsx'
import { GridTable, GridRow } from '../components/users/GridTable.jsx'
import { RoleChip } from '../components/users/RoleChip.jsx'
import { ViewHeader }        from '../components/ui/ViewHeader.jsx'
import { Segmented, SegButton } from '../components/ui/Segmented.jsx'
import { ErrorCard, EmptyCard, ConfirmDialog } from '../components/ui/StateCards.jsx'
import { ROLES, ROLE_HIERARCHY } from '../lib/users.js'

const SECTION_IDS = ['team', 'invitations', 'roles']
const SUBTITLE = { invitations: 'Invitations', roles: 'Roles' }

/** Descriptions are lifted from the role hierarchy already documented at the
 *  top of lib/users.js. They are NOT invented here — if the hierarchy changes,
 *  that file is the source and this list follows it. */
const ROLE_NOTES = {
  [ROLES.ADMIN]:     'Full access. Can manage all records and users.',
  [ROLES.AGM]:       'Senior manager. Alias of Manager in the hierarchy.',
  [ROLES.MANAGER]:   "Sees subordinates' records and team analytics.",
  [ROLES.EMPLOYEE]:  'Sees own records; limited to assigned items.',
  [ROLES.EXECUTIVE]: 'Individual contributor. Alias of Employee.',
}
const ROLES_COLS = '1.2fr 3fr 1fr'

export function UsersPage() {
  const { data: users = [], isLoading, isError, refetch } = useWorkspaceUsers()
  const { data: invitations = [] } = useInvitations()
  const setActiveMutation = useSetUserActive()
  const { data: mustChangeIds = [] } = useMustChangeIds()
  const [resetting, setResetting] = useState(null)

  const [editing,     setEditing]     = useState(null)   // { user, mode: 'role' | 'details' }
  const [showCreate,  setShowCreate]  = useState(false)
  const [toggling,    setToggling]    = useState(null)   // the member being (de)activated
  const [filter,      setFilter]      = useState('All')   // Status: 'All' | 'Active' | 'Inactive' (step118: a select next to Role, as drawn)
  const [panelUser,   setPanelUser]   = useState(null)  // the member whose panel is open
  const [roleFilter,  setRoleFilter]  = useState('All')
  const [query,       setQuery]       = useState('')

  const [searchParams, setSearchParams] = useSearchParams()
  const raw     = searchParams.get('section')
  const section = SECTION_IDS.includes(raw) ? raw : 'team'

  const setSection = (next) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'team') params.delete('section')   // keep the default URL clean
    else params.set('section', next)
    setSearchParams(params, { replace: true })
  }

  const total    = users.length
  const pendingN = invitations.filter((i) => i.displayStatus === 'pending').length

  const q = query.trim().toLowerCase()
  const visible = users.filter((u) => {
    const statusOk = filter === 'All' ? true : filter === 'Active' ? u.isActive : !u.isActive
    const roleOk   = roleFilter === 'All' || u.role === roleFilter
    const textOk   = !q
      || (u.name  || '').toLowerCase().includes(q)
      || (u.email || '').toLowerCase().includes(q)
    return statusOk && roleOk && textOk
  })

  const hasFilters = filter !== 'All' || roleFilter !== 'All' || q !== ''
  const clearFilters = () => { setFilter('All'); setRoleFilter('All'); setQuery('') }

  const confirmToggle = () => {
    const user = toggling
    setToggling(null)
    setActiveMutation.mutate({ id: user.id, isActive: !user.isActive })
  }

  if (isError) {
    return <ErrorCard title="We could not load members" onRetry={() => refetch()} />
  }

  const count = total === 1 ? '1 person' : `${total} people`
  return (
    <>
      <div className="flex flex-col gap-4">
        <ViewHeader
          title="Members"
          subtitle={section === 'team' ? count : SUBTITLE[section]}
          leading={
            <Segmented>
              <SegButton active={section === 'team'} onClick={() => setSection('team')}>Team</SegButton>
              <SegButton active={section === 'invitations'} onClick={() => setSection('invitations')}>
                Invitations{pendingN > 0 ? ` · ${pendingN}` : ''}
              </SegButton>
              <SegButton active={section === 'roles'} onClick={() => setSection('roles')}>Roles</SegButton>
            </Segmented>
          }
          search={section === 'team' ? { value: query, onChange: setQuery, placeholder: 'Search a member' } : undefined}
          filters={section === 'team'
            ? [
              { label: 'Role', value: roleFilter, onChange: setRoleFilter, options: Object.values(ROLES), width: 160 },
              { label: 'Status', value: filter, onChange: setFilter, options: ['Active', 'Inactive'], width: 160 },
            ]
            : []}
          hasFilters={section === 'team' && hasFilters}
          onClearFilters={clearFilters}
          actions={<button type="button" onClick={() => setShowCreate(true)} className="btn-primary">Add member</button>}
        />

        {section === 'team' && (
          <>
            <UsersTable
              onOpen={(user) => setPanelUser(user)}
              users={visible}
              isLoading={isLoading}
              hasFilters={hasFilters}
              onClearFilters={clearFilters}
              onChangeRole={(user) => setEditing({ user, mode: 'role' })}
              onEditDetails={(user) => setEditing({ user, mode: 'details' })}
              onToggleActive={(user) => setToggling(user)}
              mustChangeIds={mustChangeIds}
              onResetPassword={(user) => setResetting(user)}
            />
          </>
        )}

        {section === 'invitations' && (
          invitations.length === 0
            ? <EmptyCard title="No invitations yet" description="Use Add member to make a one-time invite link." />
            : <PendingInvitations />
        )}

        {section === 'roles' && (
          <>
            <GridTable cols={ROLES_COLS} label="Roles" heads={['Role', 'Access', 'Members']}>
              {Object.values(ROLES)
                .slice()
                .sort((a, b) => (ROLE_HIERARCHY[b] ?? 0) - (ROLE_HIERARCHY[a] ?? 0))
                .map((role) => (
                  <GridRow key={role} cols={ROLES_COLS}>
                    <RoleChip role={role} />
                    <div className="text-gray-700">{ROLE_NOTES[role] || '—'}</div>
                    <div className="tnum">{users.filter((u) => u.role === role).length}</div>
                  </GridRow>
                ))}
            </GridTable>
          </>
        )}
      </div>

      {panelUser && (
        <MemberPanel user={users.find((u) => u.id === panelUser.id) || panelUser} allUsers={users}
          mustChange={mustChangeIds.includes(panelUser.id)} onClose={() => setPanelUser(null)}
          onEditDetails={() => setEditing({ user: panelUser, mode: 'details' })} onChangeRole={() => setEditing({ user: panelUser, mode: 'role' })}
          onResetPassword={() => setResetting(panelUser)} onToggleActive={() => setToggling(panelUser)} />
      )}
      {editing && <UserEditModal user={editing.user} mode={editing.mode} allUsers={users} onClose={() => setEditing(null)} />}
      {showCreate && <MemberAddModal onClose={() => setShowCreate(false)} />}
      {resetting && <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />}
      <ConfirmDialog open={Boolean(toggling)}
        title={toggling ? `${toggling.isActive ? 'Deactivate' : 'Activate'} ${toggling.name || 'this member'}?` : ''}
        body={toggling?.isActive ? 'They can no longer sign in. Their history stays.' : 'They can sign in again.'}
        confirmLabel={toggling?.isActive ? 'Deactivate' : 'Activate'} danger={Boolean(toggling?.isActive)}
        onConfirm={confirmToggle} onCancel={() => setToggling(null)} />
    </>
  )
}

export default UsersPage
