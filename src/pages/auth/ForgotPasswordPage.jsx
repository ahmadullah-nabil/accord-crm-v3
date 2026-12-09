import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuthStore } from '../../stores/authStore.js'
import {
  AuthField, AuthAlert, AuthSubmitButton,
} from '../../components/auth/AuthShared.jsx'

export function ForgotPasswordPage() {
  const [email,     setEmail]     = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [formError, setFormError] = useState('')

  const { forgotPassword, isLoading, error, clearError } = useAuthStore()

  // ── The bug this page was reported for ────────────────────────────────────
  // "the mail comes but it reloads back to the forgot-password form."
  //
  // Nothing was wrong HERE. `forgotPassword` always returns { success: true }
  // and this always called setSubmitted(true). The problem was that
  // GuestRoute read the same `isLoading` flag the store sets while the request
  // is in flight, so it swapped this whole page for a spinner — UNMOUNTING it
  // — and remounted it fresh when the request resolved. `submitted` was being
  // set on a component that no longer existed.
  //
  // Fixed in step068 by splitting the store flag: GuestRoute now reads
  // `isBootstrapping`, which only initialize() writes. See authStore.js.
  // This page is unchanged in behaviour; only its styling moved.
  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')

    if (!email.trim()) { setFormError('Email is required.'); return }
    if (!/\S+@\S+\.\S+/.test(email)) { setFormError('Enter a valid email address.'); return }

    const result = await forgotPassword(email.trim().toLowerCase())
    if (result.success) setSubmitted(true)
  }

  // ── Success state ─────────────────────────────────────────────────────────
  if (submitted) {
    return (
      <div className="flex flex-col gap-[18px]">
        <div>
        <h1 className="m-0 text-2xl font-bold text-gray-900">Check your inbox</h1>
        <p className="text-ds-13.5 text-gray-500 mt-1">
          If an account exists for <span className="text-gray-900 font-medium">{email}</span>,
          a password reset link is on its way. It expires in one hour.
        </p>
        <p className="text-ds-13 text-gray-500 mt-3">
          Nothing after a few minutes? Check spam, and confirm the address is
          the one your workspace was set up with.
        </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <Link to="/login" className="btn-primary inline-flex w-full justify-center">
            Back to sign in
          </Link>
          <button
            type="button"
            onClick={() => { setSubmitted(false); setEmail(''); clearError() }}
            className="btn-secondary w-full text-sm"
          >
            Try a different email
          </button>
        </div>
      </div>
    )
  }

  const displayError = formError || error

  return (
    <div className="flex flex-col gap-[18px]">
      {/* Heading */}
      <div>
        <h1 className="m-0 text-2xl font-bold text-gray-900">Reset your password</h1>
        <p className="text-ds-13.5 text-gray-500 mt-1">
          Enter your work email and we will send you a reset link.
        </p>
      </div>

      {/* Error */}
      {displayError && <AuthAlert type="error" message={displayError} />}

      <form onSubmit={handleSubmit} className="flex flex-col gap-[18px]" noValidate>
        <AuthField label="Email address" id="email">
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setFormError(''); clearError() }}
            placeholder="you@company.com"
            disabled={isLoading}
          />
        </AuthField>

        <AuthSubmitButton
          isLoading={isLoading}
          label="Send reset link"
          loadingLabel="Sending…"
        />
      </form>

      {/* Back link */}
      <Link to="/login" className="text-sm font-semibold text-teal-600 hover:text-teal-700">
        ← Back to sign in
      </Link>
    </div>
  )
}

export default ForgotPasswordPage
