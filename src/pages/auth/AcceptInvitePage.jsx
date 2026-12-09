// ─── AcceptInvitePage ─────────────────────────────────────────────────────────
// step106. /accept-invite?token=…  The ONLY way to join without an Admin creating you.
// 1. asks the server for a safe preview (name, company, role, expiry), 2. password twice,
// 3. the server creates the account, 4. we sign in, make the stored company the invited one and
// go to the dashboard. Someone already signed in is signed out first, and told so.
import React, { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient.js'
import { useAuthStore } from '../../stores/authStore.js'
import { previewInvite, acceptInvite } from '../../services/accountAdminService.js'
import { tokenFromSearch, INVALID_LINK_MESSAGE } from '../../lib/inviteRules.js'
import { checkPassword } from '../../lib/passwordRules.js'
import { PasswordField, AuthAlert, AuthSubmitButton } from '../../components/auth/AuthShared.jsx'
import { PasswordRuleList } from '../../components/auth/PasswordRuleList.jsx'
import { AuthLayout } from '../../layouts/AuthLayout.jsx'
import { PageSpinner } from '../../components/ui/Spinner.jsx'

function AcceptInviteBody() {
  const { search } = useLocation()
  const navigate = useNavigate()
  const token = tokenFromSearch(search)
  const { isAuthenticated, isBootstrapping, logout, login } = useAuthStore()

  const [state, setState] = useState('loading')   // loading | ready | invalid | done
  const [info, setInfo] = useState(null)
  const [signedOutNote, setSignedOutNote] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [existingNote, setExistingNote] = useState('')

  // Someone else signed in on this browser: sign them out first (and say so).
  useEffect(() => {
    if (isBootstrapping || !isAuthenticated) return
    setSignedOutNote(true)
    logout()
  }, [isBootstrapping, isAuthenticated, logout])

  useEffect(() => {
    if (isBootstrapping || isAuthenticated) return
    if (!token) { setState('invalid'); return }
    let alive = true
    previewInvite(token)
      .then((d) => { if (alive) { setInfo(d); setState('ready') } })
      .catch((e) => { if (alive) { setError(e?.code === 'rate_limited' ? e.message : ''); setState('invalid') } })
    return () => { alive = false }
  }, [token, isBootstrapping, isAuthenticated])

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    const chk = checkPassword(password, { name: info?.fullName })
    if (!chk.ok) { setError(chk.message); return }
    if (password !== confirm) { setError('The two passwords do not match.'); return }
    setBusy(true)
    try {
      const res = await acceptInvite(token, password)
      if (res.existing) {
        // Already had an account: nothing about their password changed. Normal sign-in.
        setExistingNote(`You have been added to ${res.company}. Sign in with your usual password.`)
        setState('done')
        return
      }
      const r = await login(res.email, password, false)
      if (!r.success) { setState('done'); setExistingNote('Your account is ready. Sign in with the password you just set.'); return }
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally { setBusy(false) }
  }

  if (isBootstrapping) return <PageSpinner />

  if (state === 'loading') return <PageSpinner />
  if (state === 'invalid') {
    return (
      <div className="flex flex-col gap-[18px]">
        <h1 className="m-0 text-2xl font-bold text-gray-900">Invitation</h1>
        <AuthAlert type="error" message={error || INVALID_LINK_MESSAGE} />
        <p className="text-sm text-center">
          <button type="button" className="font-semibold text-teal-600 hover:text-teal-700" onClick={() => navigate('/login')}>Go to sign in</button>
        </p>
      </div>
    )
  }
  if (state === 'done') {
    return (
      <div className="flex flex-col gap-[18px]">
        <h1 className="m-0 text-2xl font-bold text-gray-900">All set</h1>
        <AuthAlert type="success" message={existingNote} />
        <p className="text-sm text-center">
          <button type="button" className="font-semibold text-teal-600 hover:text-teal-700" onClick={() => navigate('/login', { replace: true })}>Go to sign in</button>
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-[18px]">
      <div>
      <h1 className="m-0 text-2xl font-bold text-gray-900">
        Welcome{info?.fullName ? `, ${info.fullName}` : ''}
      </h1>
      <p className="text-ds-13.5 text-gray-500 mt-1">
        Set a password to join <strong className="text-gray-900">{info?.company}</strong> as {info?.role}.
      </p>
      </div>
      {signedOutNote && <div><AuthAlert type="info" message="You were signed out of the account that was open in this browser, so you can join with this invitation." /></div>}

      <form onSubmit={submit} className="flex flex-col gap-[18px]" noValidate>
        <PasswordField label="Password" id="invite-password" value={password} autoComplete="new-password"
          onChange={(e) => { setPassword(e.target.value); setError('') }} disabled={busy} inputClassName="min-h-11" toggleTabbable />
        <PasswordField label="Confirm password" id="invite-confirm" value={confirm} autoComplete="new-password"
          onChange={(e) => { setConfirm(e.target.value); setError('') }} disabled={busy} inputClassName="min-h-11" showToggle={false} />
        <PasswordRuleList password={password} name={info?.fullName} />
        <div aria-live="polite" className="contents">{error && <AuthAlert type="error" message={error} />}</div>
        <AuthSubmitButton isLoading={busy} label="Create account" loadingLabel="Creating…" className="min-h-12" />
      </form>
    </div>
  )
}

export function AcceptInvitePage() {
  return <AuthLayout><AcceptInviteBody /></AuthLayout>
}

export default AcceptInvitePage
