// step102. App-wide amber banner (the step100 /leads one, now shared and driven by the
// token-vs-selection check). Shows only while the sign-in token's company differs from the
// company this page shows; gone the moment the two match.
import React from 'react'
import { AlertTriangle } from 'lucide-react'
import { useCompanySessionStore } from '../../stores/companySessionStore.js'
import { useAuthStore } from '../../stores/authStore.js'
import { useActiveOrg } from '../../hooks/useOrganizations.js'
import { mismatchMessage } from '../../lib/sessionOrg.js'

export function CompanySessionBanner() {
  const mismatch = useCompanySessionStore((s) => s.mismatch)
  const { organizations } = useActiveOrg()
  if (!mismatch) return null
  const name = (id) => organizations.find((o) => o.org_id === id)?.org_name || ''
  return (
    <div role="alert" className="shrink-0 flex items-start gap-2 px-3 py-2 border-b border-amber-200 bg-amber-50 text-sm text-amber-800">
      <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
      <span className="flex-1">
        {mismatchMessage(name(mismatch.claim), name(mismatch.selected))}{' '}
        Changes are paused until then.
      </span>
      <button type="button" onClick={() => useAuthStore.getState().logout?.()}
              className="underline font-medium whitespace-nowrap">Sign in again</button>
    </div>
  )
}

export default CompanySessionBanner
