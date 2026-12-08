// step096. Loads the signed-in user's column choice for the ACTIVE company into a
// store, and saves changes back. Saving waits until THIS user + company's choice has
// been loaded, so a company switch can never write the previous company's choice
// into the new one. Shared by Prospects and Leads.
import { useEffect, useLayoutEffect, useState } from 'react'
import { useAuthStore } from '../stores/authStore.js'
import { useActiveOrg } from './useOrganizations.js'
import { loadColumns, saveColumns } from '../lib/tableColumns.js'

export function useColumnPrefs({ prefix, defs, columns, setColumns, version }) {
  const userId = useAuthStore((s) => s.user?.id)
  const { orgId } = useActiveOrg()
  const stamp = `${userId}:${orgId}`
  const [loadedFor, setLoadedFor] = useState(null)

  useLayoutEffect(() => {
    if (!orgId) return
    setColumns(loadColumns(window.localStorage, prefix, userId, orgId, defs, version))
    setLoadedFor(stamp)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, userId])

  useEffect(() => {
    if (!orgId || loadedFor !== stamp) return
    saveColumns(window.localStorage, prefix, userId, orgId, columns, defs, version)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns, orgId, userId, loadedFor])
}
