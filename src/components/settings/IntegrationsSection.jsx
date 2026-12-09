// ─── IntegrationsSection ──────────────────────────────────────────────────────
// step115b Batch 5: design-reference/settings-integrations.html - ONE card "Integrations" with ONE row per provider (44px letter tile, bold name,
// muted line) and two small lines inside it, Mail and Calendar, each with its own status chip and Connect / Disconnect button (they stay
// separate connections; connecting only one is a real choice). Behaviour is unchanged: same hooks and Edge Functions, grouping is in lib/integrationsView.js.
// Providers shown are the ones the code knows today (server catalogue, else LOCAL_CATALOGUE).
import React, { useState } from 'react'
import { Check, AlertCircle, Info } from 'lucide-react'
import {
  useIntegrations, useConnectIntegration, useDisconnectIntegration, useOAuthCallbackResult,
} from '../../hooks/useIntegrations.js'
import { PROVIDER_META, ERROR_MESSAGES, LOCAL_CATALOGUE } from '../../services/integrationsService.js'
import { SettingCard } from './SettingsShared.jsx'
import { Skeleton } from '../ui/Skeleton.jsx'
import { providerRows } from '../../lib/integrationsView.js'

// status chip: text always says the state (never colour alone)
const STATUS_STYLE = {
  connected:       { label: 'Connected',        cls: 'bg-chip-green-bg text-chip-green' },
  reauth_required: { label: 'Reconnect needed', cls: 'bg-chip-amber-bg text-chip-amber' },
  revoked:         { label: 'Revoked',          cls: 'bg-chip-grey-bg text-chip-grey' },
  error:           { label: 'Error',            cls: 'bg-chip-red-bg text-chip-red' },
}
const NOT_CONNECTED = { label: 'Not connected', cls: 'bg-chip-grey-bg text-chip-grey' }

const CAPABILITY_LINE = {
  email:    'Sends email from the CRM as you. Send-only.',
  calendar: 'Adds your meetings to this calendar.',
}

