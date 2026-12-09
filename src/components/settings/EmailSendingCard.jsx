// ─── EmailSendingCard ─────────────────────────────────────────────────────────
// step116 Batch 4. Settings > Integrations, a second card in the same layout as the "Integrations" card of
// design-reference/settings-integrations.html (16px bold title, muted line, rows separated by a hairline, 44px letter tile, status chip,
// button on the right). The design has no row for this, so the rows here follow that pattern and add nothing else.
// READ ONLY: it shows the provider, the sender address, a "Send a test email to me" button and the last send errors.
// It never shows (and the function never returns) the password or the login. Admin only; hidden for everyone else.
import React from 'react'
import { SettingCard } from './SettingsShared.jsx'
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
    : configured ? { label: 'Set up', cls: 'bg-chip-green-bg text-chip-green' }
    : { label: 'Not set up', cls: 'bg-chip-red-bg text-chip-red' }
  const result = test.data
  const errors = data?.errors ?? []

  return (
    <SettingCard title="Email sending" description="Invitations, updates, cancellations and reminders for meetings are sent from this mailbox. It is set by the people who run the system, not here.">
      <div>
        <div className="flex gap-4 items-center py-4 border-t border-gray-200">
          <div aria-hidden="true" className="w-11 h-11 rounded-[10px] bg-gray-50 flex items-center justify-center font-bold text-gray-600 flex-none">@</div>
          <div className="flex-1 min-w-0">
            <div className="font-bold">{data?.provider ? (PROVIDER_NAME[data.provider] ?? data.provider) : 'Mail provider'}</div>
            <div className="text-ds-13 text-gray-500 break-words">
              {isError ? (error?.message || 'Could not load the email settings.')
                : isLoading ? 'Checking…'
                : configured ? `Sends as ${data.fromAddress}.`
                : `Not set up yet. Missing: ${(data?.missing ?? []).join(', ') || 'MAIL_PROVIDER'}.`}
            </div>
          </div>
          <span className={`badge ${chip.cls}`}>{chip.label}</span>
          <button type="button" className="btn-secondary !px-4 whitespace-nowrap" disabled={!configured || test.isPending} onClick={() => test.mutate()}>
            {test.isPending ? 'Sending…' : 'Send a test email to me'}
          </button>
        </div>

        {(result || test.isError) && (
          <div role="status" className={`mb-3 rounded-[10px] border px-3.5 py-2.5 text-ds-13 ${result?.ok ? 'border-[#CBE6D3] bg-chip-green-bg text-chip-green' : 'border-[#F4C7C3] bg-chip-red-bg text-chip-red'}`}>
            {result?.ok ? `A test email was sent to ${result.to}. Check that inbox (and its spam folder).`
              : `The test email was not sent. ${result?.message || test.error?.message || 'Please try again.'}`}
          </div>
        )}

        <div className="py-4 border-t border-gray-200">
          <div className="font-bold mb-2">Last send errors</div>
          {errors.length === 0
            ? <div className="text-ds-13 text-gray-500">No send errors.</div>
            : (
              <div className="flex flex-col gap-2.5">
                {errors.map((e, i) => (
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
        </div>
      </div>
    </SettingCard>
  )
}
