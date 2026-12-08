// step106. Admin account actions that change the Members list: create a user with a temporary
// password, reset a password, and who still has to change theirs.
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { createUserWithPassword, resetUserPassword, listMustChangeIds } from '../services/accountAdminService.js'
import { userMgmtKeys } from './useUserManagement.js'
import { teamKeys } from './useTeam.js'

export const mustChangeKeys = { all: () => ['members', 'must-change'] }

export function useMustChangeIds() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return useQuery({ queryKey: mustChangeKeys.all(), queryFn: listMustChangeIds, enabled: isAuthenticated, staleTime: 30_000, placeholderData: [] })
}

function useAfterAccountChange() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: userMgmtKeys.workspace() })
    qc.invalidateQueries({ queryKey: teamKeys.members() })
    qc.invalidateQueries({ queryKey: mustChangeKeys.all() })
  }
}

export function useCreateUserWithPassword() {
  const after = useAfterAccountChange()
  return useMutation({ mutationFn: createUserWithPassword, onSuccess: after })
}

export function useResetUserPassword() {
  const after = useAfterAccountChange()
  return useMutation({ mutationFn: ({ userId, password }) => resetUserPassword(userId, password), onSuccess: after })
}
