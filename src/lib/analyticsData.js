// ─── Analytics Data Layer ─────────────────────────────────────────────────────
//
// Public API used by useAnalytics.js hooks.
// Each function delegates to analyticsService.js (real Supabase queries).
// If the DB is empty, analyticsService returns zeroes/empty arrays — the UI
// renders empty states rather than crashing.
//
// DO NOT import analyticsService directly in components or hooks —
// always use these wrappers so the contract is preserved.

import {
  getKpiSummary,
  getClientFigures,
  getOffboardingStats,
  getProspectTotal,
  getLeadStatuses,
  getLeadsBySource,
  getLeadStats,
  getTaskStats,
  getMeetingStats,
} from '../services/analyticsService.js'

// ── Public fetch functions (same signatures as the previous mock versions) ────

export async function fetchKpiSummary(range) {
  return getKpiSummary(range)
}

export async function fetchClientFigures() {
  return getClientFigures()
}

export async function fetchOffboardingStats(today) {
  return getOffboardingStats(today)
}

export async function fetchProspectTotal() {
  return getProspectTotal()
}

export async function fetchLeadStatuses(range) {
  return getLeadStatuses(range)
}

export async function fetchLeadsBySource(range) {
  return getLeadsBySource(range)
}

export async function fetchLeadStats(range) {
  return getLeadStats(range)
}

export async function fetchTaskStats(range) {
  return getTaskStats(range)
}

export async function fetchMeetingStats(range) {
  return getMeetingStats(range)
}

// ── Date Range Constants ──────────────────────────────────────────────────────

export const DATE_RANGES = [
  { value: '7d',  label: 'Last 7 days'  },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '1y',  label: 'This year'    },
  { value: 'fy',  label: 'This financial year' },
]

import { shortMoney } from './money.js'

// ── Format helpers ────────────────────────────────────────────────────────────

export function fmtCurrency(v) {
  return shortMoney(v)   // step090: the one shared short-money formatter (lib/money.js)
}

export function fmtNum(v) {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000)     return `${(v / 1_000).toFixed(0)}K`
  return String(v)
}
