// ─── Analytics Service ────────────────────────────────────────────────────────
//
// Real Supabase aggregation queries that replace the mock data in analyticsData.js.
// Called exclusively by analyticsData.js — no component imports this directly.
//
// Design principles
// ─────────────────
// • Every function returns the EXACT same shape as the mock it replaces —
//   the hook and component layers require zero changes.
// • Queries are scoped by `created_at` >= dateFrom using the range param.
// • On any Supabase error the function logs the error and returns the same
//   shape with zeroes/empty arrays so the UI never crashes on empty DB.
// • Computation happens in-memory from raw rows — no Postgres RPC/aggregate
//   functions needed, avoiding permission issues with non-admin roles.
//
// Range → dateFrom mapping
// ──────────────────────────────────────────────────────────
//  '7d'  → 7 days ago    '30d' → 30 days ago
//  '90d' → 90 days ago   '1y'  → 365 days ago

import { supabase } from '../lib/supabaseClient.js'
import { isRowOverdue, localISODate } from '../lib/dates.js'
import { leadMoneyTotals } from '../lib/analyticsMath.js'
import { countByStatus, isOpenLead } from '../lib/leadStatus.js'
import { getClients } from './clientsService.js'
import { getOffboardings } from './clientOffboardingService.js'
import { offboardingFigures } from '../lib/analyticsView.js'
import { listProspects } from './prospectsService.js'
import { financialYearStart, parseFyKey } from '../lib/financialYear.js'

// ── Helpers ───────────────────────────────────────────────────────────────────

function rangeToDate(range) {
  const fy = parseFyKey(range)          // step118: "This financial year" arrives as 'fy:<start month>'
  if (fy) return financialYearStart(fy, new Date())
  const d = new Date()
  const days = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : 365
  d.setDate(d.getDate() - days)
  return localISODate(d)
}

// Summarise counts per group
function countBy(arr, keyFn) {
  return arr.reduce((acc, item) => {
    const k = keyFn(item)
    acc[k] = (acc[k] || 0) + 1
    return acc
  }, {})
}

// ── Figures strip (Overview) ──────────────────────────────────────────────────
// The six figures drawn in design-reference/analytics.html. Money is the DERIVED lead value of the ACTIVE leads
// created in the period (the card says "active leads"); counts are of every lead created in the period.

export async function getKpiSummary(range) {
  const dateFrom = rangeToDate(range)
  const zeros = () => ({ value: 0, trend: 0 })

  try {
    const [leadsRes, tasksRes, meetingsRes] = await Promise.all([
      // step090: no stage. Money columns for the derived lead value. status picks the active leads.
      supabase.from('leads').select('value, otc, mmc, amc, recurring_type, status, created_at').gte('created_at', dateFrom),
      supabase.from('tasks').select('status, created_at').gte('created_at', dateFrom),
      supabase.from('meetings').select('status, created_at').gte('created_at', dateFrom),
    ])

    const leads    = leadsRes.data    ?? []
    const tasks    = tasksRes.data    ?? []
    const meetings = meetingsRes.data ?? []

    const active       = leads.filter((l) => isOpenLead(l))
    const leadMoney    = leadMoneyTotals(active)   // derived value, never a deal-value field
    const completedT   = tasks.filter((t) => t.status === 'Completed').length
    const taskRate     = tasks.length > 0 ? (completedT / tasks.length) * 100 : 0
    const completedM   = meetings.filter((m) => m.status === 'Completed').length

    return {
      pipelineValue:      { value: leadMoney.value,         trend: 0 },
      leadOtc:            { value: leadMoney.otc,           trend: 0 },
      leadRecurring:      { value: leadMoney.recurringYear, trend: 0 },
      activeLeads:        { value: active.length,           trend: 0 },
      leadCount:          { value: leads.length,            trend: 0 },
      taskCompletionRate: { value: Math.round(taskRate),    trend: 0 },
      meetingsConducted:  { value: completedM,              trend: 0 },
    }
  } catch (err) {
    console.error('[analyticsService] getKpiSummary:', err.message)
    return {
      pipelineValue: zeros(), leadOtc: zeros(), leadRecurring: zeros(), activeLeads: zeros(),
      leadCount: zeros(), taskCompletionRate: zeros(), meetingsConducted: zeros(),
    }
  }
}

// ── Clients and terms ─────────────────────────────────────────────────────────
// Read through the same service the Clients list uses, so "has terms" and "monthly" mean exactly what that list shows.
// monthly = the sum of each client's monthly figure from its active commercial terms (without VAT).

