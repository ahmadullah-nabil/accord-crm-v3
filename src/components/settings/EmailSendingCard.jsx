// ─── EmailSendingCard ─────────────────────────────────────────────────────────
// step118: design-reference/settings-email-sending.html (Settings → Workspace → Email sending, Admins only). READ ONLY: status chip
// (Working / Not set up), Provider, Sender address, Sender name, "Send a test email to me" and "Last problems" (failed sends of the
// last 7 days that the meeting functions recorded). The password and login are never shown (the function never returns them).
import React from 'react'
import { SettingsBlock, InfoRow, SettingsGroup } from './SettingsShared.jsx'
import { useEmailSendingStatus, useSendTestEmail } from '../../hooks/useEmailSending.js'
import { useAuthStore } from '../../stores/authStore.js'
import { isAdmin } from '../../lib/permissions.js'
import { shortStamp } from '../../lib/meetingReminders.js'

const PROVIDER_NAME = { zoho: 'Zoho Mail', gmail: 'Gmail', outlook: 'Outlook / Microsoft 365', custom: 'Custom SMTP server' }

export function EmailSendingCard() {
  const user = useAuthStore((s) => s.user)
  const admin = isAdmin(user)
  const { data, isLoading, isError, error } = useEmailSendingStatus(admin)
  const test = useSendTestEmail()
  if (!admin) return null

  const configured = Boolean(data?.configured)
  const chip = isLoading ? { label: 'Checking', cls: 'bg-chip-grey-bg text-chip-grey' }
    : isError ? { label: 'Unknown', cls: 'bg-chip-grey-bg text-chip-grey' }
    : configured ? { label: 'Working', cls: 'bg-chip-green-bg text-chip-green' }
    : { label: 'Not set up', cls: 'bg-chip-red-bg text-chip-red' }
  const result = test.data
  const problems = data?.errors ?? []

  return (
    <div className="flex flex-col gap-4">
      <SettingsBlock title="Email sending" description="Meeting invitations, updates, cancellations and reminders are sent from this mailbox." action={<span className={`badge ${chip.cls}`}>{chip.label}</span>}>
        {isError && <p role="alert" className="text-ds-13 text-chip-red m-0">{error?.message || 'Could not load the email settings.'}</p>}
        {!isLoading && !isError && !configured && (
          <p className="text-ds-13 text-gray-500 m-0">Not set up yet. Missing on the server: {(data?.missing ?? []).join(', ') || 'MAIL_PROVIDER'}.</p>
        )}
        <SettingsGroup>
          <InfoRow label="Provider" value={data?.provider ? (PROVIDER_NAME[data.provider] ?? data.provider) : '—'} />
          <InfoRow label="Sender address" value={data?.fromAddress || '—'} />
          <InfoRow label="Sender name" value={data?.fromName || '—'} />
        </SettingsGroup>
        <div className="flex items-center gap-3 flex-wrap">
          <button type="button" className="btn-primary whitespace-nowrap" disabled={!configured || test.isPending} onClick={() => test.mutate()}>
            {test.isPending ? 'Sending…' : 'Send a test email to me'}
          </button>
          <span className="text-ds-12.5 text-gray-500">The mailbox password is stored on the server and is never shown here.</span>
        </div>
        {(result || test.isError) && (
          <div role="status" className={`rounded-[10px] border px-3.5 py-2.5 text-ds-13 ${result?.ok ? 'border-[#CBE6D3] bg-chip-green-bg text-chip-green' : 'border-[#F4C7C3] bg-chip-red-bg text-chip-red'}`}>
            {result?.ok ? `A test email was sent to ${result.to}. Check that inbox (and its spam folder).`
              : `The test email was not sent. ${result?.message || test.error?.message || 'Please try again.'}`}
          </div>
        )}
      </SettingsBlock>

      <SettingsBlock title="Last problems" description="Failed sends also appear on the meeting, with a Retry.">
        {problems.length === 0
          ? <div className="text-ds-13.5 text-gray-500">No send errors in the last 7 days.</div>
          : (
            <div className="flex flex-col gap-2.5">
              {problems.map((e, i) => (
                <div key={i} className="flex items-start gap-3 text-ds-13">
                  <span className="badge bg-chip-red-bg text-chip-red flex-none">{e.kind === 'reminder' ? 'Reminder' : 'Invitation'}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{[e.person, e.meeting].filter(Boolean).join(' · ') || 'A meeting email'}</div>
                    <div className="text-gray-500 break-words">{e.message}</div>
                  </div>
                  {e.at && <span className="text-ds-12.5 text-gray-500 whitespace-nowrap">{shortStamp(e.at)}</span>}
                </div>
              ))}
            </div>
          )}
      </SettingsBlock>
    </div>
  )
}

export default EmailSendingCard
