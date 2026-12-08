// step102. Mounted once in AppLayout. Installs the write guard, then compares the token's
// company with the stored selection on app load / sign-in (the layout mounting), whenever
// the shown company changes, and on every tab focus. A mismatch is refreshed once
// automatically; if it persists the banner shows and writes are blocked (services/companySession.js).
import { useEffect } from 'react'
import { useAuthStore } from '../stores/authStore.js'
import { useActiveOrg } from './useOrganizations.js'
import { installCompanyGuard, recheckCompanySession } from '../services/companySession.js'

export function useCompanySessionWatch() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const { orgId } = useActiveOrg()

  useEffect(() => { installCompanyGuard() }, [])

  useEffect(() => {
    if (!isAuthenticated || !orgId) return undefined
    recheckCompanySession()
    const onVisible = () => { if (document.visibilityState === 'visible') recheckCompanySession() }
    window.addEventListener('focus', recheckCompanySession)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', recheckCompanySession)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [isAuthenticated, orgId])
}