function Notice({ tone, icon: Icon, children }) {
  const cls = {
    ok:    'border-[#CBE6D3] bg-chip-green-bg text-chip-green',
    warn:  'border-[#F0D9A8] bg-[#FFF8EC] text-chip-amber',
    error: 'border-[#F4C7C3] bg-chip-red-bg text-chip-red',
  }[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-[10px] border px-3.5 py-2.5 ${cls}`}>
      <Icon size={14} className="mt-0.5 flex-shrink-0" />
      <div className="text-ds-13 min-w-0">{children}</div>
    </div>
  )
}

export function IntegrationsSection() {
  const { data, isLoading, isError, error } = useIntegrations()
  const connectMutation    = useConnectIntegration()
  const disconnectMutation = useDisconnectIntegration()
  const callback           = useOAuthCallbackResult()

  const [pending, setPending] = useState(null)   // `${provider}:${capability}`
  const [note, setNote]       = useState(null)

  if (isLoading) return <IntegrationsSkeleton />

  const accounts = data?.accounts ?? []

  // The server catalogue is authoritative when reachable; otherwise the locally known providers, so the page is never an empty card.
  const catalogue = data?.catalogue?.length ? data.catalogue : LOCAL_CATALOGUE

  // Connecting needs the backend; when it is unavailable every Connect is disabled instead of failing on click.
  const backendUnavailable = isError || error?.code === 'not_deployed'
  const notDeployed = error?.code === 'not_deployed'

  const handleConnect = (provider, capability) => {
    setNote(null)
    setPending(`${provider}:${capability}`)
    connectMutation.mutate({ provider, capability }, { onError: () => setPending(null) })
  }

  const handleDisconnect = (account) => {
    setNote(null)
    disconnectMutation.mutate(account.id, { onSuccess: (res) => { if (res.note) setNote(res.note) } })
  }

  return (
    <SettingCard
      title="Integrations"
      description="Each person connects their own account. Emails and calendar entries are sent as you."
    >
      {/* Result of the OAuth round trip. A failed authorization NEVER renders as connected. */}
      {callback?.status === 'connected' && (
        <Notice tone="ok" icon={Check}>{PROVIDER_META[callback.provider]?.label ?? callback.provider} connected successfully.</Notice>
      )}
      {callback?.status === 'error' && (
        <Notice tone="error" icon={AlertCircle}>{ERROR_MESSAGES[callback.reason] ?? ERROR_MESSAGES.provider_error}</Notice>
      )}
      {note && <Notice tone="warn" icon={Info}>{note}</Notice>}
      {isError && (
        <Notice tone={notDeployed ? 'warn' : 'error'} icon={AlertCircle}>
          <p>{ERROR_MESSAGES[error?.code] ?? 'Could not load your integrations.'}</p>
          {notDeployed && (
            <p className="mt-1">
              Deploy them with <code className="font-mono">supabase functions deploy</code> and run{' '}
              <code className="font-mono">017_integrations.sql</code>. The providers below are shown for reference and cannot be connected yet.
            </p>
          )}
        </Notice>
      )}

      <div>
        {providerRows(catalogue, accounts, PROVIDER_META).map((row) => (
          <div key={row.id} className="flex gap-4 items-start py-4 border-t border-gray-200">
            <div aria-hidden="true" className="w-11 h-11 rounded-[10px] bg-gray-50 flex items-center justify-center font-bold text-gray-600 flex-none">
              {row.label.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-bold">{row.label}</div>
              {row.description && <div className="text-ds-13 text-gray-500">{row.description}</div>}
              <div className="mt-2.5 flex flex-col gap-2">
                {row.lines.map((ln) => {
                  const { account } = ln
                  const isPending = pending === `${row.id}:${ln.capability}`
                  const status = account ? (STATUS_STYLE[account.status] ?? STATUS_STYLE.error) : NOT_CONNECTED
                  return (
                    <div key={ln.capability} className="flex items-center gap-3">
                      <div className="flex-1 min-w-0 text-ds-13">
                        <span className="font-semibold text-gray-900">{ln.label}</span>
                        <span className="text-gray-500">
                          {account ? `: connected as ${account.account_email || account.account_name || 'your account'}` : ': ' + CAPABILITY_LINE[ln.capability]}
                        </span>
                        {account && account.status !== 'connected' && account.last_error && (
                          <div className="text-ds-12.5 text-chip-amber truncate">{account.last_error}</div>
                        )}
                      </div>
                      <span className={`badge ${status.cls}`}>{status.label}</span>
                      {account ? (
                        <button type="button" className="btn-secondary !min-h-9 !px-3 text-ds-13" onClick={() => handleDisconnect(account)} disabled={disconnectMutation.isPending}
                                aria-label={`Disconnect ${row.label} ${ln.label}`}>
                          Disconnect
                        </button>
                      ) : (
                        <button type="button" className="btn-primary !min-h-9 !px-3 text-ds-13" onClick={() => handleConnect(row.id, ln.capability)}
                                disabled={isPending || backendUnavailable} aria-label={`Connect ${row.label} ${ln.label}`}
                                title={backendUnavailable ? 'Integration service is not deployed yet' : undefined}>
                          {isPending ? 'Opening…' : 'Connect'}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        ))}
      </div>
    </SettingCard>
  )
}

function IntegrationsSkeleton() {
  return (
    <div className="bg-white border border-gray-200 rounded-3xl p-[22px] flex flex-col gap-4" aria-busy="true" aria-label="Loading integrations">
      <Skeleton className="h-4 w-40" />
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 py-2">
          <Skeleton className="w-11 h-11 rounded-[10px]" />
          <div className="flex-1 space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-3/4" /></div>
        </div>
      ))}
    </div>
  )
}

export default IntegrationsSection
