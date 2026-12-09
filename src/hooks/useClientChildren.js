// step114. React Query wrappers for a client's contacts, commitments and documents.
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { listChildren, saveChild, deleteChild, listDocuments, addDocument, removeDocument, saveExtras } from '../services/clientChildrenService.js'

const key = (kind, id) => ['client-children', kind, id]

export function useClientChildren(kind, clientId) {
  const ok = useAuthStore((s) => s.isAuthenticated)
  return useQuery({ queryKey: key(kind, clientId), queryFn: () => listChildren(kind, clientId), enabled: ok && Boolean(clientId), staleTime: 1000 * 30 })
}
export function useClientDocuments(clientId) {
  const ok = useAuthStore((s) => s.isAuthenticated)
  return useQuery({ queryKey: key('documents', clientId), queryFn: () => listDocuments(clientId), enabled: ok && Boolean(clientId), staleTime: 1000 * 30 })
}

function useInvalidate(kind, clientId) {
  const qc = useQueryClient()
  // A commitment also owns a reminder task: refresh tasks and the dashboard too.
  return () => Promise.all([
    qc.invalidateQueries({ queryKey: key(kind, clientId) }),
    ...(kind === 'commitments' ? [qc.invalidateQueries({ queryKey: ['tasks'] }), qc.invalidateQueries({ queryKey: ['dashboard'] })] : []),
  ])
}
export function useSaveChild(kind, clientId) {
  const done = useInvalidate(kind, clientId)
  return useMutation({ mutationFn: (p) => saveChild(kind, clientId, p), onSuccess: done })
}
export function useDeleteChild(kind, clientId) {
  const done = useInvalidate(kind, clientId)
  return useMutation({ mutationFn: (id) => deleteChild(kind, id), onSuccess: done })
}
export function useAddDocument(clientId) {
  const done = useInvalidate('documents', clientId)
  return useMutation({ mutationFn: (p) => addDocument(clientId, p), onSuccess: done })
}
export function useRemoveDocument(clientId) {
  const done = useInvalidate('documents', clientId)
  return useMutation({ mutationFn: removeDocument, onSuccess: done })
}
export function useSaveExtras(clientId) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: ({ termsId, extras }) => saveExtras(termsId, extras),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['client-terms'] }) })
}
