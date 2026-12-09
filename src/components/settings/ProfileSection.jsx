// ─── ProfileSection ───────────────────────────────────────────────────────────
// step115b Batch 5: design-reference/settings-profile.html. Two cards (Profile; Locale and formatting) and ONE save bar
// under them ("All changes saved" - Cancel - Save changes). The save logic is the same as before (one form, one mutation).
// "Change photo" is drawn but there is no photo upload in the app (no storage field, no service), so it is not shown.
import React, { useState, useEffect } from 'react'
import { useProfileSettings, useUpdateProfile } from '../../hooks/useSettings.js'
import { useAuthStore }    from '../../stores/authStore.js'
import { initials }        from '../../lib/initials.js'
import { Skeleton }        from '../ui/Skeleton.jsx'
import { SelectControl }   from '../ui/FormKit.jsx'
import { ErrorCard }       from '../ui/StateCards.jsx'
import { SettingCard, Field, FieldGrid, SaveBar } from './SettingsShared.jsx'
import { TIMEZONES, LANGUAGES, DATE_FORMATS } from '../../lib/settingsData.js'

export function ProfileSection() {
  const { data: profile, isLoading, isError, refetch } = useProfileSettings()
  const updateMutation = useUpdateProfile()
  const { updateUser } = useAuthStore()

  const [form, setForm]   = useState(null)
  const [dirty, setDirty] = useState(false)

  // Hydrate form when data arrives
  useEffect(() => {
    if (profile && !form) {
      setForm({ ...profile })
    }
  }, [profile])

  if (isError && !form) return <ErrorCard title="We could not load your profile" onRetry={() => refetch()} />
  if (isLoading || !form) return <ProfileSkeleton />

  const set = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }))
    setDirty(true)
  }

  const handleSave = async () => {
    await updateMutation.mutateAsync(form)
    // Sync name/department back to authStore so Navbar/Avatar updates immediately
    updateUser({ name: form.name, department: form.department })
    setDirty(false)
  }

  const handleCancel = () => {
    setForm({ ...profile })
    setDirty(false)
  }

  return (
    <>
      <SettingCard title="Profile">
        <div className="flex gap-4 items-center">
          <div className="w-16 h-16 rounded-full bg-teal-50 text-teal-800 font-bold text-sm flex items-center justify-center flex-none select-none" aria-hidden="true">{initials(form.name)}</div>
        </div>

        <FieldGrid cols={2}>
          <Field label="Full name">
            <input className="input-base" value={form.name} onChange={set('name')} placeholder="Your name" />
          </Field>
          <Field label="Email" hint="Sign-in email. Ask an Admin to change it.">
            <input type="email" className="input-base" value={form.email} readOnly />
          </Field>
        </FieldGrid>

        <FieldGrid cols={2}>
          <Field label="Phone">
            <input type="tel" className="input-base" value={form.phone} onChange={set('phone')} placeholder="+880 1XXX XXXXXX" />
          </Field>
          <Field label="Role" hint="Set by an Admin.">
            <input className="input-base" value={form.title} readOnly title="Role is managed by your administrator" />
          </Field>
        </FieldGrid>

        <Field label="Department">
          <input className="input-base" value={form.department} onChange={set('department')} placeholder="Sales, Engineering..." />
        </Field>

        <Field label="Bio">
          <textarea
            className="input-base resize-none min-h-[90px]"
            rows={3}
            value={form.bio}
            onChange={set('bio')}
            placeholder="Tell us a little about yourself..."
          />
        </Field>
      </SettingCard>

      <SettingCard title="Locale and formatting">
        <FieldGrid cols={2}>
          <Field label="Language">
            <SelectControl value={form.language} onChange={set('language')}>
              {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
            </SelectControl>
          </Field>
          <Field label="Timezone">
            <SelectControl value={form.timezone} onChange={set('timezone')}>
              {TIMEZONES.map((t) => <option key={t}>{t}</option>)}
            </SelectControl>
          </Field>
        </FieldGrid>
        <div className="w-1/2">
          <Field label="Date format">
            <SelectControl value={form.dateFormat} onChange={set('dateFormat')}>
              {DATE_FORMATS.map((f) => <option key={f}>{f}</option>)}
            </SelectControl>
          </Field>
        </div>
      </SettingCard>

      <SaveBar
        onSave={handleSave}
        onCancel={handleCancel}
        isPending={updateMutation.isPending}
        isDirty={dirty}
      />
    </>
  )
}

function ProfileSkeleton() {
  return (
    <div className="bg-white border border-gray-200 rounded-3xl p-[22px] flex flex-col gap-4" aria-busy="true" aria-label="Loading profile">
      <div className="flex items-center gap-4">
        <Skeleton className="w-16 h-16 rounded-full flex-shrink-0" />
        <div className="space-y-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-24" /></div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-1.5"><Skeleton className="h-3 w-20" /><Skeleton className="h-11 w-full rounded-xl" /></div>
        ))}
      </div>
    </div>
  )
}
