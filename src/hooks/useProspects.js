// ─── Prospects React Query hooks ──────────────────────────────────────────────
//
// step087. Every key carries the ACTIVE ORGANISATION ID plus the filters and the
// page, so a company switch can never show the other company's rows (the switcher
// also clears the whole cache). Mutations invalidate the prefix ['prospects'].

import { useCallback } from 'react'
import { useQuery, useInfiniteQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { useLeadsStore } from '../stores/leadsStore.js'
import { useActiveOrg } from './useOrganizations.js'
import { useCreateTask } from './useTasks.js'
import { useProspectsStore } from '../stores/prospectsStore.js'
import { addPending, replacePending, dropRow, mergeSaved, serverRowCount } from '../lib/commentCache.js'
import { keysAfterProspectChange, reloadsLeadsStore } from '../lib/prospectRefresh.js'
import { dbg } from '../lib/debugProspectComments.js'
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

/** step106: THE one way a prospect change makes the screen current. `refresh(kind, id)` invalidates the
 *  keys in lib/prospectRefresh.js (no page reload: scroll, open tab and drafts stay) and, for a
 *  convert, reloads the Leads store quietly (no blank list). */
export function useProspectRefresh() {
  const qc = useQueryClient()
  const { orgId } = useActiveOrg()
  return useCallback((kind, id) => {
    const jobs = keysAfterProspectChange(kind, orgId, id).map((queryKey) => qc.invalidateQueries({ queryKey }))
    if (reloadsLeadsStore(kind)) jobs.push(useLeadsStore.getState().reloadQuiet())
    return Promise.allSettled(jobs)
  }, [qc, orgId])
}

function useInvalidating(fn, kind, idOf = (v) => v?.id ?? (typeof v === 'string' ? v : undefined)) {
  const refresh = useProspectRefresh()
  return useMutation({
    mutationFn: fn,
    onSuccess: (_r, vars) => { refresh(kind, idOf(vars)) },
  })
}

export const useCreateProspect = () => useInvalidating(createProspect, 'field')
export const useUpdateProspect = () => useInvalidating(({ id, ...rest }) => updateProspect(id, rest), 'field')
export const useDeleteProspect = () => useInvalidating(deleteProspect, 'delete')
export const useLinkProspect   = () => useInvalidating(({ id, ...links }) => linkProspect(id, links), 'link')
export const useImportProspects = () => useInvalidating(({ rows, onProgress }) => importProspectRows(rows, { onProgress }), 'import')

export function useConvertProspects() {
  const user = useAuthStore((s) => s.user)
  const refresh = useProspectRefresh()
  return useMutation({
    /** ids → { converted: n, failed: [{id, message}] }; one failure never stops the rest. */
    mutationFn: async (ids) => {
      let converted = 0; const failed = []
      for (const id of ids) {
        try { await convertProspectToLead(id, user); converted += 1 } catch (e) { failed.push({ id, message: e.message }) }
      }
      return { converted, failed }
    },
    onSettled: (_r, _e, ids) => { refresh('convert', ids?.[0]) },
  })
}

// Category admin
export const useCreateCategory     = () => useInvalidating(createCategory, 'field')
export const useRenameCategory     = () => useInvalidating(({ id, name }) => renameCategory(id, name), 'field')
export const useSetCategoryStatus  = () => useInvalidating(({ id, status }) => setCategoryStatus(id, status), 'field')
export const useSaveCategoryOrder  = () => useInvalidating(saveCategoryOrder, 'field')
export const useRemoveCategory     = () => useInvalidating(removeCategory, 'field')

// ── Comments (step089) ────────────────────────────────────────────────────────
// Keys live under ['prospects', orgId, …] so a company switch / the existing
// prefix invalidation covers them too.

export const commentKeys = {
  list: (orgId, prospectId) => ['prospects', orgId, 'comments', prospectId],
}

// step101: comments we saved ourselves, per list key. A refetch that does not contain one yet
// (lag, or a company mismatch hiding it) puts it back instead of making it vanish; it leaves
// this map the moment the server returns it. See lib/commentCache.js.
const savedComments = new Map()   // key string → Map(id → row)
const keyStr = (k) => JSON.stringify(k)

export function useProspectComments(prospectId) {
  const { orgId, enabled } = useReady()
  const key = commentKeys.list(orgId, prospectId)
  return useInfiniteQuery({
    queryKey: key,
    queryFn: async ({ pageParam }) => {
      const page = await listComments(prospectId, { offset: pageParam })
      dbg('read', { orgUsedToRead: orgId, queryKey: key, offset: pageParam, rowCount: page.rows.length, rowOrgs: [...new Set(page.rows.map((r) => r.orgId))] })   // step106 debug
      if (pageParam !== 0) return page
      const { page: merged, stillMissing } = mergeSaved(page, savedComments.get(keyStr(key)))
      savedComments.set(keyStr(key), stillMissing)
      return merged
    },
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last.hasMore ? serverRowCount(all) : undefined),
    enabled: enabled && Boolean(prospectId),
  })
}