export async function getClientFigures() {
  try {
    const rows = await getClients()
    const byStatus = {}
    let withTerms = 0
    let monthly = 0
    let counted = 0
    for (const c of rows) {
      const k = c.status || 'Active'
      byStatus[k] = (byStatus[k] || 0) + 1
      if (c.status === 'Offboarded') continue   // step117b: offboarded clients are not in the totals or the monthly figure
      counted += 1
      if (c.hasTerms) withTerms += 1
      monthly += Number(c.termsMonthly || 0)
    }
    const order = ['Active', 'Paused', 'Closed', 'Lost']
    const statuses = [
      ...order.map((name) => ({ name, count: byStatus[name] || 0 })),
      ...Object.keys(byStatus).filter((k) => !order.includes(k)).map((name) => ({ name, count: byStatus[name] })),
    ]
    return { total: counted, withTerms, withoutTerms: counted - withTerms, monthly, statuses }
  } catch (err) {
    console.error('[analyticsService] getClientFigures:', err.message)
    return { total: 0, withTerms: 0, withoutTerms: 0, monthly: 0, statuses: [] }
  }
}

// step117b: who left and why, from client_offboardings (date = the day the client left).
export async function getOffboardingStats(today) {
  try {
    return offboardingFigures(await getOffboardings(), today)
  } catch (err) {
    console.error('[analyticsService] getOffboardingStats:', err.message)
    return offboardingFigures([], today)
  }
}

// ── Prospect total (for "Prospect to lead to client") ─────────────────────────
// One row asked for; the list RPC already returns the total count with it.

export async function getProspectTotal() {
  try {
    const { total } = await listProspects({ limit: 1, offset: 0 })
    return total
  } catch (err) {
    console.error('[analyticsService] getProspectTotal:', err.message)
    return 0
  }
}

function buildTimeBuckets(range) {
  const today = new Date()
  if (range === '7d') {
    const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
    return days.map((label, i) => ({
      label, revenue: 0, deals: 0, target: 7500,
      date: (() => { const d = new Date(today); d.setDate(d.getDate() - (6 - i)); return d })(),
    }))
  }
  if (range === '30d') {
    return ['W1','W2','W3','W4'].map((label, i) => ({
      label, revenue: 0, deals: 0, target: 30000,
      weekOffset: i,
    }))
  }
  if (range === '90d') {
    const months = []
    for (let i = 2; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1)
      months.push({
        label: d.toLocaleString('en', { month: 'short' }),
        month: d.getMonth(),
        year: d.getFullYear(),
        revenue: 0, deals: 0, target: 40000,
      })
    }
    return months
  }
  // 1y — monthly
  const months = []
  for (let i = 11; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1)
    months.push({
      label: d.toLocaleString('en', { month: 'short' }),
      month: d.getMonth(),
      year: d.getFullYear(),
      revenue: 0, deals: 0, target: 50000,
    })
  }
  return months
}

function dateToBucket(dateStr, range) {
  const d = new Date(dateStr)
  if (range === '7d') {
    return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]
  }
  if (range === '30d') {
    const day = d.getDate()
    if (day <= 7)  return 'W1'
    if (day <= 14) return 'W2'
    if (day <= 21) return 'W3'
    return 'W4'
  }
  // 90d and 1y — use month short name
  return d.toLocaleString('en', { month: 'short' })
}

// ── Leads by status (step099; was by priority in step090) ─────────────────────
// Replaces the stage funnel: stage is disabled in this app, so every lead sat in
// "New". Lead Status is a real field. All five statuses are listed, zeros included.

export async function getLeadStatuses(range) {
  const dateFrom = rangeToDate(range)
  try {
    const { data, error } = await supabase
      .from('leads')
      .select('status, created_at')
      .gte('created_at', dateFrom)
    if (error) throw error
    return countByStatus(data ?? [])
  } catch (err) {
    console.error('[analyticsService] getLeadStatuses:', err.message)
    return []
  }
}

// ── Lead Source Breakdown ─────────────────────────────────────────────────────

export async function getLeadsBySource(range) {
  const dateFrom = rangeToDate(range)

  try {
    const { data, error } = await supabase
      .from('leads')
      .select('source, created_at')
      .gte('created_at', dateFrom)
    if (error) throw error

    const counts = countBy(data ?? [], (r) => r.source || 'Not set')
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
    })).sort((a, b) => b.value - a.value)
  } catch (err) {
    console.error('[analyticsService] getLeadsBySource:', err.message)
    return []
  }
}

// ── Lead Stats Monthly ────────────────────────────────────────────────────────

