import React from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'

import { AppLayout }   from './layouts/AppLayout.jsx'
import { AuthLayout }  from './layouts/AuthLayout.jsx'
import { ProtectedRoute } from './router/ProtectedRoute.jsx'
import { GuestRoute }     from './router/GuestRoute.jsx'
import { DefaultRedirect } from './router/DefaultRedirect.jsx'

import { LoginPage }              from './pages/auth/LoginPage.jsx'
import { ForgotPasswordPage }      from './pages/auth/ForgotPasswordPage.jsx'
import { ResetPasswordPage }       from './pages/auth/ResetPasswordPage.jsx'
import { SignupPage }              from './pages/auth/SignupPage.jsx'
import { EmailVerificationPage }   from './pages/auth/EmailVerificationPage.jsx'

import { DashboardPage } from './pages/DashboardPage.jsx'
import { LeadsPage }     from './pages/LeadsPage.jsx'
import { LeadRecordPage } from './pages/LeadRecordPage.jsx'
import { ClientsPage }      from './pages/ClientsPage.jsx'
import { ClientRecordPage } from './pages/ClientRecordPage.jsx'
import { ContactsPage }  from './pages/ContactsPage.jsx'
import { ProspectsPage } from './pages/ProspectsPage.jsx'
import { ProspectRecordPage } from './pages/ProspectRecordPage.jsx'
import { ContactRecordPage } from './pages/ContactRecordPage.jsx'
import { MeetingsPage }  from './pages/MeetingsPage.jsx'
import { MeetingRecordPage } from './pages/MeetingRecordPage.jsx'
import { TasksPage }     from './pages/TasksPage.jsx'
import { TaskRecordPage } from './pages/TaskRecordPage.jsx'
import { OpportunitiesPage } from './pages/OpportunitiesPage.jsx'
import { OppRecordPage } from './pages/OppRecordPage.jsx'
import { AnalyticsPage }       from './pages/AnalyticsPage.jsx'
import { SettingsPage }         from './pages/SettingsPage.jsx'
import { UsersPage }            from './pages/UsersPage.jsx'
import { ModulesPage }          from './pages/ModulesPage.jsx'
import { NotificationsPage }    from './pages/NotificationsPage.jsx'
import { NotFoundPage }         from './pages/NotFoundPage.jsx'

export default function App() {
  return (
    <BrowserRouter>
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
          <Route path="/signup"          element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password"  element={<ResetPasswordPage />} />
          <Route path="/verify-email"    element={<EmailVerificationPage />} />
        </Route>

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
          <Route path="/leads/:id" element={<LeadRecordPage />} />
          <Route path="/contacts"  element={<ContactsPage />} />
          {/* step087 - Prospects, open to every signed-in member like Contacts. */}
          <Route path="/prospects" element={<ProspectsPage />} />
          <Route path="/prospects/:id" element={<ProspectRecordPage />} />
          {/* step043 — the second record route. Same ordering rule as
              /leads/:id: static segment declared first so the file reads
              the way react-router already ranks it. */}
          <Route path="/contacts/:id" element={<ContactRecordPage />} />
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
          <Route path="/clients/:id" element={<ClientRecordPage />} />
          <Route path="/opportunities" element={<OpportunitiesPage />} />
          {/* step045 — the third record route. Same ordering rule as the two
              above: static segment declared first so the file reads the way
              react-router already ranks it. */}
          <Route path="/opportunities/:id" element={<OppRecordPage />} />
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
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}
