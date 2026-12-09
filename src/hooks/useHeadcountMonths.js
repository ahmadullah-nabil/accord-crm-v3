// step117a. Server state for a client's monthly headcount history, and the refresh after adding or editing a month (the history,
// the client row, the clients list, the terms views and the History timeline).
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { getClientHeadcountMonths, setClientHeadcountMonth } from '../services/headcountService.js'
import { clientKeys } from './useClients.js'

export const headcountKeys = { one: (clientId) => ['client-headcount', clientId] }

export function useHeadcountMonths(clientId) {
  const ok = useAuthStore((s) => s.isAuthenticated)
  return useQuery({ queryKey: headcountKeys.one(clientId), queryFn: () => getClientHeadcountMonths(clientId), enabled: ok && Boolean(clientId), staleTime: 1000 * 60 })
}

export function useSetHeadcountMonth() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: setClientHeadcountMonth,
    onSuccess: (_e, { clientId }) => {
      qc.invalidateQueries({ queryKey: headcountKeys.one(clientId) })
      qc.invalidateQueries({ queryKey: clientKeys.all() })
      qc.invalidateQueries({ queryKey: clientKeys.detail(clientId) })
      qc.invalidateQueries({ queryKey: ['timeline'] })
    },
  })
}
