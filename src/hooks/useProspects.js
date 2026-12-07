// ─── Prospects React Query hooks ──────────────────────────────────────────────
//
// step087. Every key carries the ACTIVE ORGANISATION ID plus the filters and the
// page, so a company switch can never show the other company's rows (the switcher
// also clears the whole cache). Mutations invalidate the prefix ['prospects'].

import { useQuery, useInfiniteQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { useLeadsStore } from '../stores/leadsStore.js'
import { useActiveOrg } from './useOrganizations.js'
import { useCreateTask } from './useTasks.js'
import { useProspectsStore } from '../stores/prospectsStore.js'
import {
  listProspects, getProspectsByIds, createProspect, updateProspect, deleteProspect, linkProspect,
  convertProspectToLead, listCategories, getCategoryUsage, createCategory, renameCategory,
  setCategoryStatus, saveCategoryOrder, removeCategory, importProspectRows,
  listComments, addComment, updateComment, deleteComment,
} from '../services/prospectsService.js'

export const prospectKeys = {
  root:       ()                 => ['prospects'],
  list:       (orgId, f)         => ['prospects', orgId, 'list', f],
  byId:       (orgId, id)        => ['prospects', orgId, 'one', id],
  categories: (orgId)            => ['prospect-categories', orgId, 'list'],
  usage:      (orgId)            => ['prospect-categories', orgId, 'usage'],
}

function useReady() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const { orgId } = useActiveOrg()
  return { orgId, enabled: isAuthenticated && Boolean(orgId) }
}

/** The filter object the list query (and the export) use. */
export function useProspectFilters() {
  const s = useProspectsStore()
  return {
    search: s.searchQuery.trim(), categoryIds: s.categoryFilter, status: s.statusFilter,
    sort: s.sortField, dir: s.sortDir, page: s.page, pageSize: s.pageSize,
  }
}

export function useProspectsList() {
  const { orgId, enabled } = useReady()
  const f = useProspectFilters()
  return useQuery({
    queryKey: prospectKeys.list(orgId, f),
    queryFn: () => listProspects({
      search: f.search, categoryIds: f.categoryIds, status: f.status, sort: f.sort, dir: f.dir,
      limit: f.pageSize, offset: (f.page - 1) * f.pageSize,
    }),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
  })
}

export function useProspectById(id) {
  const { orgId, enabled } = useReady()
  return useQuery({
    queryKey: prospectKeys.byId(orgId, id),
    queryFn: async () => (await getProspectsByIds([id]))[0] ?? null,
    enabled: enabled && Boolean(id),
  })
}

export function useProspectCategories() {
  const { orgId, enabled } = useReady()
  const q = useQuery({
    queryKey: prospectKeys.categories(orgId), queryFn: listCategories, enabled, staleTime: 1000 * 60 * 5,
  })
  const all = q.data ?? []
  return {
    all,                                              // incl. archived (matching, admin screen)
    active: all.filter((c) => c.status === 'active'), // pickers and filters
    isLoading: q.isLoading, isError: q.isError, error: q.error, refetch: q.refetch,
  }
}

export function useCategoryUsage() {
  const { orgId, enabled } = useReady()
  return useQuery({ queryKey: prospectKeys.usage(orgId), queryFn: getCategoryUsage, enabled })
}

function useInvalidating(fn, { leads = false, categories = false } = {}) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: prospectKeys.root() })
      if (categories) qc.invalidateQueries({ queryKey: ['prospect-categories'] })
      if (leads) {
        qc.invalidateQueries({ queryKey: ['leads'] })
        useLeadsStore.getState().initialize?.()
      }
    },
  })
}

export const useCreateProspect = () => useInvalidating(createProspect, { categories: true })
export const useUpdateProspect = () => useInvalidating(({ id, ...rest }) => updateProspect(id, rest), { categories: true })
export const useDeleteProspect = () => useInvalidating(deleteProspect, { categories: true })
export const useLinkProspect   = () => useInvalidating(({ id, ...links }) => linkProspect(id, links))
export const useImportProspects = () => useInvalidating(({ rows, onProgress }) => importProspectRows(rows, { onProgress }), { categories: true })

export function useConvertProspects() {
  const user = useAuthStore((s) => s.user)
  const qc = useQueryClient()
  return useMutation({
    /** ids → { converted: n, failed: [{id, message}] }; one failure never stops the rest. */
    mutationFn: async (ids) => {
      let converted = 0; const failed = []
      for (const id of ids) {
        try { await convertProspectToLead(id, user); converted += 1 } catch (e) { failed.push({ id, message: e.message }) }
      }
      return { converted, failed }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: prospectKeys.root() })
      qc.invalidateQueries({ queryKey: ['leads'] })
      useLeadsStore.getState().initialize?.()
    },
  })
}

