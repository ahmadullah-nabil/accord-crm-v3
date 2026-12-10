// ─── PreferencesSection ───────────────────────────────────────────────────────
// step118: design-reference/settings-preferences.html. Four choices kept per person (user_preferences.preferences):
//   Open this page first    → where you land after signing in (router/DefaultRedirect)
//   Tasks default sort      → the order inside each group of the Tasks list
//   Rows per page           → every list with pages (Prospects, Leads, Clients)
//   Default export format   → every Export button (Excel or CSV)
// "Leads default view" is drawn in the design but not built (there is no board view to default to).
import React, { useState } from 'react'
import { useUserPrefsStore } from '../../stores/userPrefsStore.js'
import { useSaveUserPrefs } from '../../hooks/useUserPrefs.js'
import { FIRST_PAGES, TASK_SORTS, ROWS_PER_PAGE, EXPORT_FORMATS } from '../../lib/userPrefs.js'
import { Select } from '../ui/Select.jsx'
import { SettingsBlock, Field, FieldGrid, SaveBar } from './SettingsShared.jsx'

export function PreferencesSection() {
  const saved = useUserPrefsStore((s) => s.preferences)
  const loaded = useUserPrefsStore((s) => s.loaded)
  const { savePreferences } = useSaveUserPrefs()
  const [form, setForm] = useState(null)
  const cur = form ?? saved
  const dirty = form !== null && Object.keys(saved).some((k) => form[k] !== saved[k])
  const set = (key, num) => (e) => setForm({ ...cur, [key]: num ? Number(e.target.value) : e.target.value })

  return (
    <div className="flex flex-col gap-4">
      <SettingsBlock title="Preferences" description="Kept for you, on every device you sign in on.">
        <FieldGrid cols={2}>
          <Field label="Open this page first" hint="Where you land after you sign in.">
            <Select className="input-base" aria-label="Open this page first" value={cur.defaultModule} onChange={set('defaultModule')} disabled={!loaded}>
              {FIRST_PAGES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </Select>
          </Field>
          <Field label="Tasks default sort" hint="The order inside each group on the Tasks page.">
            <Select className="input-base" aria-label="Tasks default sort" value={cur.tasksSort} onChange={set('tasksSort')} disabled={!loaded}>
              {TASK_SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </Select>
          </Field>
          <Field label="Rows per page" hint="For Prospects, Leads and Clients.">
            <Select className="input-base" aria-label="Rows per page" value={String(cur.itemsPerPage)} onChange={set('itemsPerPage', true)} disabled={!loaded}>
              {ROWS_PER_PAGE.map((n) => <option key={n} value={String(n)}>{n}</option>)}
            </Select>
          </Field>
          <Field label="Default export format" hint="Used by every Export button.">
            <Select className="input-base" aria-label="Default export format" value={cur.exportFormat} onChange={set('exportFormat')} disabled={!loaded}>
              {EXPORT_FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </Select>
          </Field>
        </FieldGrid>
      </SettingsBlock>
      <SaveBar isDirty={dirty} isPending={false} onSave={async () => { await savePreferences(form); setForm(null) }} onCancel={() => setForm(null)} />
    </div>
  )
}

export default PreferencesSection
