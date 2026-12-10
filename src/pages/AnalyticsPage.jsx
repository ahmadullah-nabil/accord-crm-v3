// ─── AnalyticsPage ────────────────────────────────────────────────────────────
// step115b Batch 5: rebuilt from design-reference/analytics.html.
//   Tabs Overview / Leads / Clients / Activity (the section is in the URL: ?section=leads, so a refresh and Back keep it;
//   the Team tab and every per-person ranking are gone). The period (7d / 30d / 90d / Year) is kept in analyticsStore.
//   Every chart is a plain bar row with its number printed (components/analytics/BarCards.jsx), one teal, so no figure
//   depends on colour. Queries are gated to the tab that is showing (useAnalytics { enabled }).
//   Only Overview is drawn in the design. Leads, Clients and Activity reuse the same cards for figures that exist today.
import React from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { useAnalyticsStore } from '../stores/analyticsStore.js'
import { DATE_RANGES, fmtCurrency } from '../lib/analyticsData.js'
import { todayLocal } from '../lib/dates.js'
import { rangeKeyOf } from '../lib/financialYear.js'
import { useCompanySettings } from '../hooks/useSettings.js'
import { Segmented, SegButton } from '../components/ui/Segmented.jsx'
import {
  useAnalyticsKpi, useAnalyticsLeadStatuses, useAnalyticsSources, useAnalyticsLeads,
  useAnalyticsTasks, useAnalyticsMeetings, useAnalyticsClients, useAnalyticsProspects, useAnalyticsOffboardings,
} from '../hooks/useAnalytics.js'
import { StatCard, BarCard, Card } from '../components/analytics/BarCards.jsx'
import { withPct, statusRows, statusSubtitle, flowRows, sourceRows, termsLine } from '../lib/analyticsView.js'

const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'leads',    label: 'Leads'    },
  { id: 'clients',  label: 'Clients'  },
  { id: 'activity', label: 'Activity' },
]
const SECTION_IDS = SECTIONS.map((s) => s.id)
const RANGE_SHORT = { '7d': '7d', '30d': '30d', '90d': '90d', '1y': 'Year', fy: 'Fin. year' }
const num = (n) => Number(n || 0).toLocaleString('en-US')

function ClientsAndTerms({ clients, className = '' }) {
  const t = termsLine(clients?.data ?? {})
  const missing = clients?.data?.withoutTerms ?? 0
  return (
    <Card title="Clients and terms" className={className}>
      {clients?.isLoading ? <div className="h-3 bg-chip-grey-bg rounded-md" aria-busy="true" /> : (
        <>
          <div className="text-ds-13.5"><b>{t.text}</b> {t.tail}</div>
          <div className="h-3 rounded-md bg-chip-grey-bg"><div className="h-3 rounded-md bg-teal-600" style={{ width: `${t.pct}%` }} /></div>
          {missing > 0 && (
            <Link to="/clients" className="text-[13px] font-semibold text-teal-700 underline hover:text-teal-800">
              Add terms to the other {missing}
            </Link>
          )}
        </>
      )}
    </Card>
  )
}