// Category admin
export const useCreateCategory     = () => useInvalidating(createCategory, { categories: true })
export const useRenameCategory     = () => useInvalidating(({ id, name }) => renameCategory(id, name), { categories: true })
export const useSetCategoryStatus  = () => useInvalidating(({ id, status }) => setCategoryStatus(id, status), { categories: true })
export const useSaveCategoryOrder  = () => useInvalidating(saveCategoryOrder, { categories: true })
export const useRemoveCategory     = () => useInvalidating(removeCategory, { categories: true })

// ── Comments (step089) ────────────────────────────────────────────────────────
// Keys live under ['prospects', orgId, …] so a company switch / the existing
// prefix invalidation covers them too.

export const commentKeys = {
  list: (orgId, prospectId) => ['prospects', orgId, 'comments', prospectId],
}

export function useProspectComments(prospectId) {
  const { orgId, enabled } = useReady()
  return useInfiniteQuery({
    queryKey: commentKeys.list(orgId, prospectId),
    queryFn: ({ pageParam }) => listComments(prospectId, { offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last.hasMore ? all.reduce((n, p) => n + p.rows.length, 0) : undefined),
    enabled: enabled && Boolean(prospectId),
  })
}

/** The list rows (counts, last activity) and this prospect's header need a refresh after any comment change. */
function useRefreshAfterComment(prospectId) {
  const qc = useQueryClient()
  const { orgId } = useReady()
  return () => {
    qc.invalidateQueries({ queryKey: commentKeys.list(orgId, prospectId) })
    qc.invalidateQueries({ queryKey: ['prospects', orgId, 'list'] })
    qc.invalidateQueries({ queryKey: prospectKeys.byId(orgId, prospectId) })
  }
}

/** Optimistic add: the comment shows at once, and is taken back if the save fails. */
export function useAddComment(prospectId) {
  const qc = useQueryClient()
  const { orgId } = useReady()
  const user = useAuthStore((s) => s.user)
  const refresh = useRefreshAfterComment(prospectId)
  const key = commentKeys.list(orgId, prospectId)
  return useMutation({
    mutationFn: (body) => addComment(prospectId, body),
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData(key)
      const temp = {
        id: `pending-${Date.now()}`, prospectId, body: String(body).trim(), createdBy: user?.id ?? null,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        authorName: user?.name ?? '', authorAvatar: user?.avatar ?? null, pending: true,
      }
      qc.setQueryData(key, (old) => {
        if (!old?.pages?.length) return { pages: [{ rows: [temp], hasMore: false }], pageParams: [0] }
        const [first, ...rest] = old.pages
        return { ...old, pages: [{ ...first, rows: [temp, ...first.rows] }, ...rest] }
      })
      return { previous }
    },
    onError: (_e, _b, ctx) => { qc.setQueryData(key, ctx?.previous) },
    onSettled: refresh,
  })
}

export function useUpdateComment(prospectId) {
  const refresh = useRefreshAfterComment(prospectId)
  return useMutation({ mutationFn: ({ id, body }) => updateComment(id, body), onSettled: refresh })
}

export function useDeleteComment(prospectId) {
  const refresh = useRefreshAfterComment(prospectId)
  return useMutation({ mutationFn: (id) => deleteComment(id), onSettled: refresh })
}

// ── Follow-up (step089) ───────────────────────────────────────────────────────
// "Set follow-up" reuses the Add activity dialog but writes ONLY a task: tasks can
// point at any record by related_type / related_id (025), whereas an activity row
// for a prospect could not be read back by non-admins (013 has no prospect branch).
export function useProspectFollowUp(prospect) {
  const user = useAuthStore((s) => s.user)
  const createTask = useCreateTask()
  const saveActivity = async ({ followUpDate, followUpType, description, result }) => {
    if (!followUpDate) throw new Error('Pick a follow-up date.')
    await createTask.mutateAsync({
      title:        `${followUpType} follow-up — ${prospect.company}`,
      description:  (result || description || '').slice(0, 500),
      type:         followUpType === 'Call' ? 'Call' : 'Follow-up',
      status:       'Todo',
      priority:     'Medium',
      dueDate:      followUpDate,
      assignee:     user?.name || '',
      relatedType:  'Prospect',
      relatedId:    prospect.id,
      relatedLabel: prospect.company,
    })
    return { ok: true }
  }
  return { saveActivity }
}
