// ─── LoginPage ────────────────────────────────────────────────────────────────
//
// step098. Visual redesign only: centered card (AuthLayout), no subtitle, no
// sign-up link ("Need access? Ask your workspace admin."). Sign-in, error
// handling, redirects and Remember me are unchanged; /signup still exists.

import React, { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../../stores/authStore.js'
import {
  AuthField, PasswordField, AuthAlert, RememberMe, AuthSubmitButton,
} from '../../components/auth/AuthShared.jsx'

export function LoginPage() {
  const [email,      setEmail]      = useState('')
  const [password,   setPassword]   = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [formError,  setFormError]  = useState('')

  const { login, isLoading, error, clearError } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  // '/' resolves the stored default-module preference via DefaultRedirect
  const from     = location.state?.from?.pathname || '/'
  // step106: /signup redirects here (access is by invitation only)
  const notice   = location.state?.notice || ''

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')

    if (!email.trim())    { setFormError('Email is required.');    return }
    if (!password.trim()) { setFormError('Password is required.'); return }

    const result = await login(email.trim().toLowerCase(), password, rememberMe)

    if (result.success) {
      navigate(from, { replace: true })
    } else if (result.needsVerification) {
      navigate('/verify-email')
    }
  }

  const displayError = formError || error

  return (
    <div className="flex flex-col gap-[18px]">
      <div className="text-center">
        <h1 className="m-0 text-2xl font-bold text-gray-900">Sign in</h1>
        <p className="text-ds-13.5 text-gray-500 mt-1">Use your work email and password</p>
      </div>

      {notice && <div className="mb-4"><AuthAlert type="info" message={notice} /></div>}

      <form onSubmit={handleSubmit} className="flex flex-col gap-[18px]" noValidate>
        <AuthField label="Email address" id="email">
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setFormError(''); clearError() }}
            placeholder="you@company.com"
            disabled={isLoading}
            className="min-h-11"
          />
        </AuthField>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="password" className="label-base mb-0">Password</label>
            <Link
              to="/forgot-password"
              className="text-ds-13 font-semibold text-teal-600 hover:text-teal-700 underline"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordField
            id="password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); setFormError(''); clearError() }}
            disabled={isLoading}
            autoComplete="current-password"
            placeholder="Password"
            inputClassName="min-h-11"
            toggleTabbable
          />
        </div>

        <RememberMe checked={rememberMe} onChange={setRememberMe} />

        {/* Always rendered so the message is announced when it appears. */}
        <div aria-live="polite" className="contents">
          {displayError && <AuthAlert type="error" message={displayError} />}
        </div>

        <AuthSubmitButton
          isLoading={isLoading}
          label="Sign in"
          loadingLabel="Signing in…"
          className="min-h-12"
        />
      </form>

      {/* step098: the sign-up link is gone from here (route and page untouched). */}
      <p className="text-ds-13.5 text-gray-500 text-center">
        Need access? Ask your workspace admin. If you received an invitation, open the link in your email.
      </p>
    </div>
  )
}

export default LoginPage