/** The list rows (counts, last activity) and this prospect's header need a refresh after any comment change. */
function useRefreshAfterComment(prospectId) {
  const refresh = useProspectRefresh()
  return () => refresh('comment', prospectId)
}

/**
 * Optimistic add. The comment shows at once at the top; on success the saved row takes its
 * place; only a real failure removes it (the composer then gets the text back and the real
 * error). A refetch can never drop it. `retry` is just mutate again with the same text.
 */
export function useAddComment(prospectId) {
  const qc = useQueryClient()
  const { orgId } = useReady()
  const user = useAuthStore((s) => s.user)
  const refresh = useRefreshAfterComment(prospectId)
  const key = commentKeys.list(orgId, prospectId)
  return useMutation({
    mutationFn: (body) => {
      dbg('write', { orgUsedToWrite: orgId, prospectId, queryKey: key })   // step106 debug
      return addComment(prospectId, body)
    },
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: key })
      const now = new Date().toISOString()
      const temp = {
        id: `pending-${Date.now()}`, prospectId, body: String(body).trim(), createdBy: user?.id ?? null,
        createdAt: now, updatedAt: now,
        authorName: user?.name ?? '', authorAvatar: user?.avatar ?? null, pending: true,
      }
      qc.setQueryData(key, (old) => addPending(old, temp))
      return { tempId: temp.id }
    },
    onSuccess: (saved, _body, ctx) => {
      dbg('insert returned', { orgReturnedByInsert: saved.orgId, id: saved.id })   // step106 debug
      const m = savedComments.get(keyStr(key)) ?? new Map()
      m.set(saved.id, saved); savedComments.set(keyStr(key), m)
      qc.setQueryData(key, (old) => replacePending(old, ctx.tempId, saved))
      refresh()
    },
    onError: (_e, _b, ctx) => { qc.setQueryData(key, (old) => dropRow(old, ctx?.tempId)) },
  })
}

export function useUpdateComment(prospectId) {
  const refresh = useRefreshAfterComment(prospectId)
  return useMutation({ mutationFn: ({ id, body }) => updateComment(id, body), onSettled: refresh })
}

export function useDeleteComment(prospectId) {
  const refresh = useRefreshAfterComment(prospectId)
  const { orgId } = useReady()
  return useMutation({
    mutationFn: (id) => deleteComment(id),
    onSuccess: (_r, id) => { savedComments.get(keyStr(commentKeys.list(orgId, prospectId)))?.delete(id) },
    onSettled: refresh,
  })
}

// ── Follow-up (step089) ───────────────────────────────────────────────────────
// "Set follow-up" reuses the Add activity dialog but writes ONLY a task: tasks can
// point at any record by related_type / related_id (025), whereas an activity row
// for a prospect could not be read back by non-admins (013 has no prospect branch).
export function useProspectFollowUp(prospect) {
  const user = useAuthStore((s) => s.user)
  const createTask = useCreateTask()
  const refresh = useProspectRefresh()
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
    refresh('followup', prospect.id)   // step106: the page, the list's last-activity and the Tasks list reload
    return { ok: true }
  }
  return { saveActivity }
}
