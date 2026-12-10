// ─── MemberAddModal ───────────────────────────────────────────────────────────
// step118: design-reference/add-member-dialog.html. Full name, Work email, Role, Department, Manager (optional), then three ways in:
//   email   "Email the invitation"            create-invite with sendEmail: the person gets an email from the company mailbox with a
//                                             single-use link (7 days). Success: "Invitation sent". If the email fails the invitation
//                                             still exists: "Member added, email not sent" (Copy link, Try email again).
//   link    "Copy an invitation link"          create-invite as before: nothing is emailed; the link is shown once.
//   create  "Create with a temporary password" create-user (Admin only): you share the password, they must change it at first sign-in.
// Department and Manager travel with every way (create-user takes them too; if that step fails the member exists and the answer says
// so: set them from the member panel).
import React, { useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormField, FormError, SelectControl } from '../ui/FormKit.jsx'
import { ShowOnce } from './ShowOnce.jsx'
import { InviteResultDialog } from './InviteResultDialog.jsx'
import { useAuthStore } from '../../stores/authStore.js'
import { useInviteUser, useReissueInvite } from '../../hooks/useInvitations.js'
import { useCreateUserWithPassword } from '../../hooks/useAccountAdmin.js'
import { INVITE_ROLES, canInviteRole, buildInviteUrl } from '../../lib/inviteRules.js'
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

const WAYS = [
  { id: 'email',  title: 'Email the invitation',            text: 'They get an email from your company mailbox with a link where they choose their own password.' },
  { id: 'link',   title: 'Copy an invitation link',         text: 'Nothing is emailed. You share the link yourself. It works once and expires in 7 days.' },
  { id: 'create', title: 'Create with a temporary password', text: 'You share the password yourself. They must change it at first sign in.', adminOnly: true },
]
const SUBMIT = { email: 'Send invitation', link: 'Create invitation link', create: 'Create user' }

function Way({ way, checked, onSelect, disabled }) {
  return (
    <button type="button" role="radio" aria-checked={checked} onClick={onSelect} disabled={disabled}
            className={`flex gap-3 items-start text-left w-full p-3.5 rounded-xl border ${checked ? 'border-teal-600 bg-teal-50' : 'border-gray-300 bg-white hover:bg-gray-50'}`}>
      <span aria-hidden="true" className={`mt-0.5 flex-none w-4 h-4 rounded-full border-2 box-border ${checked ? 'border-teal-600 bg-[radial-gradient(#0E7C6B_45%,#fff_50%)]' : 'border-faint bg-white'}`} />
      <span className="min-w-0">
        <span className={`block text-ds-14 ${checked ? 'font-semibold text-teal-800' : 'font-semibold text-gray-900'}`}>{way.title}</span>
        <span className="block text-ds-12.5 text-gray-500 mt-0.5">{way.text}</span>
      </span>
    </button>
  )
}