export function AnalyticsPage() {
  const { selectedRange, setRange } = useAnalyticsStore()
  const { data: company } = useCompanySettings()   // step118: the financial year starts in the month set under Settings, Company
  const range = rangeKeyOf(selectedRange, company?.fiscalYear)

  const [searchParams, setSearchParams] = useSearchParams()
  const raw = searchParams.get('section')
  const section = SECTION_IDS.includes(raw) ? raw : 'overview'
  const setSection = (next) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'overview') params.delete('section')   // keep the default URL clean
    else params.set('section', next)
    setSearchParams(params, { replace: true })
  }

  const on = (...ids) => ({ enabled: ids.includes(section) })
  const kpi       = useAnalyticsKpi(range, on('overview', 'activity'))
  const statuses  = useAnalyticsLeadStatuses(range, on('overview'))
  const prospects = useAnalyticsProspects(on('overview'))
  const clients   = useAnalyticsClients(on('overview', 'clients'))
  const offboardings = useAnalyticsOffboardings(todayLocal(), on('clients'))   // step117b
  const sources   = useAnalyticsSources(range, on('overview', 'leads'))
  const leads     = useAnalyticsLeads(range, on('leads'))
  const tasks     = useAnalyticsTasks(range, on('activity'))
  const meetings  = useAnalyticsMeetings(range, on('activity'))

  const k = kpi.data ?? {}
  const cl = clients.data
  const retry = (q) => () => q.refetch()

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-[18px]">
          <h1 className="m-0 text-[22px] font-bold">Analytics</h1>
          <div className="flex gap-1.5" role="tablist" aria-label="Analytics sections">
            {SECTIONS.map((s) => (
              <button key={s.id} type="button" role="tab" aria-selected={section === s.id} onClick={() => setSection(s.id)}
                      className={`px-4 py-[9px] rounded-full text-sm ${section === s.id ? 'bg-teal-50 text-teal-800 font-semibold' : 'text-gray-700 font-medium hover:bg-gray-100'}`}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <Segmented>
          {DATE_RANGES.map((r) => (
            <SegButton key={r.value} active={selectedRange === r.value} onClick={() => setRange(r.value)}>
              {RANGE_SHORT[r.value] ?? r.label}
            </SegButton>
          ))}
        </Segmented>
      </div>

      {section === 'overview' && (
        <>
          {kpi.isError ? (
            <BarCard title="Figures" isError onRetry={retry(kpi)} />
          ) : (
            <div className="flex gap-3">
              <StatCard isLoading={kpi.isLoading} label="Lead pipeline value" value={fmtCurrency(k.pipelineValue?.value)} sub="active leads" />
              <StatCard isLoading={kpi.isLoading} label="Leads, one time" value={fmtCurrency(k.leadOtc?.value)} />
              <StatCard isLoading={kpi.isLoading} label="Leads, recurring per year" value={fmtCurrency(k.leadRecurring?.value)} />
              <StatCard isLoading={kpi.isLoading} label="Active leads" value={num(k.activeLeads?.value)} sub={`of ${num(k.leadCount?.value)} in period`} />
              <StatCard isLoading={clients.isLoading} label="Clients" value={num(cl?.total)} sub={`${num(cl?.withTerms)} with terms`} />
              <StatCard isLoading={clients.isLoading} label="Monthly recurring" value={fmtCurrency(cl?.monthly)} sub="clients, without VAT" />
            </div>
          )}

          <div className="flex gap-4 items-stretch">
            <BarCard className="flex-1" title="Leads by status" subtitle={statusSubtitle(statuses.data)}
                     rows={statusRows(statuses.data)} isLoading={statuses.isLoading} isError={statuses.isError} onRetry={retry(statuses)} empty="No leads in this period." />
            <BarCard className="flex-1" title="Prospect to lead to client"
                     rows={flowRows({ prospects: prospects.data, leads: k.leadCount?.value, clients: cl?.total })}
                     isLoading={prospects.isLoading || clients.isLoading || kpi.isLoading} isError={prospects.isError}
                     onRetry={retry(prospects)} />
          </div>

          <div className="flex gap-4 items-stretch">
            <BarCard className="flex-1" title="Leads by source" rows={sourceRows(sources.data)} isLoading={sources.isLoading}
                     isError={sources.isError} onRetry={retry(sources)} empty="No leads in this period." />
            <div className="flex-1 flex flex-col gap-4">
              <ClientsAndTerms clients={clients} />
              <div className="bg-white border border-gray-200 rounded-3xl p-[22px] flex gap-10">
                <div>
                  <div className="text-ds-12.5 text-gray-500">Meetings held</div>
                  <div className="text-2xl font-bold">{num(k.meetingsConducted?.value)}</div>
                </div>
                <div>
                  <div className="text-ds-12.5 text-gray-500">Task completion</div>
                  <div className="text-2xl font-bold">{num(k.taskCompletionRate?.value)}%</div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {section === 'leads' && (
        <div className="flex gap-4 items-stretch">
          <BarCard className="flex-1" title="Leads by source" rows={sourceRows(sources.data)} isLoading={sources.isLoading}
                   isError={sources.isError} onRetry={retry(sources)} empty="No leads in this period." />
          <BarCard className="flex-1" title="New leads over time"
                   rows={withPct((leads.data ?? []).map((b) => ({ label: b.label, value: b.new })))}
                   isLoading={leads.isLoading} isError={leads.isError} onRetry={retry(leads)} empty="No leads in this period." />
        </div>
      )}

      {section === 'clients' && (
        <>
        <div className="flex gap-4 items-stretch">
          <BarCard className="flex-1" title="Clients by status"
                   rows={withPct((cl?.statuses ?? []).map((s) => ({ label: s.name, value: s.count })))}
                   isLoading={clients.isLoading} isError={clients.isError} onRetry={retry(clients)} empty="No clients yet." />
          <div className="flex-1 flex flex-col gap-4">
            <ClientsAndTerms clients={clients} />
            <div className="bg-white border border-gray-200 rounded-3xl p-[22px] flex gap-10">
              <div>
                <div className="text-ds-12.5 text-gray-500">Clients</div>
                <div className="text-2xl font-bold">{num(cl?.total)}</div>
              </div>
              <div>
                <div className="text-ds-12.5 text-gray-500">Monthly recurring</div>
                <div className="text-2xl font-bold">{fmtCurrency(cl?.monthly)}</div>
                <div className="text-ds-12.5 text-gray-500">clients, without VAT</div>
              </div>
            </div>
          </div>
        </div>
        <div className="flex gap-4 items-stretch">
          <div className="flex-1">
            <StatCard isLoading={offboardings.isLoading} label="Offboarded this month" value={num(offboardings.data?.thisMonth)}
                      sub={offboardings.data?.thisMonth ? 'clients that left this month' : 'none this month'} />
          </div>
          <BarCard className="flex-1" title="Reasons for leaving" subtitle="All clients that have left"
                  rows={withPct((offboardings.data?.reasons ?? []).map((r) => ({ label: r.name, value: r.count })))}
                  isLoading={offboardings.isLoading} isError={offboardings.isError} onRetry={retry(offboardings)}
                  empty="No client has left yet." />
        </div>
        </>
      )}

      {section === 'activity' && (
        <>
          <div className="flex gap-3">
            <StatCard isLoading={tasks.isLoading} label="Tasks in period" value={num(tasks.data?.totalTasks)} />
            <StatCard isLoading={tasks.isLoading} label="Task completion" value={`${num(Math.round(tasks.data?.completionRate))}%`} />
            <StatCard isLoading={tasks.isLoading} label="Overdue tasks" value={num(tasks.data?.overdueCount)} />
            <StatCard isLoading={meetings.isLoading} label="Meetings in period" value={num(meetings.data?.totalMeetings)} />
            <StatCard isLoading={meetings.isLoading} label="Meetings held" value={num(k.meetingsConducted?.value)} />
            <StatCard isLoading={meetings.isLoading} label="Average meeting length" value={`${num(meetings.data?.avgDurationMins)} min`} />
          </div>
          <div className="flex gap-4 items-stretch">
            <BarCard className="flex-1" title="Tasks by status"
                     rows={withPct((tasks.data?.byStatus ?? []).map((r) => ({ label: r.name, value: r.value })))}
                     isLoading={tasks.isLoading} isError={tasks.isError} onRetry={retry(tasks)} empty="No tasks in this period." />
            <BarCard className="flex-1" title="Tasks by priority"
                     rows={withPct((tasks.data?.byPriority ?? []).map((r) => ({ label: r.name, value: r.value })))}
                     isLoading={tasks.isLoading} isError={tasks.isError} onRetry={retry(tasks)} empty="No tasks in this period." />
          </div>
          <div className="flex gap-4 items-stretch">
            <BarCard className="flex-1" title="Meetings by status"
                     rows={withPct((meetings.data?.byStatus ?? []).map((r) => ({ label: r.name, value: r.value })))}
                     isLoading={meetings.isLoading} isError={meetings.isError} onRetry={retry(meetings)} empty="No meetings in this period." />
          </div>
        </>
      )}
    </div>
  )
}

export default AnalyticsPage
