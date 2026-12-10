import React, { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'

import { AppLayout }   from './layouts/AppLayout.jsx'
import { AuthLayout }  from './layouts/AuthLayout.jsx'
import { ProtectedRoute } from './router/ProtectedRoute.jsx'
import { GuestRoute }     from './router/GuestRoute.jsx'
import { DefaultRedirect } from './router/DefaultRedirect.jsx'
import { useUserPrefsLoader } from './hooks/useUserPrefs.js'
import { useTeamMembers } from './hooks/useTeam.js'
import { useCompanySettings } from './hooks/useSettings.js'
import { useAvatarStore } from './stores/avatarStore.js'
import { setCompanyDefaults } from './lib/companyDefaults.js'
import { useAuthStore } from './stores/authStore.js'
import { gateDecision } from './lib/passwordGate.js'
import { ForcePasswordChangePage } from './pages/auth/ForcePasswordChangePage.jsx'

import { LoginPage }              from './pages/auth/LoginPage.jsx'
import { ForgotPasswordPage }      from './pages/auth/ForgotPasswordPage.jsx'
import { ResetPasswordPage }       from './pages/auth/ResetPasswordPage.jsx'
import { AcceptInvitePage }        from './pages/auth/AcceptInvitePage.jsx'
import { MeetingRsvpPage }        from './pages/MeetingRsvpPage.jsx'
import { EmailVerificationPage }   from './pages/auth/EmailVerificationPage.jsx'

import { DashboardPage } from './pages/DashboardPage.jsx'
import { LeadsPage }     from './pages/LeadsPage.jsx'
import { LeadRecordPage } from './pages/LeadRecordPage.jsx'
import { LeadFormPage } from './pages/LeadFormPage.jsx'
import { ClientFormPage } from './pages/ClientFormPage.jsx'
import { ClientsPage }      from './pages/ClientsPage.jsx'
import { ClientRecordPage } from './pages/ClientRecordPage.jsx'
import { ProspectsPage } from './pages/ProspectsPage.jsx'
import { ProspectRecordPage } from './pages/ProspectRecordPage.jsx'
import { MeetingsPage }  from './pages/MeetingsPage.jsx'
import { MeetingRecordPage } from './pages/MeetingRecordPage.jsx'
import { TasksPage }     from './pages/TasksPage.jsx'
import { TaskRecordPage } from './pages/TaskRecordPage.jsx'
import { AnalyticsPage }       from './pages/AnalyticsPage.jsx'
import { SettingsPage }         from './pages/SettingsPage.jsx'
import { UsersPage }            from './pages/UsersPage.jsx'
import { ModulesPage }          from './pages/ModulesPage.jsx'
import { NotificationsPage }    from './pages/NotificationsPage.jsx'
import { NotFoundPage }         from './pages/NotFoundPage.jsx'

// step115b: dev-only design harness route; folded away in production builds (MODE is never 'design' there).
const DesignEntry = import.meta.env.MODE === 'design' ? React.lazy(() => import('./dev/design/DesignEntry.jsx')) : null
const DesignSetPassword = import.meta.env.MODE === 'design' ? React.lazy(() => import('./dev/design/SetPasswordPage.jsx')) : null
const DesignStates = import.meta.env.MODE === 'design' ? React.lazy(() => import('./dev/design/StatesPage.jsx')) : null

// step106: even an unknown address shows only the Set-new-password page to a person who must change it.
function GateOnly({ children }) {
  const { isAuthenticated, user } = useAuthStore()
  return gateDecision({ isAuthenticated, mustChange: user?.mustChangePassword }) === 'force-change'
    ? <ForcePasswordChangePage /> : children
}

// step118: the person's notification switches and preferences load once per sign-in, for the whole app (the "/" redirect needs them too).
function PrefsLoader() {
  useUserPrefsLoader()
  // Profile photos by name (Avatar) and the company's default currency and VAT rate (plain code reads them from lib/companyDefaults.js).
  const { data: members } = useTeamMembers()
  const { data: company } = useCompanySettings()
  useEffect(() => { useAvatarStore.getState().setFromMembers(members) }, [members])
  useEffect(() => { setCompanyDefaults({ currency: company?.currency, vatRate: company?.defaultVatRate }) }, [company?.currency, company?.defaultVatRate])
  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <PrefsLoader />
      <Routes>
        {/* Root redirect — honours Settings → Preferences → default module */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <DefaultRedirect />
            </ProtectedRoute>
          }
        />

        {/* Auth routes — redirect to dashboard if logged in */}
        <Route
          element={
            <GuestRoute>
              <AuthLayout />
            </GuestRoute>
          }
        >
          <Route path="/login"           element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password"  element={<ResetPasswordPage />} />
          <Route path="/verify-email"    element={<EmailVerificationPage />} />
        </Route>

        {/* step106: sign-up is closed. /signup goes to sign in with a plain note; an invite link is
            the only way in, and it must work whoever is (or is not) signed in, so it sits outside
            GuestRoute. */}
        <Route path="/signup" element={<Navigate to="/login" replace state={{ notice: 'Access is by invitation. Ask your admin for a link.' }} />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />
        {/* step116: answer link from a meeting email. Public (no sign-in): confirm-to-record page. */}
        <Route path="/meeting-rsvp" element={<MeetingRsvpPage />} />

        {/* Protected app routes */}
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/leads"     element={<LeadsPage />} />
          {/* step042 — the first REAL record route. Declared AFTER /leads so
              the static segment wins; react-router v6 ranks static above
              dynamic regardless, but the order also reads correctly. */}
          <Route path="/leads/new" element={<LeadFormPage />} />
          <Route path="/leads/:id/edit" element={<LeadFormPage />} />
          <Route path="/leads/:id" element={<LeadRecordPage />} />
          <Route path="/contacts"  element={<Navigate to="/dashboard" replace />} />
          {/* step087 - Prospects, open to every signed-in member like Contacts. */}
          <Route path="/prospects" element={<ProspectsPage />} />
          <Route path="/prospects/:id" element={<ProspectRecordPage />} />
          {/* step043 — the second record route. Same ordering rule as
              /leads/:id: static segment declared first so the file reads
              the way react-router already ranks it. */}
          <Route path="/contacts/:id" element={<Navigate to="/dashboard" replace />} />
          <Route path="/meetings"  element={<MeetingsPage />} />
          {/* step048 — the fifth and last record route. Same ordering rule
              as the four above. */}
          <Route path="/meetings/:id" element={<MeetingRecordPage />} />
          <Route path="/tasks"     element={<TasksPage />} />
          {/* step047 — the fourth record route. Same ordering rule as the
              three above: static segment declared first so the file reads
              the way react-router already ranks it. */}
          <Route path="/tasks/:id" element={<TaskRecordPage />} />
          {/* step071 — Clients, with the same static-before-dynamic record route. */}
          <Route path="/clients"     element={<ClientsPage />} />
          <Route path="/clients/new" element={<ClientFormPage />} />
          <Route path="/clients/:id/edit" element={<ClientFormPage />} />
          <Route path="/clients/:id" element={<ClientRecordPage />} />
          <Route path="/opportunities" element={<Navigate to="/dashboard" replace />} />
          {/* step045 — the third record route. Same ordering rule as the two
              above: static segment declared first so the file reads the way
              react-router already ranks it. */}
          <Route path="/opportunities/:id" element={<Navigate to="/dashboard" replace />} />
          <Route path="/analytics"      element={<AnalyticsPage />} />
          <Route path="/notifications"  element={<NotificationsPage />} />

          {/* Admin-only routes — redirect to /dashboard for non-admins */}
          <Route
            path="/settings"
            element={
              <ProtectedRoute allowedRoles={['Admin']}>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/modules"
            element={
              <ProtectedRoute allowedRoles={['Admin']}>
                <ModulesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/users"
            element={
              <ProtectedRoute allowedRoles={['Admin']}>
                <UsersPage />
              </ProtectedRoute>
            }
          />
        </Route>

        {/* 404 */}
        {DesignSetPassword && <Route path="/__design-set-password" element={<React.Suspense fallback={null}><DesignSetPassword /></React.Suspense>} />}
        {DesignStates && <Route path="/__design-states" element={<React.Suspense fallback={null}><DesignStates /></React.Suspense>} />}
        {DesignEntry && <Route path="/__design/:screen" element={<React.Suspense fallback={null}><DesignEntry /></React.Suspense>} />}
        <Route path="*" element={<GateOnly><NotFoundPage /></GateOnly>} />
      </Routes>
    </BrowserRouter>
  )
}
