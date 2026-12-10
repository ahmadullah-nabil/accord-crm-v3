// ─── SecuritySection ──────────────────────────────────────────────────────────
// step118: live rules are the design's three (10 characters, a letter and a number, matches the confirmation); "Where you are signed
// in" has "Sign out" (this browser) and "Sign out everywhere else" (Supabase signOut scope "others", with an in-app confirm dialog).
// step115b Batch 5: design-reference/settings-security.html - "Change password" (current / new / confirm, Show toggles, the live
// rule list), "This device" (Sign out), and one bar at the bottom (Cancel, Update password).
//
// SAME SERVICE: changePasswordService (re-verifies the current password, then updates it). The RULES for the new password are the
// shared ones in lib/passwordRules.js (10 characters, not your email, not your name, not a very common password) plus the rule the
// service already enforces ("different from your current password"). Before this step the form only checked for 8 characters.
//
// NOT SHOWN (the design draws none of it and none of it did anything real): the stored-only preferences (two-factor "planned",
// login notification emails "planned", preferred auto logout - saved to the profile, never enforced), the "Sign out everywhere"
// and "Delete account" buttons (both were window.alert placeholders). The saved values are left untouched in the database.
import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useChangePassword } from '../../hooks/useSettings.js'
import { signOutOtherDevices } from '../../services/settingsService.js'
import { useConfirm } from '../../hooks/useConfirm.js'
import { useAuthStore } from '../../stores/authStore.js'
import { toast } from '../../stores/toastStore.js'
import { validatePasswordChange } from '../../lib/passwordChange.js'
import { SettingCard, Field } from './SettingsShared.jsx'

const EMPTY = { current: '', next: '', confirm: '' }

function RuleList({ rules, typed }) {
  return (
    <ul className="flex flex-col gap-2 text-ds-13.5 m-0 p-0 list-none" aria-label="Password rules">
      {rules.map((r) => {
        const met = typed && r.ok
        return (
          <li key={r.id} className={`flex gap-2.5 items-center ${met ? 'text-chip-green' : 'text-gray-600'}`}>
            <span aria-hidden="true" className={`flex-shrink-0 w-[18px] h-[18px] rounded-full inline-flex items-center justify-center text-[11px] font-bold ${met ? 'bg-chip-green-bg' : 'bg-chip-grey-bg'}`}>
              {met ? '✓' : ''}
            </span>
            <span className="sr-only">{met ? 'Met: ' : 'Not met: '}</span>
            {r.label}
          </li>
        )
      })}
    </ul>
  )
}

function PasswordInput({ value, onChange, show, onToggle, placeholder, autoComplete, withToggle = true }) {
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        className={`input-base ${withToggle ? 'pr-16' : ''}`}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
      />
      {withToggle && (
        <button type="button" onClick={onToggle} aria-pressed={show}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ds-13 font-semibold text-teal-600 hover:text-teal-700">
          {show ? 'Hide' : 'Show'}
        </button>
      )}
    </div>
  )
}

export function SecuritySection() {
  const passwordMutation = useChangePassword()
  const navigate = useNavigate()
  const ask = useConfirm()
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.logout)

  const [pw, setPw] = useState(EMPTY)
  const [show, setShow] = useState({ current: false, next: false })
  const [tried, setTried] = useState(false)
  const [serverError, setServerError] = useState({})   // { current?, form? }

  const { errors, rules } = validatePasswordChange(pw, { email: user?.email, name: user?.name })
  const shown = (field) => (tried ? errors[field] : undefined) || serverError[field]
  const set = (field) => (e) => { setPw((p) => ({ ...p, [field]: e.target.value })); setServerError({}) }

  const submit = async (e) => {
    e?.preventDefault()
    setTried(true)
    setServerError({})
    if (Object.keys(errors).length) return
    try {
      await passwordMutation.mutateAsync({ currentPassword: pw.current, newPassword: pw.next })
      toast.success('Password updated')
      setPw(EMPTY)
      setTried(false)
    } catch (err) {
      const msg = err?.message || 'Could not update the password. Try again.'
      if (/current password is incorrect/i.test(msg)) setServerError({ current: 'That is not your current password.' })
      else setServerError({ form: msg })
    }
  }

  const signOutOthers = async () => {
    const ok = await ask({
      title: 'Sign out everywhere else?', body: 'Every other browser and device where you are signed in will be signed out. This browser stays signed in.',
      confirmLabel: 'Sign out everywhere else', tone: 'warn',
    })
    if (!ok) return
    try { await signOutOtherDevices(); toast.success('Signed out of every other device') } catch (err) { toast.error(err?.message || 'Could not sign out the other devices. Try again.') }
  }

  const cancel = () => { setPw(EMPTY); setTried(false); setServerError({}) }
  const dirty = Boolean(pw.current || pw.next || pw.confirm)

  return (
    <form onSubmit={submit} noValidate className="contents">
      <SettingCard title="Change password">
        <Field label="Current password" required error={shown('current')}>
          <PasswordInput value={pw.current} onChange={set('current')} show={show.current}
                         onToggle={() => setShow((s) => ({ ...s, current: !s.current }))}
                         placeholder="Current password" autoComplete="current-password" />
        </Field>
        <Field label="New password" required error={shown('next')}>
          <PasswordInput value={pw.next} onChange={set('next')} show={show.next}
                         onToggle={() => setShow((s) => ({ ...s, next: !s.next }))}
                         placeholder="New password" autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password" required error={shown('confirm')}>
          <PasswordInput value={pw.confirm} onChange={set('confirm')} show={show.next} withToggle={false}
                         placeholder="Confirm new password" autoComplete="new-password" />
        </Field>
        <RuleList rules={rules} typed={pw.next.length > 0} />
        {serverError.form && <p role="alert" className="text-ds-13 text-chip-red">{serverError.form}</p>}
      </SettingCard>

      <SettingCard title="Where you are signed in">
        <div className="flex justify-between items-center gap-4 flex-wrap">
          <div className="text-sm"><div className="font-semibold">This browser</div><div className="text-gray-500 text-ds-13">Sign out of Accord CRM here.</div></div>
          <button type="button" className="btn-secondary" onClick={() => { signOut?.(); navigate('/login') }}>Sign out</button>
        </div>
        <div className="flex justify-between items-center gap-4 flex-wrap">
          <div className="text-sm"><div className="font-semibold">Every other device</div><div className="text-gray-500 text-ds-13">Use this if you lost a device or signed in on a shared computer.</div></div>
          <button type="button" className="btn-secondary" onClick={signOutOthers}>Sign out everywhere else</button>
        </div>
      </SettingCard>

      <div className="flex justify-end items-center gap-2.5 pt-3.5 pb-1.5">
        <button type="button" className="btn-secondary" onClick={cancel} disabled={passwordMutation.isPending}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={passwordMutation.isPending}>
          {passwordMutation.isPending ? 'Updating…' : 'Update password'}
        </button>
      </div>
    </form>
  )
}

export default SecuritySection
