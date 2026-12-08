// step099. Remembers the Leads Status filter per user AND company (localStorage), the
// same way the column choice is remembered. A company switch resets the store to
// 'All', so the new company's saved choice loads then. A filter already set on arrival
// (e.g. the Dashboard's "open" click-through) is kept, not overwritten. Saving waits
// until this user + company's choice has been loaded.
import { useEffect, useLayoutEffect, useState } from 'react'
import { useAuthStore } from '../stores/authStore.js'
import { useLeadsStore } from '../stores/leadsStore.js'
import { useActiveOrg } from './useOrganizations.js'
import { loadStatusFilter, saveStatusFilter } from '../lib/leadStatus.js'

export function useLeadStatusFilter() {
  const userId = useAuthStore((s) => s.user?.id)
  const { orgId } = useActiveOrg()
  const statusFilter = useLeadsStore((s) => s.statusFilter)
  const stamp = `${userId}:${orgId}`
  const [loadedFor, setLoadedFor] = useState(null)

  useLayoutEffect(() => {
    if (!orgId) return
    const st = useLeadsStore.getState()
    if (st.statusFilter === 'All') st.setStatusFilter(loadStatusFilter(userId, orgId))
    setLoadedFor(stamp)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, userId])

  useEffect(() => {
    if (!orgId || loadedFor !== stamp) return
    saveStatusFilter(userId, orgId, statusFilter)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, orgId, userId, loadedFor])
}
