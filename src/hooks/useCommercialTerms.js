// step109. Server state for client commercial terms, plus the one refresh after a
// conversion / terms change (clients, terms, tasks, dashboard, leads store, timeline).
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { useLeadsStore } from '../stores/leadsStore.js'
import {
  getActiveTerms, getAllActiveTerms, getTermsHistory,
  saveClientTerms, applyPriceIncrease, convertLeadWithTerms, createClientWithTerms,
} from '../services/commercialTermsService.js'
import { TERMS_REFRESH_KEYS } from '../lib/commercialTerms.js'

export const termsKeys = {
  all:     () => ['client-terms', 'all'],
  one:     (id) => ['client-terms', 'one', id],
  history: (id) => ['client-terms', 'history', id],
}

export function useClientTerms(clientId) {
  const ok = useAuthStore((s) => s.isAuthenticated)
  return useQuery({ queryKey: termsKeys.one(clientId), queryFn: () => getActiveTerms(clientId),
                    enabled: ok && Boolean(clientId), staleTime: 1000 * 60 })
}

export function useAllActiveTerms() {
  const ok = useAuthStore((s) => s.isAuthenticated)
  return useQuery({ queryKey: termsKeys.all(), queryFn: getAllActiveTerms, enabled: ok, staleTime: 1000 * 60 * 2 })
}

export function useTermsHistory(clientId) {
  const ok = useAuthStore((s) => s.isAuthenticated)
  return useQuery({ queryKey: termsKeys.history(clientId), queryFn: () => getTermsHistory(clientId),
                    enabled: ok && Boolean(clientId), staleTime: 1000 * 60 })
}

/** The shared refresh: invalidate every dependent query and reload the leads store. */
export function useTermsRefresh() {
  const qc = useQueryClient()
  return () => Promise.allSettled([
    ...TERMS_REFRESH_KEYS.map((queryKey) => qc.invalidateQueries({ queryKey })),
    useLeadsStore.getState().reloadQuiet(),
  ])
}

export function useSaveClientTerms() {
  const refresh = useTermsRefresh()
  return useMutation({ mutationFn: saveClientTerms, onSuccess: refresh })
}
export function useApplyPriceIncrease() {
  const refresh = useTermsRefresh()
  return useMutation({ mutationFn: applyPriceIncrease, onSuccess: refresh })
}
export function useConvertWithTerms() {
  const refresh = useTermsRefresh()
  return useMutation({ mutationFn: convertLeadWithTerms, onSuccess: refresh })
}

// step114: manual "Add client" — client + terms + contacts + commitments + reminders in one transaction.
export function useCreateClientWithTerms() {
  const refresh = useTermsRefresh()
  return useMutation({ mutationFn: createClientWithTerms, onSuccess: refresh })
}