export function MemberAddModal({ onClose }) {
  const me = useAuthStore((s) => s.user)
  const roles = INVITE_ROLES.filter((r) => canInviteRole(me?.role, r))
  const canCreate = me?.role === 'Admin'
  const invite = useInviteUser()
  const reissue = useReissueInvite()
  const create = useCreateUserWithPassword()

  const [mode, setMode] = useState('email')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState(roles.includes('Employee') ? 'Employee' : roles[0])
  const [password, setPassword] = useState('')
  const [department, setDepartment] = useState('')
  const [managerId, setManagerId] = useState('')
  const { data: team = [] } = useTeamMembers()
  const [submitTried, setSubmitTried] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)   // shown once: { kind: 'sent' | 'notSent' | 'link' | 'user', ... }
  const [tryError, setTryError] = useState('')

  const busy = invite.isPending || create.isPending
  const errors = validateMemberForm({ fullName, email, mode, password, checkPassword })

  const toResult = (r, sendEmail) => {
    const base = { url: buildInviteUrl(window.location.origin, r.token), email: r.invite.email, expiresAt: r.invite.expiresAt, id: r.invite.id }
    if (!sendEmail) return { ...base, kind: 'link' }
    return r.email?.sent ? { ...base, kind: 'sent' } : { ...base, kind: 'notSent', reason: r.email?.error }
  }

  const submit = async (e) => {
    e.preventDefault()
    setError(''); setSubmitTried(true)
    if (Object.keys(errors).length) return
    try {
      if (mode === 'create') {
        const r = await create.mutateAsync({ email: email.trim(), fullName: fullName.trim(), role, password, department: department.trim(), managerId })
        setResult({ kind: 'user', email: r.user.email, password: r.temporaryPassword, profileUpdated: r.profileUpdated !== false })
      } else {
        const sendEmail = mode === 'email'
        const r = await invite.mutateAsync(buildInvitePayload({ email, fullName, role, department, managerId, sendEmail }))
        setResult(toResult(r, sendEmail))
      }
    } catch (err) { setError(err.message) }
  }

  const tryAgain = async () => {
    setTryError('')
    try {
      const r = await reissue.mutateAsync({ id: result.id, sendEmail: true })
      setResult(toResult(r, true))
    } catch (err) { setTryError(err.message) }
  }

  if (result && result.kind !== 'user') {
    return <InviteResultDialog {...result} title={result.kind === 'link' ? 'Invitation ready' : undefined} onTryAgain={tryAgain} trying={reissue.isPending} tryError={tryError} onClose={onClose} />
  }
  if (result) {
    return (
      <Modal open onClose={onClose} title="User created" size="member">
        <ModalBody>
          <div className="space-y-4">
            <ShowOnce label={`Temporary password for ${result.email}`} value={result.password}
              note="They will be asked to choose a new password at first sign in. You will not be able to see this again." />
            {!result.profileUpdated && <p className="text-ds-13 text-chip-amber m-0">Department or manager could not be saved. Set them from the member panel (Edit details).</p>}
            <div className="flex justify-end"><button type="button" className="btn-primary" onClick={onClose}>Done</button></div>
          </div>
        </ModalBody>
      </Modal>
    )
  }

  return (
    <Modal open onClose={onClose} title="Add member" subtitle="Only Admins can add members." size="member" sheet>
      <ModalBody>
        <form onSubmit={submit} className="flex flex-col gap-[18px]" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Full name" required error={errors.fullName} submitTried={submitTried}>
              <input className="input-base" value={fullName} onChange={(e) => setFullName(e.target.value)} disabled={busy} placeholder="Farhana Karim" />
            </FormField>
            <FormField label="Work email" required error={errors.email} submitTried={submitTried}>
              <input type="email" className="input-base" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} placeholder="farhana@company.com" />
            </FormField>
            <FormField label="Role" required>
              <SelectControl aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)} disabled={busy}>
                {roles.map((r) => <option key={r} value={r}>{r}</option>)}
              </SelectControl>
            </FormField>
            <FormField label="Department">
              <input className="input-base" value={department} onChange={(e) => setDepartment(e.target.value)} disabled={busy} placeholder="Sales" maxLength={120} />
            </FormField>
          </div>
          <FormField label={<>Manager<span className="font-normal text-gray-500"> optional</span></>}>
            <SelectControl aria-label="Manager" value={managerId} onChange={(e) => setManagerId(e.target.value)} disabled={busy}>
              <option value="">Choose a manager</option>
              {team.filter((m) => m.name).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </SelectControl>
          </FormField>

          <div className="flex flex-col gap-2">
            <span className="label-base !mb-0">How should they get access?</span>
            <div className="flex flex-col gap-2" role="radiogroup" aria-label="How should they get access?">
              {WAYS.filter((w) => !w.adminOnly || canCreate).map((w) => <Way key={w.id} way={w} checked={mode === w.id} onSelect={() => setMode(w.id)} disabled={busy} />)}
            </div>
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
            <button type="button" className="btn-secondary min-h-11" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="btn-primary min-h-11" disabled={busy}>{busy ? 'Working…' : SUBMIT[mode]}</button>
          </div>
        </form>
      </ModalBody>
    </Modal>
  )
}

export default MemberAddModal
