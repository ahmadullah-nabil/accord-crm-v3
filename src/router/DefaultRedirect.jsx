// ─── Default Landing Route ────────────────────────────────────────────────────
//
// Honours Settings → Preferences → "Open this page first" (step118: stored per person in user_preferences).
//
// Mounted at "/". Login and the guest redirect both send the user here rather than hardcoding /dashboard, so the
// stored preference decides where the session starts. Falls back to /dashboard while the preference is loading
// would bounce, so a brief spinner is shown until it has been read (an unreadable row gives the defaults).

import React from 'react'
import { Navigate } from 'react-router-dom'
import { useUserPrefsStore } from '../stores/userPrefsStore.js'
import { useAuthStore } from '../stores/authStore.js'
import { firstPagePath } from '../lib/userPrefs.js'
import { PageSpinner } from '../components/ui/Spinner.jsx'

export function DefaultRedirect() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const loaded = useUserPrefsStore((s) => s.loaded)
  const prefs = useUserPrefsStore((s) => s.preferences)

  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (!loaded) return <PageSpinner />
  return <Navigate to={firstPagePath(prefs)} replace />
}

export default DefaultRedirect
