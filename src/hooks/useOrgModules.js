// ─── useOrgModules ────────────────────────────────────────────────────────────
//
// step077. THE hook for the managed module list. Any part of the CRM that needs
// module names imports this (see "How another module adopts the managed list" in
// HANDOVER-FRONTEND-5.md) — never lib/modules.js directly.
//
// Cache key includes the ACTIVE ORGANISATION ID, so after the company switcher
// changes org the list is a different cache entry (the switcher also clears the
// whole cache). If the list cannot be loaded, `isError` is true AND `modules` is
// the built-in fallback list — callers show a visible notice, never silence.

import { useMemo, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { useLeadsStore } from '../stores/leadsStore.js'
import { useMyOrganizations } from './useOrganizations.js'
import {
  listOrgModules, createOrgModule, updateOrgModuleDescription, setOrgModuleStatus,
  saveOrgModuleOrder, getModuleUsage, renameOrgModule, removeOrgModule,
} from '../services/modulesService.js'
import {
  FALLBACK_MODULES, bySortOrder, buildNameMap, getSelectableModules, splitByManaged,
} from '../lib/moduleList.js'

export const moduleKeys = {
  root:  ()      => ['org-modules'],
  list:  (orgId) => ['org-modules', orgId, 'list'],
  usage: (orgId) => ['org-modules', orgId, 'usage'],
}

function useActiveOrgId() {
  const orgs = useMyOrganizations()
  const id = orgs.data?.find((o) => o.is_current)?.org_id ?? null
  return { orgId: id, settled: Boolean(id) || orgs.isError }
}

export function useOrgModules() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const { orgId, settled } = useActiveOrgId()
  const q = useQuery({
    queryKey: moduleKeys.list(orgId),
    queryFn:  listOrgModules,
    enabled:  isAuthenticated && settled,
    staleTime: 1000 * 60 * 5,
  })

  const usingFallback = q.isError || !q.data
  const all = useMemo(
    () => (q.data ? q.data.slice().sort(bySortOrder) : FALLBACK_MODULES),
    [q.data],
  )
  const active  = useMemo(() => all.filter((m) => m.status === 'active'), [all])
  const byName  = useMemo(() => buildNameMap(all), [all])
  const getSelectable = useCallback((sel) => getSelectableModules(all, sel), [all])
  const split         = useCallback((list) => splitByManaged(list, all), [all])

  return {
    modules: active,                       // active, in sort order — pickers & filters
    allModules: all,                       // incl. archived — admin screens
    byName,                                // Map(lowercase name → module)
    names: active.map((m) => m.name),
    getSelectableModules: getSelectable,   // (currentSelection) → active + archived-on-record
    splitModules: split,                   // (names) → { known, custom }
    isLoading: q.isLoading,
    isError: q.isError,
    error: q.error,
    isFallback: usingFallback,
    orgId,
    refetch: q.refetch,
  }
}

/** Usage counts (admin screen). Map(moduleId → { leads, clients }). */
export function useModuleUsage() {
  const { orgId, settled } = useActiveOrgId()
  return useQuery({
    queryKey: moduleKeys.usage(orgId),
    queryFn:  getModuleUsage,
    enabled:  settled,
    staleTime: 0,
  })
}

function useInvalidating(fn) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: moduleKeys.root() })
    },
  })
}

/** After a rename or removal the records changed too. */
function useInvalidatingRecords(fn) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: moduleKeys.root() })
      qc.invalidateQueries({ queryKey: ['clients'] })
      // Leads live in a Zustand store; its next initialize() picks the change up.
      useLeadsStore.getState().initialize()
    },
  })
}

export const useCreateModule        = () => useInvalidating(createOrgModule)
export const useUpdateModuleDesc    = () => useInvalidating(({ id, description }) => updateOrgModuleDescription(id, description))
export const useSetModuleStatus     = () => useInvalidating(({ id, status }) => setOrgModuleStatus(id, status))
export const useSaveModuleOrder     = () => useInvalidating(saveOrgModuleOrder)
export const useRenameModule        = () => useInvalidatingRecords(({ id, name }) => renameOrgModule(id, name))
export const useRemoveModule        = () => useInvalidatingRecords(removeOrgModule)
