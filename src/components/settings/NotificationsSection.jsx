// ─── NotificationsSection ─────────────────────────────────────────────────────
// step118: design-reference/settings-notifications.html. Bell (three switches the bell and the Notifications page obey) and Email
// (two switches the meeting e-mail functions obey for a CRM user). Saved to user_preferences.notifications (own row).
// Not shown, because nothing in the app produces them: "Follow-ups due" and "Emails that failed to send" (see handover 55).
import React, { useState } from 'react'
import { useUserPrefsStore } from '../../stores/userPrefsStore.js'
import { useSaveUserPrefs } from '../../hooks/useUserPrefs.js'
import { SettingsBlock, SettingsGroup, ToggleRow, SaveBar } from './SettingsShared.jsx'

const BELL = [
  ['bellMeetingAnswers', 'Meeting answers', 'When someone replies Yes, Maybe or No to a meeting you organized.'],
  ['bellOverdueTasks', 'Overdue tasks', 'One notification per overdue task, with the days overdue.'],
  ['bellContractsEnding', 'Contracts ending soon', 'At 90, 60 and 30 days before a client contract ends.'],
]
const EMAIL = [
  ['emailMeetingReminders', 'Meeting reminders', 'Email me 30 minutes before a meeting I am invited to.'],
  ['emailMeetingChanges', 'Meeting changes', 'Email me when a meeting I am invited to is moved or cancelled.'],
]

export function NotificationsSection() {
  const saved = useUserPrefsStore((s) => s.notifications)
  const loaded = useUserPrefsStore((s) => s.loaded)
  const { saveNotifications } = useSaveUserPrefs()
  const [form, setForm] = useState(null)
  const cur = form ?? saved
  const dirty = form !== null && Object.keys(saved).some((k) => form[k] !== saved[k])
  const set = (key) => (val) => setForm({ ...cur, [key]: val })
  const row = ([key, label, description]) => <ToggleRow key={key} label={label} description={description} checked={cur[key]} onChange={set(key)} disabled={!loaded} />

  return (
    <div className="flex flex-col gap-4">
      <SettingsBlock title="Bell notifications" description="What appears under the bell in the top bar.">
        <SettingsGroup className="!border-0 !rounded-none [&>div]:!py-4 border-t">{BELL.map(row)}</SettingsGroup>
      </SettingsBlock>
      <SettingsBlock title="Email" description="Sent from your company mailbox.">
        <SettingsGroup className="!border-0 !rounded-none [&>div]:!py-4">{EMAIL.map(row)}</SettingsGroup>
        <p className="text-ds-12.5 text-gray-500 m-0">Guests outside the company always get the emails for meetings they are invited to.</p>
      </SettingsBlock>
      <SaveBar isDirty={dirty} isPending={false} onSave={async () => { await saveNotifications(form); setForm(null) }} onCancel={() => setForm(null)} />
    </div>
  )
}

export default NotificationsSection
