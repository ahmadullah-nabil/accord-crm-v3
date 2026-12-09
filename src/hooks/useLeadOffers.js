// step117a. Server state for a lead's offer versions, and the one refresh after a revision (versions, the lead itself, the
// lead lists and the History, which gains the "Offer revised to vN" line).
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { useLeadsStore } from '../stores/leadsStore.js'
import { getOfferVersions, reviseLeadOffer } from '../services/leadOffersService.js'

export const offerKeys = { one: (leadId) => ['lead-offers', leadId] }

export function useLeadOffers(leadId) {
  const ok = useAuthStore((s) => s.isAuthenticated)
  return useQuery({ queryKey: offerKeys.one(leadId), queryFn: () => getOfferVersions(leadId), enabled: ok && Boolean(leadId), staleTime: 1000 * 60 })
}

export function useReviseLeadOffer() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ leadId, offer }) => reviseLeadOffer(leadId, offer),
    onSuccess: (_v, { leadId }) => {
      qc.invalidateQueries({ queryKey: offerKeys.one(leadId) })
      qc.invalidateQueries({ queryKey: ['timeline'] })
      useLeadsStore.getState().reloadQuiet()
    },
  })
}
