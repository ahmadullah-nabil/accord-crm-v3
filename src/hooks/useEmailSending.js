// ─── Email sending hooks (step116 Batch 4) ────────────────────────────────────
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { getEmailSendingStatus, sendTestEmail } from '../services/emailSendingService.js'

export const emailSendingKey = ['email-sending', 'status']

export function useEmailSendingStatus(enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return useQuery({ queryKey: emailSendingKey, queryFn: getEmailSendingStatus, enabled: enabled && isAuthenticated, staleTime: 30_000, retry: false })
}

export function useSendTestEmail() {
  return useMutation({ mutationFn: sendTestEmail })
}
