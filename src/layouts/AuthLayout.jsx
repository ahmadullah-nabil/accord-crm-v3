// ─── AuthLayout ───────────────────────────────────────────────────────────────
//
// step098. One centered card on the lightest page gray, with both company logos
// on top. Replaces the step068 two-pane split (form pane + dark brand panel with
// marketing points). No footer or copyright line outside the card. Shared by
// /login, /signup, /forgot-password, /reset-password and /verify-email; each page
// keeps its own heading, form and logic and renders inside the card.

import React from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { AuthLogos } from '../components/auth/AuthLogos.jsx'

// The designs centre the card in a 820 / 860 / 900 px tall frame (forgot / sign-in / set-password).
const frameHeight = (p) => (p.startsWith('/forgot-password') ? 'min-h-[820px]' : p.startsWith('/login') ? 'min-h-[860px]' : 'min-h-[900px]')

export function AuthLayout({ children }) {
  const { pathname } = useLocation()
  return (
    <div className={`${frameHeight(pathname)} box-border flex flex-col items-center justify-center gap-5 bg-gray-50 p-10`}>
      {/* step115: 16px card, 48px controls and the quiet footer line from the design */}
      <main className="w-full max-w-[27.5rem] box-border bg-white border border-gray-200 rounded-[1rem] p-6 sm:p-9
                       flex flex-col gap-[18px]
                       [&_.input-base]:min-h-12 [&_.input-base]:text-ds-15 [&_.input-base]:py-0 [&_.btn-primary]:min-h-12 [&_.btn-primary]:w-full [&_.btn-primary]:text-ds-15">
        <AuthLogos />
        {children ?? <Outlet />}
      </main>
      <p className="text-ds-12.5 text-gray-500">Accord CRM</p>
    </div>
  )
}

export default AuthLayout