export async function getLeadStats(range) {
  const dateFrom = rangeToDate(range)

  try {
    const { data, error } = await supabase
      .from('leads')
      .select('created_at')
      .gte('created_at', dateFrom)
    if (error) throw error

    const rows = data ?? []
    const buckets = buildTimeBuckets(range)
    rows.forEach((r) => {
      const label = dateToBucket(r.created_at, range)
      const b = buckets.find((bk) => bk.label === label)
      if (!b) return
      b.new  = (b.new  || 0) + 1
    })
    return buckets.map((b) => ({ label: b.label, new: b.new || 0 }))   // step090: no stage outcomes
  } catch (err) {
    console.error('[analyticsService] getLeadStats:', err.message)
    return []
  }
}

// ── Task Statistics ───────────────────────────────────────────────────────────

export async function getTaskStats(range) {
  const dateFrom = rangeToDate(range)

  try {
    const { data, error } = await supabase
      .from('tasks')
      // due_date is selected because overdue is DERIVED from it. The old query
      // omitted it and read statusCounts['Overdue'] instead — a value nothing
      // writes, so the KPI read zero permanently.
      .select('status, priority, created_at, due_date')
      .gte('created_at', dateFrom)
    if (error) throw error

    const rows = data ?? []
    const statusCounts    = countBy(rows, (r) => r.status)
    const priorityCounts  = countBy(rows, (r) => r.priority)
    const total           = rows.length
    const completed       = statusCounts['Completed'] || 0
    const overdue         = rows.filter(isRowOverdue).length
    const completionRate  = total > 0 ? parseFloat(((completed / total) * 100).toFixed(1)) : 0

    // Weekly completion trend over last 8 weeks
    const now = new Date()
    const completionTrend = Array.from({ length: 8 }, (_, i) => {
      const weekStart = new Date(now)
      weekStart.setDate(weekStart.getDate() - (7 - i) * 7)
      const weekEnd   = new Date(weekStart)
      weekEnd.setDate(weekEnd.getDate() + 7)
      const inWeek  = rows.filter((r) => {
        const d = new Date(r.created_at)
        return d >= weekStart && d < weekEnd
      })
      return {
        label:     `W${i + 1}`,
        total:     inWeek.length,
        completed: inWeek.filter((r) => r.status === 'Completed').length,
      }
    })

    return {
      // ── Why 'Overdue' is not a slice here ──────────────────────────────
      // These slices must be mutually exclusive and sum to `total`, which is
      // what TaskAnalyticsCharts divides by for its percentages. An overdue
      // task is ALSO Todo or In Progress, so including it double-counted —
      // harmless only while the derived count was stuck at zero. It is
      // returned as overdueCount below and already has its own KPI tile.
      byStatus: [
        { name: 'Completed',   value: statusCounts['Completed']   || 0 },
        { name: 'In Progress', value: statusCounts['In Progress'] || 0 },
        { name: 'Todo',        value: statusCounts['Todo']        || 0 },
      ],
      byPriority: [
        { name: 'Urgent', value: priorityCounts['Urgent'] || 0 },
        { name: 'High',   value: priorityCounts['High']   || 0 },
        { name: 'Medium', value: priorityCounts['Medium'] || 0 },
        { name: 'Low',    value: priorityCounts['Low']    || 0 },
      ],
      completionTrend,
      totalTasks: total,
      completionRate,
      overdueCount: overdue,
    }
  } catch (err) {
    console.error('[analyticsService] getTaskStats:', err.message)
    return {
      byStatus: [], byPriority: [], completionTrend: [],
      totalTasks: 0, completionRate: 0, overdueCount: 0,
    }
  }
}

// ── Meeting Statistics ────────────────────────────────────────────────────────

export async function getMeetingStats(range) {
  const dateFrom = rangeToDate(range)

  try {
    const { data, error } = await supabase
      .from('meetings')
      .select('status, duration_mins, created_at')
      .gte('created_at', dateFrom)
    if (error) throw error

    const rows    = data ?? []
    const statusC = countBy(rows, (r) => r.status)
    const total   = rows.length
    const completed = statusC['Completed'] || 0
    const avgDur  = rows.length > 0
      ? Math.round(rows.reduce((s, r) => s + Number(r.duration_mins || 60), 0) / rows.length)
      : 0


    return {
      byStatus: [
        { name: 'Completed',   value: statusC['Completed']   || 0 },
        { name: 'Scheduled',   value: statusC['Scheduled']   || 0 },
        { name: 'Rescheduled', value: statusC['Rescheduled'] || 0 },
        { name: 'Cancelled',   value: statusC['Cancelled']   || 0 },
      ],
      totalMeetings: total,
      completionRate: total > 0 ? parseFloat(((completed / total) * 100).toFixed(1)) : 0,
      avgDurationMins: avgDur,
    }
  } catch (err) {
    console.error('[analyticsService] getMeetingStats:', err.message)
    return { byStatus: [], totalMeetings: 0, completionRate: 0, avgDurationMins: 0 }
  }
}
