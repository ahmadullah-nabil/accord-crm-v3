// step115: Upcoming / Past / Cancelled tabs (design-reference/meetings-list.html), counts from real data.
import React from 'react'
import { useMeetingsStore } from '../../stores/meetingsStore.js'
import { FacetChips } from '../ui/FacetChips.jsx'
import { meetingTabCounts, nextSevenDays } from '../../lib/meetingGroups.js'
import { localISODate, daysBetween } from '../../lib/calendarView.js'

export function MeetingsSummaryBar({ meetings = [] }) {
  const tab = useMeetingsStore((s) => s.tab)
  const setTab = useMeetingsStore((s) => s.setTab)
  const today = localISODate(new Date())
  const c = meetingTabCounts(meetings, today)
  const soon = nextSevenDays(meetings, today, daysBetween)
  return (
    <div className="flex items-center gap-4 flex-wrap">
      <FacetChips exclusive label="Meeting view" value={tab} onChange={setTab} items={[
        { key: 'upcoming', label: 'Upcoming', count: c.upcoming },
        { key: 'past', label: 'Past', count: c.past },
        { key: 'cancelled', label: 'Cancelled', count: c.cancelled },
      ]} />
      <span className="text-sm text-gray-500"><span className="tnum">{soon}</span> in the next 7 days</span>
    </div>
  )
}

export default MeetingsSummaryBar
