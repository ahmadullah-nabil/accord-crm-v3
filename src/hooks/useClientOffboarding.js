// step117b. Server state for offboarding. After an offboard / reactivate everything that shows clients, tasks, notifications
// or history is refreshed (the database closed tasks and wrote History lines).
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { TERMS_REFRESH_KEYS } from '../lib/commercialTerms.js'
import { getOffboardings, getClientOffboardings, getClientDeleteAllowed, offboardClient, reactivateClient } from '../services/clientOffboardingService.js'

export const offboardingKeys = {
  all: () => ['client-offboardings', 'all'],
  one: (id) => ['client-offboardings', 'one', id],
  del: (id) => ['client-offboardings', 'delete-allowed', id],
}

export function useOffboardings() {
  const ok = useAuthStore((s) => s.isAuthenticated)
  return useQuery({ queryKey: offboardingKeys.all(), queryFn: getOffboardings, enabled: ok, staleTime: 1000 * 60 })
}
export function useClientOffboardings(clientId) {
  const ok = useAuthStore((s) => s.isAuthenticated)
  return useQuery({ queryKey: offboardingKeys.one(clientId), queryFn: () => getClientOffboardings(clientId), enabled: ok && Boolean(clientId), staleTime: 1000 * 30 })
}
export function useClientDeleteAllowed(clientId) {
  const ok = useAuthStore((s) => s.isAuthenticated)
  return useQuery({ queryKey: offboardingKeys.del(clientId), queryFn: () => getClientDeleteAllowed(clientId), enabled: ok && Boolean(clientId), staleTime: 1000 * 30 })
}

function useRefresh() {
  const qc = useQueryClient()
  return () => Promise.allSettled([
    ...TERMS_REFRESH_KEYS.map((queryKey) => qc.invalidateQueries({ queryKey })),
    qc.invalidateQueries({ queryKey: ['client-offboardings'] }),
    qc.invalidateQueries({ queryKey: ['notifications'] }),
    qc.invalidateQueries({ queryKey: ['analytics'] }),
  ])
}
export function useOffboardClient()   { const refresh = useRefresh(); return useMutation({ mutationFn: offboardClient,   onSuccess: refresh }) }
export function useReactivateClient() { const refresh = useRefresh(); return useMutation({ mutationFn: reactivateClient, onSuccess: refresh }) }
