// ─── SettingsPage ─────────────────────────────────────────────────────────────
// step118: left rail YOU (Profile, Notifications, Appearance, Security, Preferences) and WORKSPACE (Company, Email sending; Admins),
// content on the right (max 760px). On a phone the rail is a section selector. The Integrations page is gone: its old address
// (/settings?section=integrations, which the OAuth callback also returns to) opens Email sending for Admins and Profile for others.
// `settingsStore` owns the open section; the URL is read once on mount (see step058: one owner, not two).

import React from 'react'
import { useSettingsStore }       from '../stores/settingsStore.js'
import { useSettingsPermissions } from '../hooks/usePermissions.js'
import { useAuthStore }           from '../stores/authStore.js'
import { isAdmin }                from '../lib/permissions.js'
import { SettingsSidebar }        from '../components/settings/SettingsSidebar.jsx'
import { ProfileSection }         from '../components/settings/ProfileSection.jsx'
import { CompanySection }         from '../components/settings/CompanySection.jsx'
import { NotificationsSection }   from '../components/settings/NotificationsSection.jsx'
import { AppearanceSection }      from '../components/settings/AppearanceSection.jsx'
import { SecuritySection }        from '../components/settings/SecuritySection.jsx'
import { EmailSendingCard }       from '../components/settings/EmailSendingCard.jsx'
import { PreferencesSection }     from '../components/settings/PreferencesSection.jsx'
import { SETTINGS_SECTIONS }      from '../lib/settingsData.js'
import { Select } from '../components/ui/Select.jsx'

const ALL_SECTIONS = {
  profile:       ProfileSection,
  notifications: NotificationsSection,
  appearance:    AppearanceSection,
  security:      SecuritySection,
  preferences:   PreferencesSection,
  company:       CompanySection,
  email:         EmailSendingCard,
}

/** Which sections this person may open (the server enforces the same: RLS on company_settings, the email-sending function). */
export function visibleSectionIds({ canEditCompany, admin }) {
  return Object.keys(ALL_SECTIONS).filter((id) => (id === 'company' ? canEditCompany : id === 'email' ? admin : true))
}

/** Maps an address's ?section= to a section id: the old 'integrations' page now means Email sending (Admins) or Profile. */
export function requestedSection(requested, { admin }) {
  if (requested === 'integrations') return admin ? 'email' : 'profile'
  return requested && ALL_SECTIONS[requested] ? requested : null
}

export function SettingsPage() {
  const { activeSection, setActiveSection } = useSettingsStore()
  const perms = useSettingsPermissions()
  const admin = isAdmin(useAuthStore((s) => s.user))

  React.useEffect(() => {
    const wanted = requestedSection(new URLSearchParams(window.location.search).get('section'), { admin })
    if (wanted) setActiveSection(wanted)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const ids = visibleSectionIds({ canEditCompany: perms.canEditCompany, admin })
  const effectiveSection = ids.includes(activeSection) ? activeSection : 'profile'
  const ActiveComponent = ALL_SECTIONS[effectiveSection] || ProfileSection

  return (
    <div className="flex flex-col gap-4">
      {/* Mobile section selector: the rail is hidden below sm. */}
      <div className="sm:hidden">
        <Select className="input-base" aria-label="Settings section" value={effectiveSection} onChange={(e) => setActiveSection(e.target.value)}>
          {ids.map((key) => (<option key={key} value={key}>{SETTINGS_SECTIONS.find((s) => s.id === key)?.label || key}</option>))}
        </Select>
      </div>

      <div className="flex gap-7 items-start">
        <div className="hidden sm:block w-[220px] flex-none"><SettingsSidebar visibleSections={ids} /></div>
        <div className="flex-1 min-w-0 max-w-[760px] flex flex-col gap-4"><ActiveComponent /></div>
      </div>
    </div>
  )
}

export default SettingsPage
