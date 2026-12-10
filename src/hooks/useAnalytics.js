import { useQuery } from '@tanstack/react-query'
import {
  fetchKpiSummary,
  fetchClientFigures,
  fetchOffboardingStats,
  fetchProspectTotal,
  fetchLeadStatuses,
  fetchLeadsBySource,
  fetchLeadStats,
  fetchTaskStats,
  fetchMeetingStats,
} from '../lib/analyticsData.js'

// ── Query keys ────────────────────────────────────────────────────────────────
export const analyticsKeys = {
  kpi:      (range) => ['analytics', 'kpi',      range],
  clients:  ()      => ['analytics', 'clients'],
  offboardings: ()  => ['analytics', 'offboardings'],
  prospects: ()     => ['analytics', 'prospects'],
  statuses: (range) => ['analytics', 'statuses', range],
  sources:  (range) => ['analytics', 'sources',  range],
  leads:    (range) => ['analytics', 'leads',    range],
  tasks:    (range) => ['analytics', 'tasks',    range],
  meetings: (range) => ['analytics', 'meetings', range],
}

const STALE = 1000 * 60 * 3 // 3 minutes

// ── The `enabled` gate ────────────────────────────────────────────────────────
//
// step056. Every hook below now takes an optional { enabled }, defaulting to
// true so no existing call site changes behaviour.
//
// This is the same lesson useDashboard.js already carries, and the reason is
// worth repeating because it is not visible in the JSX: A HOOK FETCHES WHEREVER
// IT IS CALLED. Rendering it behind a condition stops the markup and nothing
// else. AnalyticsPage called all nine of these unconditionally and drew eleven
// charts in one column, so every visit fired nine queries to fill a page most
// of which was below the fold. The gate has to be on the QUERY, not the render.

// ── Hooks ─────────────────────────────────────────────────────────────────────

export function useAnalyticsKpi(range, { enabled = true } = {}) {
  return useQuery({
    queryKey: analyticsKeys.kpi(range),
    queryFn:  () => fetchKpiSummary(range),
    staleTime: STALE,
    enabled,
  })
}

export function useAnalyticsClients({ enabled = true } = {}) {
  return useQuery({
    queryKey: analyticsKeys.clients(),
    queryFn:  () => fetchClientFigures(),
    staleTime: STALE,
    enabled,
  })
}

export function useAnalyticsOffboardings(today, { enabled = true } = {}) {
  return useQuery({
    queryKey: [...analyticsKeys.offboardings(), today],
    queryFn:  () => fetchOffboardingStats(today),
    staleTime: STALE,
    enabled,
  })
}

export function useAnalyticsProspects({ enabled = true } = {}) {
  return useQuery({
    queryKey: analyticsKeys.prospects(),
    queryFn:  () => fetchProspectTotal(),
    staleTime: STALE,
    enabled,
  })
}

export function useAnalyticsLeadStatuses(range, { enabled = true } = {}) {
  return useQuery({
    queryKey: analyticsKeys.statuses(range),
    queryFn:  () => fetchLeadStatuses(range),
    staleTime: STALE,
    enabled,
  })
}

export function useAnalyticsSources(range, { enabled = true } = {}) {
  return useQuery({
    queryKey: analyticsKeys.sources(range),
    queryFn:  () => fetchLeadsBySource(range),
    staleTime: STALE,
    enabled,
  })
}

export function useAnalyticsLeads(range, { enabled = true } = {}) {
  return useQuery({
    queryKey: analyticsKeys.leads(range),
    queryFn:  () => fetchLeadStats(range),
    staleTime: STALE,
    enabled,
  })
}

export function useAnalyticsTasks(range, { enabled = true } = {}) {
  return useQuery({
    queryKey: analyticsKeys.tasks(range),
    queryFn:  () => fetchTaskStats(range),
    staleTime: STALE,
    enabled,
  })
}

export function useAnalyticsMeetings(range, { enabled = true } = {}) {
  return useQuery({
    queryKey: analyticsKeys.meetings(range),
    queryFn:  () => fetchMeetingStats(range),
    staleTime: STALE,
    enabled,
  })
}

