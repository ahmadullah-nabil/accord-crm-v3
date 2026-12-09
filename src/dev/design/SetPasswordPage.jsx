// step115b: dev-only host for design-reference/set-password.html: the real forced-change page, shown without the gate.
import React, { useEffect } from 'react'
import { useAuthStore } from '../../stores/authStore.js'
import ForcePasswordChangePage from '../../pages/auth/ForcePasswordChangePage.jsx'

export default function SetPasswordPage() {
  useEffect(() => { useAuthStore.getState().updateUser?.({ name: 'Farhana Akter' }) }, [])
  return <ForcePasswordChangePage />
}
