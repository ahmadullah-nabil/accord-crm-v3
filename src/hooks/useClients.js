// ─── Clients React Query Hooks ────────────────────────────────────────────────
//
// step071. Server state for the Clients module. UI state (filters, panel,
// modals) lives in stores/clientsStore.js, the same split Opportunities uses.
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { useLeadsStore } from '../stores/leadsStore.js'
import { TERMS_REFRESH_KEYS } from '../lib/commercialTerms.js'
import {
  getClients, getClientById,
  insertClient, patchClient, removeClient,
  convertLeadToClient,
} from '../services/clientsService.js'
import { ownershipStamp } from '../lib/users.js'

export const clientKeys = {
  all:    () => ['clients'],
  detail: (id) => ['clients', id],
}

export function useClients() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return useQuery({
    queryKey:  clientKeys.all(),
    queryFn:   getClients,
    staleTime: 1000 * 60 * 2,
    enabled:   isAuthenticated,
  })
}

export function useClient(id) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return useQuery({
    queryKey:  clientKeys.detail(id),
    queryFn:   () => getClientById(id),
    enabled:   isAuthenticated && Boolean(id),
    staleTime: 1000 * 60 * 2,
  })
}

export function useCreateClient() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload) => {
      const user = useAuthStore.getState().user
      const { createdBy, ownerId } = ownershipStamp(user)
      return insertClient({ ...payload, createdBy, ownerId })
    },
    onSuccess: (created) => {
      qc.setQueryData(clientKeys.all(), (old = []) => [created, ...old])
      qc.invalidateQueries({ queryKey: clientKeys.all() })
    },
  })
}

export function useUpdateClient() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...payload }) => patchClient(id, payload),
    onSuccess: (updated) => {
      qc.setQueryData(clientKeys.all(), (old = []) =>
        old.map((c) => (c.id === updated.id ? updated : c)))
      qc.setQueryData(clientKeys.detail(updated.id), updated)
    },
  })
}

export function useDeleteClient() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: removeClient,
    onSuccess: ({ id }) => {
      qc.setQueryData(clientKeys.all(), (old = []) => old.filter((c) => c.id !== id))
      qc.removeQueries({ queryKey: clientKeys.detail(id) })
      // step113: the database trigger returns the origin lead to Active; bring it back into Leads.
      TERMS_REFRESH_KEYS.forEach((queryKey) => qc.invalidateQueries({ queryKey }))
      useLeadsStore.getState().reloadQuiet()
    },
  })
}

export function useConvertLeadToClient() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (lead) => convertLeadToClient(lead, useAuthStore.getState().user),
    onSuccess: (created) => {
      qc.setQueryData(clientKeys.all(), (old = []) => [created, ...old])
      qc.invalidateQueries({ queryKey: clientKeys.all() })
    },
  })
}

/** The client already created from this lead, if any (reads the list cache). */
export function useClientForLead(leadId) {
  const { data = [] } = useClients()
  return leadId ? data.find((c) => c.leadId === leadId) ?? null : null
}
