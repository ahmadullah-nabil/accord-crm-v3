// ─── MeetingsTable ────────────────────────────────────────────────────────────
// step115: the Meetings list as the design draws it: grouped by day, one row per
// meeting (time + length, title, related record + where, type chip). No invitation
// answers are shown: there is no data behind them yet (Step 116). A row opens the
// FULL PAGE (/meetings/:id); edit and delete live on that page.
import React from 'react'
import { useNavigate } from 'react-router-dom'
import { TYPE_CONFIG } from '../../lib/meetingsData.js'
import { groupMeetingsByDay } from '../../lib/meetingGroups.js'
import { Skeleton } from '../ui/Skeleton.jsx'
import { ListEmpty } from '../ui/ListEmpty.jsx'

export function MeetingsTable({ meetings, isLoading, tab = 'upcoming' }) {
  const navigate = useNavigate()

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
                const tc = TYPE_CONFIG[m.type]?.color || 'bg-gray-100 text-gray-700'
                const rel = m.relatedType && m.relatedType !== 'None' && m.relatedLabel
                return (
                  <div
                    key={m.id} role="row" tabIndex={0}
                    onClick={() => navigate(`/meetings/${m.id}`)}
                    onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); navigate(`/meetings/${m.id}`) } }}
                    className="flex items-center gap-6 px-4 py-4 border-t border-gray-200 cursor-pointer hover:bg-gray-50"
                  >
                    <div className="w-16 flex-shrink-0">
                      <p className="text-base font-bold text-gray-900 tnum">{(m.scheduledTime || '').slice(0, 5) || '--:--'}</p>
                      <p className="text-xs text-gray-500">{m.durationMins ? `${m.durationMins} min` : ''}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-semibold truncate ${cancelled ? 'line-through text-gray-500' : 'text-gray-900'}`}>{m.title}</p>
                      <p className="text-[13px] text-gray-700 truncate">
                        {rel && <><span className="font-semibold text-teal-600">{m.relatedType}</span> {m.relatedLabel}</>}
                        {rel && m.location ? ' \u00b7 ' : ''}{m.location}
                      </p>
                    </div>
                    {m.type && <span className={`badge flex-shrink-0 ${tc}`}>{m.type}</span>}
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
