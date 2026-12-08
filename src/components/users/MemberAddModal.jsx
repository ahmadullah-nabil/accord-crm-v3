// ─── MemberAddModal ───────────────────────────────────────────────────────────
// step106. "Add member": two ways, both server-side.
//   Invite link         name + email + role → a ONE-TIME link (shown once, 7 days). The person
//                       sets their own password. Admin (any role) / AGM (below Admin): the SERVER
//                       enforces it; the list of roles here is only what it would accept.
//   Create with password name + email + role + a temporary password → the person must choose their
//                       own at first sign-in. Admin only. The password is shown once.
import React, { useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormField, FormError } from '../ui/FormKit.jsx'
import { Segmented, SegButton } from '../ui/Segmented.jsx'
import { ShowOnce } from './ShowOnce.jsx'
import { useAuthStore } from '../../stores/authStore.js'
import { useInviteUser } from '../../hooks/useInvitations.js'
import { useCreateUserWithPassword } from '../../hooks/useAccountAdmin.js'
import { INVITE_ROLES, INVITE_DAYS, canInviteRole, buildInviteUrl } from '../../lib/inviteRules.js'
import { checkPassword } from '../../lib/passwordRules.js'
import { PasswordRuleList } from '../auth/PasswordRuleList.jsx'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
function randomPassword() {
  const buf = new Uint32Array(14)
  crypto.getRandomValues(buf)
  return Array.from(buf, (n) => ALPHABET[n % ALPHABET.length]).join('')
}

export function MemberAddModal({ onClose }) {
  const me = useAuthStore((s) => s.user)
  const roles = INVITE_ROLES.filter((r) => canInviteRole(me?.role, r))
  const canCreate = me?.role === 'Admin'
  const invite = useInviteUser()
  const create = useCreateUserWithPassword()

  const [mode, setMode] = useState('invite')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState(roles.includes('Employee') ? 'Employee' : roles[0])
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)   // { kind: 'invite'|'user', ... } — shown once

  const busy = invite.isPending || create.isPending

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!fullName.trim()) { setError('Enter the full name.'); return }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Enter a valid email address.'); return }
    try {
      if (mode === 'invite') {
        const r = await invite.mutateAsync({ email: email.trim(), fullName: fullName.trim(), role })
        setResult({ kind: 'invite', url: buildInviteUrl(window.location.origin, r.token), email: r.invite.email, expiresAt: r.invite.expiresAt })
      } else {
        const chk = checkPassword(password, { email: email.trim(), name: fullName.trim() })
        if (!chk.ok) { setError(chk.message); return }
        const r = await create.mutateAsync({ email: email.trim(), fullName: fullName.trim(), role, password })
        setResult({ kind: 'user', email: r.user.email, password: r.temporaryPassword })
      }
    } catch (err) { setError(err.message) }
  }

  return (
    <Modal open onClose={onClose} title={result ? (result.kind === 'invite' ? 'Invitation ready' : 'User created') : 'Add member'} size="md">
      <ModalBody>
        {result ? (
          <div className="space-y-4">
            {result.kind === 'invite' ? (
              <ShowOnce label={`Invite link for ${result.email}`} value={result.url}
                note={`Send this link to the person. It works once. It expires on ${new Date(result.expiresAt).toLocaleDateString()} (${INVITE_DAYS} days). You will not be able to see it again — re-issue a new one from Invitations if needed.`} />
            ) : (
              <ShowOnce label={`Temporary password for ${result.email}`} value={result.password}
                note="They will be asked to choose a new password at first sign in. You will not be able to see this again." />
            )}
            <div className="flex justify-end"><button type="button" className="btn-primary" onClick={onClose}>Done</button></div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            {canCreate && (
              <Segmented>
                <SegButton active={mode === 'invite'} onClick={() => setMode('invite')}>Invite link</SegButton>
                <SegButton active={mode === 'create'} onClick={() => setMode('create')}>Create with password</SegButton>
              </Segmented>
            )}
            <FormField label="Full name" required>
              <input className="input-base" value={fullName} onChange={(e) => setFullName(e.target.value)} disabled={busy} autoFocus />
            </FormField>
            <FormField label="Email" required>
              <input type="email" className="input-base" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
            </FormField>
            <FormField label="Role" required>
              <select className="input-base" value={role} onChange={(e) => setRole(e.target.value)} disabled={busy}>
                {roles.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </FormField>
            {mode === 'create' && (
              <div>
                <FormField label="Temporary password" required>
                  <div className="flex gap-2">
                    <input className="input-base flex-1 font-mono text-xs" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} autoComplete="off" />
                    <button type="button" className="btn-secondary shrink-0" onClick={() => setPassword(randomPassword())} disabled={busy}>Generate</button>
                  </div>
                </FormField>
                <div className="mt-2"><PasswordRuleList password={password} email={email} name={fullName} /></div>
              </div>
            )}
            <p className="text-xs text-gray-500">
              {mode === 'invite'
                ? `You get a one-time link, valid ${INVITE_DAYS} days. The person sets their own password. Nothing is emailed.`
                : 'The person must choose their own password the first time they sign in.'}
            </p>
            {error && <FormError>{error}</FormError>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Working…' : mode === 'invite' ? 'Create link' : 'Create user'}
              </button>
            </div>
          </form>
        )}
      </ModalBody>
    </Modal>
  )
}

export default MemberAddModal
