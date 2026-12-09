// ─── MemberAddModal ───────────────────────────────────────────────────────────
// step106 logic, step115b Batch 5 look (design-reference/add-member-dialog.html). Two ways, both server-side:
//   Send invitation link          name + email + role -> a ONE-TIME link (shown once, 7 days). The person sets their own
//                                 password. Admin (any role) / AGM (below Admin): the SERVER enforces it.
//   Create with temporary password  name + email + role + a temporary password -> the person must choose their own at
//                                 first sign-in. Admin only. The password is shown once.
// Department and Manager (drawn) show ONLY for 'Send invitation link': create-invite accepts them; create-user has no such
// input, so for a temporary-password user they are set afterwards from the row menu (Edit details).
// NOT drawn but kept: the temporary-password box (the function needs one).
// The button says what happens: nothing is emailed, the admin gets a link to pass on.
import React, { useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormField, FormError, SelectControl } from '../ui/FormKit.jsx'
import { ShowOnce } from './ShowOnce.jsx'
import { useAuthStore } from '../../stores/authStore.js'
import { useInviteUser } from '../../hooks/useInvitations.js'
import { useCreateUserWithPassword } from '../../hooks/useAccountAdmin.js'
import { INVITE_ROLES, INVITE_DAYS, canInviteRole, buildInviteUrl } from '../../lib/inviteRules.js'
import { checkPassword } from '../../lib/passwordRules.js'
import { PasswordRuleList } from '../auth/PasswordRuleList.jsx'
import { validateMemberForm, buildInvitePayload } from '../../lib/memberForm.js'
import { useTeamMembers } from '../../hooks/useTeam.js'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
function randomPassword() {
  const buf = new Uint32Array(14)
  crypto.getRandomValues(buf)
  return Array.from(buf, (n) => ALPHABET[n % ALPHABET.length]).join('')
}

function Choice({ checked, onSelect, children }) {
  return (
    <button type="button" role="radio" aria-checked={checked} onClick={onSelect}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-ds-13.5
              ${checked ? 'border-teal-600 bg-teal-50 font-semibold text-teal-800' : 'border-gray-300 bg-white font-medium text-gray-700'}`}>
      <span className={`w-4 h-4 rounded-full border-2 box-border ${checked ? 'border-teal-600 bg-[radial-gradient(#0E7C6B_45%,#fff_50%)]' : 'border-faint bg-white'}`} />
      {children}
    </button>
  )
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
  const [department, setDepartment] = useState('')
  const [managerId, setManagerId] = useState('')
  const { data: team = [] } = useTeamMembers()   // active CRM users
  const [submitTried, setSubmitTried] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)   // { kind: 'invite'|'user', ... } — shown once

  const busy = invite.isPending || create.isPending
  const errors = validateMemberForm({ fullName, email, mode, password, checkPassword })

  const submit = async (e) => {
    e.preventDefault()
    setError(''); setSubmitTried(true)
    if (Object.keys(errors).length) return
    try {
      if (mode === 'invite') {
        const r = await invite.mutateAsync(buildInvitePayload({ email, fullName, role, department, managerId }))
        setResult({ kind: 'invite', url: buildInviteUrl(window.location.origin, r.token), email: r.invite.email, expiresAt: r.invite.expiresAt })
      } else {
        const r = await create.mutateAsync({ email: email.trim(), fullName: fullName.trim(), role, password })
        setResult({ kind: 'user', email: r.user.email, password: r.temporaryPassword })
      }
    } catch (err) { setError(err.message) }
  }

  const title = result ? (result.kind === 'invite' ? 'Invitation ready' : 'User created') : 'Add member'
  return (
    <Modal open onClose={onClose} title={title} size="member"
           subtitle={result ? undefined : 'Only Admins can add members.'}>
      <ModalBody>
        {result ? (
          <div className="space-y-4">
            {result.kind === 'invite' ? (
              <ShowOnce label={`Invite link for ${result.email}`} value={result.url}
                note={`Send this link to the person. It works once. It expires on ${new Date(result.expiresAt).toLocaleDateString()} (${INVITE_DAYS} days). You will not be able to see it again. Make a new one from Invitations if needed.`} />
            ) : (
              <ShowOnce label={`Temporary password for ${result.email}`} value={result.password}
                note="They will be asked to choose a new password at first sign in. You will not be able to see this again." />
            )}
            <div className="flex justify-end"><button type="button" className="btn-primary" onClick={onClose}>Done</button></div>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-[18px]" noValidate>
            <div className="grid grid-cols-2 gap-4">
            <FormField label="Full name" required error={errors.fullName} submitTried={submitTried}>
              <input className="input-base" value={fullName} onChange={(e) => setFullName(e.target.value)} disabled={busy} placeholder="Farhana Karim" />
            </FormField>
            <FormField label="Work email" required error={errors.email} submitTried={submitTried}>
              <input type="email" className="input-base" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} placeholder="farhana@company.com" />
            </FormField>
            <FormField label="Role" required>
              <SelectControl value={role} onChange={(e) => setRole(e.target.value)} disabled={busy}>
                {roles.map((r) => <option key={r} value={r}>{r}</option>)}
              </SelectControl>
            </FormField>
            {mode === 'invite' && (
              <FormField label="Department">
                <input className="input-base" value={department} onChange={(e) => setDepartment(e.target.value)} disabled={busy} placeholder="Sales" maxLength={120} />
              </FormField>
            )}
            </div>
            {mode === 'invite' && (
              <FormField label={<>Manager<span className="font-normal text-gray-500"> optional</span></>}>
                <SelectControl value={managerId} onChange={(e) => setManagerId(e.target.value)} disabled={busy}>
                  <option value="">Choose a manager</option>
                  {team.filter((m) => m.name).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </SelectControl>
              </FormField>
            )}

            <div className="flex flex-col gap-1.5">
              <span className="label-base !mb-0">How should they get access?</span>
              {canCreate ? (
                <div className="flex gap-2.5 flex-wrap" role="radiogroup" aria-label="How should they get access?">
                  <Choice checked={mode === 'invite'} onSelect={() => setMode('invite')}>Send invitation link</Choice>
                  <Choice checked={mode === 'create'} onSelect={() => setMode('create')}>Create with temporary password</Choice>
                </div>
              ) : (
                <div className="flex gap-2.5"><Choice checked onSelect={() => {}}>Send invitation link</Choice></div>
              )}
              <p className="text-ds-12.5 text-gray-500">
                {mode === 'invite'
                  ? `You get a one-time link, valid ${INVITE_DAYS} days, where they choose their own password. Nothing is emailed: you pass the link on yourself.`
                  : 'With a temporary password, you share it yourself and they must change it at first sign in.'}
              </p>
            </div>

            {mode === 'create' && (
              <div>
                <FormField label="Temporary password" required error={errors.password} submitTried={submitTried}>
                  <div className="flex gap-2">
                    <input className="input-base flex-1 font-mono text-xs" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} autoComplete="off" />
                    <button type="button" className="btn-secondary shrink-0" onClick={() => setPassword(randomPassword())} disabled={busy}>Generate</button>
                  </div>
                </FormField>
                <div className="mt-2"><PasswordRuleList password={password} email={email} name={fullName} /></div>
              </div>
            )}

            {error && <FormError>{error}</FormError>}
            <div className="flex justify-end gap-2.5 border-t border-gray-200 pt-4">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Working…' : mode === 'invite' ? 'Create invitation link' : 'Create user'}
              </button>
            </div>
          </form>
        )}
      </ModalBody>
    </Modal>
  )
}

export default MemberAddModal
