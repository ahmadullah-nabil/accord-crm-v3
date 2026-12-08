// ─── ForcePasswordChangePage ──────────────────────────────────────────────────
// step106. The ONLY thing a person with a temporary password can see, on every route. No app
// shell, no sidebar, no data loaded (it replaces the whole protected tree in ProtectedRoute).
// Order matters: 1. supabase.auth.updateUser({ password }); 2. clear-must-change (the server
// clears the flag only if that password really works); 3. refresh the session; 4. dashboard.
// A failure at any step leaves the flag on.
import React, { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuthStore } from '../../stores/authStore.js'
import { clearMustChange } from '../../services/accountAdminService.js'
import { checkPassword } from '../../lib/passwordRules.js'
import { runPasswordChange } from '../../lib/passwordGate.js'
import { PasswordField, AuthAlert, AuthSubmitButton } from '../../components/auth/AuthShared.jsx'
import { PasswordRuleList } from '../../components/auth/PasswordRuleList.jsx'
import { AuthLayout } from '../../layouts/AuthLayout.jsx'

export function ForcePasswordChangePage() {
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    const chk = checkPassword(password, { email: user?.email, name: user?.name })
    if (!chk.ok) { setError(chk.message); return }
    if (password !== confirm) { setError('The two passwords do not match.'); return }
    setBusy(true)
    const res = await runPasswordChange({
      updatePassword: async () => {
        const { error: upErr } = await supabase.auth.updateUser({ password })
        if (upErr) throw new Error(/different from the old/i.test(upErr.message) ? 'Choose a password different from the temporary one.' : (upErr.message || 'Could not change your password.'))
      },
      clearFlag: () => clearMustChange(password),             // the flag stays on if this fails
      refreshSession: () => supabase.auth.refreshSession(),   // new token, same person
    })
    if (res.ok) {
      useAuthStore.getState().updateUser({ mustChangePassword: false })
      window.location.replace('/')                            // a clean start on the default page
      return
    }
    setError(res.step === 'update'
      ? res.error.message
      : `${res.error.message} Your password may have been changed: if so, sign out and sign in with the new one, then try again.`)
    setBusy(false)
  }

  return (
    <AuthLayout>
      <h1 className="font-display font-semibold text-gray-900 text-h1 text-center mb-1">Set your new password</h1>
      <p className="text-sm text-gray-500 text-center mb-6">You signed in with a temporary password. Choose your own to continue.</p>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <PasswordField label="New password" id="new-password" value={password} autoComplete="new-password"
          onChange={(e) => { setPassword(e.target.value); setError('') }} disabled={busy} inputClassName="min-h-11" toggleTabbable />
        <PasswordRuleList password={password} email={user?.email} name={user?.name} />
        <PasswordField label="Confirm new password" id="confirm-password" value={confirm} autoComplete="new-password"
          onChange={(e) => { setConfirm(e.target.value); setError('') }} disabled={busy} inputClassName="min-h-11" toggleTabbable />
        <div aria-live="polite">{error && <AuthAlert type="error" message={error} />}</div>
        <AuthSubmitButton isLoading={busy} label="Save password" loadingLabel="Saving…" icon={ArrowRight} className="min-h-12" />
      </form>
      <p className="text-sm text-center mt-6">
        <button type="button" onClick={() => logout()} className="text-gray-500 hover:text-gray-900 underline">Sign out</button>
      </p>
    </AuthLayout>
  )
}

export default ForcePasswordChangePage
