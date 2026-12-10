// ─── MeetingsTable ────────────────────────────────────────────────────────────
// step115: the Meetings list as the design draws it: grouped by day, one row per
// meeting (time + length, title, related record + where). No invitation
// answers are shown: there is no data behind them yet (Step 116). A row opens the
// FULL PAGE (/meetings/:id); edit and delete live on that page.
import React from 'react'
import { useNavigate } from 'react-router-dom'
import { groupMeetingsByDay } from '../../lib/meetingGroups.js'
import { Skeleton } from '../ui/Skeleton.jsx'
import { ListEmpty } from '../ui/ListEmpty.jsx'
import { useMeetingColumnsStore } from '../../stores/listColumnsStore.js'
import { MEETING_COLUMNS } from '../../lib/listColumns.js'
import { visibleColumns } from '../../lib/tableColumns.js'
import { rowPad } from '../../lib/display.js'

export function MeetingsTable({ meetings, isLoading, tab = 'upcoming' }) {
  const navigate = useNavigate()
  const choice = useMeetingColumnsStore((s) => s.columns)
  const has = (k) => visibleColumns(choice, MEETING_COLUMNS).some((c) => c.key === k)   // step117c

  if (isLoading) {
    return (
      <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden" role="status" aria-label="Loading meetings">
        {[0, 1, 2, 3].map((r) => (
          <div key={r} className="flex items-center gap-6 px-6 py-5 border-b border-gray-100">
            <Skeleton className="h-4 w-16" /><Skeleton className="h-4 w-64" /><Skeleton className="h-5 w-20 ml-auto rounded-full" />
          </div>
        ))}
      </div>
    )
  }
  if (meetings.length === 0) {
    return <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden"><ListEmpty module="meetings" /></div>
  }

  const groups = groupMeetingsByDay(meetings, tab)
  return (
    <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden">
      <div className="overflow-x-auto">
        <div className="min-w-[48rem]">
          {groups.map((g) => (
            <section key={g.date || 'none'} aria-label={g.label}>
              <h3 className="px-4 py-3 bg-gray-50 border-t border-gray-200 first:border-t-0 text-ds-13.5 font-bold text-gray-900 m-0">
                {g.label} <span className="font-medium text-gray-500">{g.meetings.length} meeting{g.meetings.length === 1 ? '' : 's'}</span>
              </h3>
              {g.meetings.map((m) => {
                const cancelled = m.status === 'Cancelled'
                const rel = m.relatedType && m.relatedType !== 'None' && m.relatedLabel
                return (
                  <div
                    key={m.id} role="row" tabIndex={0}
                    onClick={() => navigate(`/meetings/${m.id}`)}
                    onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); navigate(`/meetings/${m.id}`) } }}
                    style={{ paddingTop: rowPad(16), paddingBottom: rowPad(16) }}
                    className="flex items-center gap-6 px-4 border-t border-gray-200 cursor-pointer hover:bg-gray-50"
                  >
                    {has('when') && <div className="w-16 flex-shrink-0">
                      <p className="text-base font-bold text-gray-900 tnum">{(m.scheduledTime || '').slice(0, 5) || '--:--'}</p>
                      <p className="text-xs text-gray-500">{m.durationMins ? `${m.durationMins} min` : ''}</p>
                    </div>}
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-semibold truncate ${cancelled ? 'line-through text-gray-500' : 'text-gray-900'}`}>{m.title}</p>
                      {(has('related') || has('location')) && <p className="text-[13px] text-gray-700 truncate">
                        {has('related') && rel && <><span className="font-semibold text-teal-600">{m.relatedType}</span> {m.relatedLabel}</>}
                        {has('related') && rel && has('location') && m.location ? ' \u00b7 ' : ''}{has('location') && m.location}
                      </p>}
                    </div>
                  </div>
                )
              })}
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}

export default MeetingsTable
