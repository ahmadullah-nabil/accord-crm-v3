// step106. Admin: reset a member's password. Sets a new TEMPORARY password and the person must
// change it at next sign-in. Shown once; never stored or logged.
import React, { useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError } from '../ui/FormKit.jsx'
import { ShowOnce } from './ShowOnce.jsx'
import { useResetUserPassword } from '../../hooks/useAccountAdmin.js'

export function ResetPasswordModal({ user, onClose }) {
  const reset = useResetUserPassword()
  const [error, setError] = useState('')
  const [password, setPassword] = useState('')

  const go = async () => {
    setError('')
    try { const r = await reset.mutateAsync({ userId: user.id }); setPassword(r.temporaryPassword) }
    catch (e) { setError(e.message) }
  }
  return (
    <Modal open onClose={onClose} title={password ? 'Temporary password' : 'Reset password'} size="md">
      <ModalBody>
        {password ? (
          <div className="space-y-4">
            <ShowOnce label={`Temporary password for ${user.name || user.email}`} value={password}
              note="They will be asked to choose a new password at first sign in. You will not be able to see this again." />
            <div className="flex justify-end"><button type="button" className="btn-primary" onClick={onClose}>Done</button></div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-700">
              Reset the password for <strong>{user.name || user.email}</strong>? Their current password stops working and
              they must choose a new one when they next sign in.
            </p>
            {error && <FormError>{error}</FormError>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={reset.isPending}>Cancel</button>
              <button type="button" className="btn-primary" onClick={go} disabled={reset.isPending}>{reset.isPending ? 'Resetting…' : 'Reset password'}</button>
            </div>
          </div>
        )}
      </ModalBody>
    </Modal>
  )
}

export default ResetPasswordModal
