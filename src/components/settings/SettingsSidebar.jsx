// ─── SettingsSidebar ──────────────────────────────────────────────────────────
// step115b Batch 5: the rail drawn in design-reference/settings-*.html - 220px wide, two groups (YOU / WORKSPACE:
// 12px bold muted caps), plain text items (10px 12px, 8px radius, 14px; the open one is soft teal and semibold).
// No icons. The grouping is derived: WORKSPACE_IDS is the only list; everything else is personal.
// PERMISSIONS ARE UNCHANGED: `visibleSections` still comes from SettingsPage (Company is gated there).
import React from 'react'
import { useSettingsStore } from '../../stores/settingsStore.js'
import { SETTINGS_SECTIONS } from '../../lib/settingsData.js'

const WORKSPACE_IDS = new Set(['company', 'email'])   // step118: the Workspace group is for Admins

export function SettingsSidebar({ visibleSections }) {
  const { activeSection, setActiveSection } = useSettingsStore()

  const sections = visibleSections
    ? SETTINGS_SECTIONS.filter((s) => visibleSections.includes(s.id))
    : SETTINGS_SECTIONS

  const groups = [
    { label: 'You',       items: sections.filter((s) => !WORKSPACE_IDS.has(s.id)) },
    { label: 'Workspace', items: sections.filter((s) =>  WORKSPACE_IDS.has(s.id)) },
  ].filter((g) => g.items.length > 0)   // Company hidden for non-admins empties one

  return (
    <nav aria-label="Settings sections" className="flex flex-col gap-0.5 w-full">
      {groups.map((group) => (
        <React.Fragment key={group.label}>
          <div className="text-xs font-bold uppercase text-gray-500 px-3 py-2">{group.label}</div>
          {group.items.map((section) => {
            const isActive = activeSection === section.id
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => setActiveSection(section.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`px-3 py-2.5 rounded-xl text-sm text-left w-full transition-colors duration-120
                  ${isActive
                    ? 'bg-teal-50 text-teal-800 font-semibold'
                    : 'font-medium text-gray-600 hover:bg-gray-50'}`}
              >
                <span className="flex items-center justify-between gap-2">{section.label}{section.admin && <span className="text-[11px] font-medium text-gray-500">Admins</span>}</span>
              </button>
            )
          })}
        </React.Fragment>
      ))}
    </nav>
  )
}

export default SettingsSidebar
