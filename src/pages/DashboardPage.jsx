// ─── DashboardPage ────────────────────────────────────────────────────────────
//
// ┌─────────────────────────────────────────────────────────────────────────┐
// │ step053 — THE OVERVIEW TAB IS GONE. ONE SURFACE, NOT TWO.               │
// ├─────────────────────────────────────────────────────────────────────────┤
// │ The Dashboard was two dashboards behind a tab strip. The tab, the ?tab  │
// │ param and the six analytics queries went with it.                       │
// │                                                                          │
// │ NOTHING WAS DELETED FROM THE REPO. KpiCard, RevenueChart,               │
// │ PipelineFunnel, ActivityTimeline, TopPerformers, LeadsChart,            │
// │ MyWorkspace, QuickActions and LeadOverview all still exist, unimported. │
// │ Unmounting is reversible and deleting is not.                            │
// └─────────────────────────────────────────────────────────────────────────┘
//
// ┌─────────────────────────────────────────────────────────────────────────┐
// │ step054 — ONE PAGE, NO SCROLL. FOUR BANDS.                              │
// ├─────────────────────────────────────────────────────────────────────────┤
// │   figures  →  pipeline  →  month  →  recent deals                       │
// │                                                                          │
// │ The constraint is the design: everything has to land inside one 1080p   │
// │ viewport, roughly 830px of content. That is what decides every size      │
// │ here, and it is why NONE of the old Overview components came back.       │
// │ KpiCard is a 110px card with an icon tile; four of them plus the         │
// │ calendar and a table do not fit. The blocks below are written to the     │
// │ budget instead: 64px of figures, a 44px pipeline strip, the calendar,    │
// │ and five deal rows.                                                      │
// │                                                                          │
// │ THEY ARE LOCAL ON PURPOSE. Each is presentational, reads one query and   │
// │ has no state. Extract them when a second page wants one — not before;    │
// │ a shared component that exists for one caller is just a file boundary.   │
// │                                                                          │
// │ TWO QUERIES CAME BACK: useDashboardKpi and useDashboardPipeline. The     │
// │ other four (revenue, performers, activity, leads) did not, and the       │
// │ charts that consumed them stay unmounted. `enabled` gating is no longer  │
// │ needed on either — there is no tab left to hide behind, so they run on   │
// │ the only view there is.                                                  │
// │                                                                          │
// │ step055 — THE PAGE IS A FIXED-HEIGHT COLUMN, NOT A STACK.               │
// │ step054 sized the four bands so they would add up to less than a        │
// │ viewport. They did on my arithmetic and did not on the actual machine:  │
// │ a bookmarks bar and page zoom together cost more than every pixel the   │
// │ density passes saved, and no fixed set of heights survives both.        │
// │                                                                          │
// │ So nothing here is sized to fit any more. The page is `h-full flex      │
// │ flex-col`, the three chrome bands are `shrink-0`, and the CALENDAR is   │
// │ the one band that flexes — it absorbs whatever is left and scrolls      │
// │ inside itself. On a short window the month gets shorter; the window      │
// │ never scrolls. AppLayout passes the height down (step055 there too).     │
// │                                                                          │
// │ Recent deals is capped and scrolls its own rows for the same reason.     │
// │                                                                          │
// │ THE FIGURES ARE THE ONES THE SERVICE ACTUALLY RETURNS. getKpiSummary     │
// │ has no "open deals" and no "won this month" — it has pipelineValue,      │
// │ activeLeads, dealsWon and totalRevenue over a fixed 30-day range. Those  │
// │ are the four shown. Do not relabel one of them into a figure it is not.  │
// └─────────────────────────────────────────────────────────────────────────┘

// ┌─────────────────────────────────────────────────────────────────────────┐
// │ step082 — THE DASHBOARD IS THE CALENDAR AND NOTHING ELSE.               │
// ├─────────────────────────────────────────────────────────────────────────┤
// │ The greeting, the four figure tiles, the "Total leads" strip and the    │
// │ Recent deals table are gone, and so are the three fetches that only fed │
// │ them (useDashboardKpi, useDashboardPipeline, useOpportunities). The     │
// │ hooks and services still exist — Analytics / Opportunities / Leads use  │
// │ them. The page is a fixed-height column (step055): the calendar fills   │
// │ whatever is left under the top bar and scrolls inside itself.           │
// └─────────────────────────────────────────────────────────────────────────┘

import React, { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ActivityCalendar }  from '../components/dashboard/ActivityCalendar.jsx'
import { CALENDAR_FILTER_PARAMS } from '../hooks/useCalendarFilters.js'
// Mounted here so clicking a date can CREATE without navigating away — leaving
// the Dashboard to make a meeting would lose the month you were looking at.
import { MeetingFormModal } from '../components/meetings/MeetingFormModal.jsx'
import { TaskFormModal }    from '../components/tasks/TaskFormModal.jsx'

export function DashboardPage() {
  // step083: the calendar filter row is gone, but a bookmarked or shared link can
  // still carry ?type= / ?status= / ?owner= from before. Nothing reads them any
  // more, and they are removed from the URL so a stale value can never look like
  // a hidden filter. (They were only ever held in the URL — nothing else stored.)
  const [searchParams, setSearchParams] = useSearchParams()
  useEffect(() => {
    const keys = Object.values(CALENDAR_FILTER_PARAMS)
    if (!keys.some((k) => searchParams.has(k))) return
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      keys.forEach((k) => next.delete(k))
      return next
    }, { replace: true })
  }, [searchParams, setSearchParams])

  // Same container the Leads page uses (max width + the shared page padding from
  // AppLayout) so the toolbar starts at the same place under the top bar.
  return (
    <div className="flex flex-col min-h-0 h-full max-w-[1600px]">
      <div className="flex-1 min-h-0">
        <ActivityCalendar />
      </div>

      <MeetingFormModal />
      <TaskFormModal />
    </div>
  )
}

export default DashboardPage
