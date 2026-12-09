// ─── UserEditModal ────────────────────────────────────────────────────────────
// step115b Batch 5: opened from the Members row menu. mode 'role' = "Change role" (the role select only),
// 'details' = "Edit details" (manager and department). Both save through the same hooks as before
// (set_member_role, manager, department), nothing about saving changed.
import React, { useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormField, FormError, SelectControl } from '../ui/FormKit.jsx'
import { useUpdateUserRole, useUpdateUserManager, useUpdateUserDepartment } from '../../hooks/useUserManagement.js'
import { ROLES } from '../../lib/users.js'
import { useAuthStore } from '../../stores/authStore.js'

const ROLE_OPTIONS = [ROLES.ADMIN, ROLES.AGM, ROLES.MANAGER, ROLES.EMPLOYEE, ROLES.EXECUTIVE]
const DEPT_SUGGESTIONS = ['Sales', 'Business Development', 'Account Management', 'Marketing', 'Operations', 'Finance', 'HR', 'Technology']

export function UserEditModal({ user, allUsers, mode = 'role', onClose }) {
  const currentAdmin = useAuthStore((s) => s.user)
  const [role, setRole] = useState(user.role)
  const [managerId, setManagerId] = useState(user.managerId ?? '')
  const [department, setDepartment] = useState(user.department)
  const [error, setError] = useState('')

  const roleMutation = useUpdateUserRole()
  const managerMutation = useUpdateUserManager()
  const deptMutation = useUpdateUserDepartment()
  const isPending = roleMutation.isPending || managerMutation.isPending || deptMutation.isPending
  const eligibleManagers = allUsers.filter((u) => u.isActive && u.id !== user.id)
  const isSelf = user.id === currentAdmin?.id

  const handleSave = async () => {
    setError('')
    try {
      const promises = []
      if (mode === 'role' && role !== user.role) promises.push(roleMutation.mutateAsync({ id: user.id, role }))
      if (mode === 'details') {
        if ((managerId || null) !== user.managerId) promises.push(managerMutation.mutateAsync({ id: user.id, managerId: managerId || null }))
        if (department !== user.department) promises.push(deptMutation.mutateAsync({ id: user.id, department }))
      }
      await Promise.all(promises)
      onClose()
    } catch (e) { setError(e?.message || 'Could not save. Nothing was changed.') }
  }

  return (
    <Modal open onClose={isPending ? undefined : onClose} size="sm"
           title={mode === 'role' ? 'Change role' : 'Edit details'}
           subtitle={`${user.name || 'Unnamed'}, ${user.email}`}
           footer={
             <div className="flex justify-end gap-2.5 w-full">
               <button type="button" className="btn-secondary" onClick={onClose} disabled={isPending}>Cancel</button>
               <button type="button" className="btn-primary" onClick={handleSave} disabled={isPending}>{isPending ? 'Saving…' : 'Save'}</button>
             </div>
           }>
      <ModalBody>
        <div className="flex flex-col gap-4">
          {isSelf && <p className="text-ds-12.5 text-chip-amber bg-chip-amber-bg rounded-lg px-3 py-2">You are editing your own account. Some changes may affect your access.</p>}
          {mode === 'role' && (
            <FormField label="Role" hint="Changing the role immediately changes what this person can see and do.">
              <SelectControl value={role} onChange={(e) => setRole(e.target.value)}>
                {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </SelectControl>
            </FormField>
          )}
          {mode === 'details' && (
            <>
              <FormField label="Manager" hint="Optional">
                <SelectControl value={managerId} onChange={(e) => setManagerId(e.target.value)}>
                  <option value="">No manager</option>
                  {eligibleManagers.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                </SelectControl>
              </FormField>
              <FormField label="Department">
                <input className="input-base" list="dept-suggestions" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="e.g. Sales" />
              </FormField>
              <datalist id="dept-suggestions">{DEPT_SUGGESTIONS.map((d) => <option key={d} value={d} />)}</datalist>
            </>
          )}
          {error && <FormError>{error}</FormError>}
        </div>
      </ModalBody>
    </Modal>
  )
}

export default UserEditModal
