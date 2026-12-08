// ─── AuthLayout ───────────────────────────────────────────────────────────────
//
// step098. One centered card on the lightest page gray, with both company logos
// on top. Replaces the step068 two-pane split (form pane + dark brand panel with
// marketing points). No footer or copyright line outside the card. Shared by
// /login, /signup, /forgot-password, /reset-password and /verify-email; each page
// keeps its own heading, form and logic and renders inside the card.

import React from 'react'
import { Outlet } from 'react-router-dom'
import { AuthLogos } from '../components/auth/AuthLogos.jsx'

export function AuthLayout({ children }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <main className="w-full max-w-[26rem] bg-white border border-gray-200 rounded-3xl
                       pt-10 px-6 pb-8 sm:px-9 sm:pb-9">
        <AuthLogos />
        {children ?? <Outlet />}
      </main>
    </div>
  )
}

export default AuthLayout
