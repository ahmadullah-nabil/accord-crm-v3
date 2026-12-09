// ─── ActivityCalendar ─────────────────────────────────────────────────────────
//
// step115b. The Dashboard: the month calendar plus the Agenda, ported value-for-value from
// design-reference/dashboard.html. Nothing else lives on this page.
//
//   • Left: the Agenda (today row, then every day of the month that has items,
//     overdue days first in red). Clicking a day in the grid narrows it to that day.
//   • Right: the month grid. A task is blue, a meeting teal, an overdue item red;
//     a day shows two chips and "+N more".
//   • Clicking a task or a meeting opens its FULL PAGE (/tasks/:id, /meetings/:id).
//
// Data and behaviour are unchanged from step083: useCalendarActivities supplies
// the month, completed items stay visible (dimmed and struck through), nothing is
// invented (a task has no time, a meeting row carries no answer counts).
import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { useCalendarActivities } from '../../hooks/useCalendarActivities.js'
import { useMeetingsStore } from '../../stores/meetingsStore.js'
import { useTasksStore }    from '../../stores/tasksStore.js'
import { monthGrid, localISODate, daysBetween, itemKind, fmtDayHeading, fmtItemSubline } from '../../lib/calendarView.js'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

// kind → { chip (month cell), bar (agenda stripe), dot (legend) }. Tasks #E8F0FE/#1F4FB2, meetings #E3F3F0/#0B6556, overdue #FDECEA/#B42318.
const KIND = {
  task:    { chip: 'bg-chip-task-bg text-chip-task',  bar: 'bg-chip-task', dot: 'bg-chip-task' },
  meeting: { chip: 'bg-teal-50 text-teal-800',        bar: 'bg-teal-800',  dot: 'bg-teal-800' },
  overdue: { chip: 'bg-chip-red-bg text-chip-red',    bar: 'bg-chip-red',  dot: 'bg-chip-red' },
}
const isDone = (i) => i.status === 'completed' || i.status === 'cancelled'

const COUNT_CHIPS = [
  ['pending',   'Pending',   'bg-chip-amber-bg text-chip-amber'],
  ['completed', 'Completed', 'bg-chip-green-bg text-chip-green'],
  ['overdue',   'Overdue',   'bg-chip-red-bg text-chip-red'],
  ['cancelled', 'Cancelled', 'bg-chip-grey-bg text-chip-grey'],
]

const RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600'

function GridChip({ item, onOpen }) {
  const k = KIND[itemKind(item)]
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onOpen(item) }}
      title={`${item.type} · ${item.title}`}
      className={`block w-full text-left truncate rounded-[5px] px-1.5 py-0.5 text-xs font-semibold ${k.chip}
                  hover:brightness-95 ${RING} ${isDone(item) ? 'opacity-60 line-through' : ''}`}
    >
      {item.time && !item.allDay ? `${item.time.slice(0, 5)} ` : ''}{item.title}
    </button>
  )
}

function AgendaItem({ item, onOpen }) {
  const k = KIND[itemKind(item)]
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={`w-full flex items-stretch gap-2.5 py-1.5 text-left hover:bg-gray-50 ${RING}`}
    >
      <span aria-hidden="true" className={`w-1 min-h-[34px] rounded-sm flex-shrink-0 ${k.bar} ${isDone(item) ? 'opacity-40' : ''}`} />
      <span className="min-w-0">
        <span className={`block text-ds-13.5 font-semibold truncate ${isDone(item) ? 'line-through text-gray-500' : 'text-gray-900'}`}>
          {item.title}
        </span>
        <span className="block text-ds-12.5 text-gray-500 truncate">{fmtItemSubline(item)}</span>
      </span>
    </button>
  )
}

function AgendaRail({ dates, byDate, today, onOpen, selectedDate, onClearSelected, onCreateMeeting, onCreateTask, defaultDate }) {
  const shown = selectedDate ? [selectedDate] : dates
  const todayItems = byDate[today] ?? []
  return (
    <div className="w-full lg:w-[340px] lg:flex-shrink-0 relative">
    <section aria-label="Agenda" className="box-border rounded-3xl border border-gray-200 bg-white overflow-hidden flex flex-col lg:absolute lg:inset-0">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="px-4 py-3.5 flex items-center justify-between">
          <h2 className="text-ds-15 font-bold text-gray-900">Agenda</h2>
          {selectedDate ? (
            <button type="button" onClick={onClearSelected} className={`text-ds-12.5 font-semibold text-teal-600 hover:text-teal-700 ${RING}`}>Show month</button>
          ) : (
            <span className="text-ds-12.5 text-gray-500">{dates.length} day{dates.length === 1 ? '' : 's'} with items</span>
          )}
        </div>

        {!selectedDate && todayItems.length === 0 && (
          <p className="px-4 py-2.5 text-ds-13 border-t border-gray-200 bg-[#F7FBFA]">
            <b>{fmtDayHeading(today, today)}:</b> <span className="text-gray-500">nothing scheduled</span>
          </p>
        )}
        {shown.length === 0 && (
          <p className="px-4 py-8 text-sm text-gray-500 text-center border-t border-gray-200">
            {selectedDate ? 'Nothing scheduled this day.' : 'Nothing scheduled this month.'}
          </p>
        )}
        {shown.map((date) => {
          const items = byDate[date] ?? []
          if (!items.length && !selectedDate) return null
          const late = date < today && items.some((i) => i.status === 'overdue')
          return (
            <div key={date} className="px-4 py-3 border-t border-gray-200">
              <h3 className={`text-ds-13 font-bold mb-1 ${late ? 'text-chip-red' : 'text-gray-900'}`}>
                {fmtDayHeading(date, today)}{late ? `, overdue by ${daysBetween(date, today)} day${daysBetween(date, today) === 1 ? '' : 's'}` : ''}
              </h3>
              {items.length === 0 && <p className="text-ds-13 text-gray-500">Nothing scheduled.</p>}
              {items.map((item) => <AgendaItem key={item.id} item={item} onOpen={onOpen} />)}
            </div>
          )
        })}
      </div>

      <div className="px-4 py-3 flex gap-2.5 border-t border-gray-200 bg-white shrink-0">
        <button type="button" onClick={() => onCreateMeeting(defaultDate)} className="btn-secondary flex-1">+ Meeting</button>
        <button type="button" onClick={() => onCreateTask(defaultDate)} className="btn-secondary flex-1">+ Task</button>
      </div>
    </section>
    </div>
  )
}

export function ActivityCalendar() {
  const navigate = useNavigate()
  const newMeetingOn = useMeetingsStore((s) => s.openAddModalWithPrefill)
  const newTaskOn    = useTasksStore((s) => s.openAddModalWithPrefill)

  const today = localISODate(new Date())
  const [cursor, setCursor] = useState(() => { const n = new Date(); return { year: n.getFullYear(), month: n.getMonth() } })
  const [selectedDate, setSelectedDate] = useState(null)

  const { items, byDate: byDateRaw, counts, isLoading, isError } = useCalendarActivities(cursor.year, cursor.month)
  // Timed items (meetings) first, then all-day tasks: the order the design draws.
  const byDate = useMemo(() => {
    const out = {}
    for (const [d, list] of Object.entries(byDateRaw ?? {})) {
      out[d] = [...list].sort((a, b) => (a.allDay === b.allDay ? String(a.time ?? '').localeCompare(String(b.time ?? '')) : a.allDay ? 1 : -1))
    }
    return out
  }, [byDateRaw])
  const grid = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor])
  const agendaDates = useMemo(() => Object.keys(byDate).sort(), [byDate])

  const defaultCreateDate = useMemo(() => {
    const n = new Date()
    return n.getFullYear() === cursor.year && n.getMonth() === cursor.month ? today : localISODate(new Date(cursor.year, cursor.month, 1))
  }, [cursor, today])

  const step = (delta) => {
    setSelectedDate(null)
    setCursor(({ year, month }) => { const d = new Date(year, month + delta, 1); return { year: d.getFullYear(), month: d.getMonth() } })
  }
  const goToday = () => { const n = new Date(); setCursor({ year: n.getFullYear(), month: n.getMonth() }); setSelectedDate(today) }

  // A task or a meeting opens its full page; Back returns here (same month is not kept in the URL, by design).
  const openItem = (item) => {
    const rawId = item.id.split(':')[1]
    navigate(item.source === 'meeting' ? `/meetings/${rawId}` : `/tasks/${rawId}`)
  }

  const square = 'w-11 h-11 rounded-xl border border-gray-300 bg-white text-base text-gray-900 hover:bg-gray-100 ' + RING

  return (
    <div className="flex flex-col gap-4 max-w-[1600px]">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => step(-1)} className={square} aria-label="Previous month">‹</button>
          <h2 className="m-0 text-[22px] font-bold text-gray-900 w-[190px] text-center select-none">
            {MONTH_NAMES[cursor.month]} {cursor.year}
          </h2>
          <button type="button" onClick={() => step(1)} className={square} aria-label="Next month">›</button>
          <button type="button" onClick={goToday} className="btn-secondary">Today</button>
        </div>

        <div className="flex items-center gap-[18px] flex-wrap">
          <ul className="flex items-center gap-3.5 text-ds-13 text-gray-600" aria-label="Colour key">
            {[['Tasks', 'task'], ['Meetings', 'meeting'], ['Overdue', 'overdue']].map(([label, k]) => (
              <li key={k} className="inline-flex items-center">
                <span aria-hidden="true" className={`inline-block w-2.5 h-2.5 rounded-[3px] mr-1.5 ${KIND[k].dot}`} />{label}
              </li>
            ))}
          </ul>
          <ul className="flex items-center gap-2 flex-wrap" aria-label="Counts for the month">
            {COUNT_CHIPS.map(([key, label, cls]) => (
              <li key={key} className={`badge ${cls}`}>
                {label} <span className="tabular-nums">{counts[key] ?? 0}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {isError && (
        <div role="alert" className="rounded-xl bg-chip-red-bg border border-[#F4C7C3] px-4 py-3 text-sm text-chip-red">
          The calendar could not be loaded. Check your connection and try again.
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-4 items-stretch">
        <AgendaRail
          dates={agendaDates} byDate={byDate} today={today} onOpen={openItem}
          selectedDate={selectedDate} onClearSelected={() => setSelectedDate(null)}
          onCreateMeeting={(d) => newMeetingOn({ scheduledDate: d })} onCreateTask={(d) => newTaskOn({ dueDate: d })}
          defaultDate={defaultCreateDate}
        />

        <div className="hidden lg:block flex-1 min-w-0 rounded-3xl border border-gray-200 overflow-hidden bg-white">
          <div className="grid grid-cols-7" role="row">
            {WEEKDAYS.map((d) => (
              <div key={d} role="columnheader" className="py-2.5 text-xs font-semibold uppercase text-gray-500 text-center">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {grid.map((cell) => {
              const dayItems = byDate[cell.date] ?? []
              const isToday = cell.date === today
              const picked = cell.date === selectedDate
              return (
                <div
                  key={cell.date}
                  role="button" tabIndex={0}
                  onClick={() => setSelectedDate(picked ? null : cell.date)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedDate(picked ? null : cell.date) } }}
                  aria-label={`${cell.date}, ${dayItems.length} item${dayItems.length === 1 ? '' : 's'}`}
                  className={`box-border min-w-0 h-[116px] p-1.5 overflow-hidden border-t border-l border-gray-200 cursor-pointer ${RING}
                              ${cell.inMonth ? 'bg-white' : 'bg-[#F7F8FA]'} ${picked ? 'ring-2 ring-inset ring-teal-600' : ''}`}
                >
                  <div className="h-[26px] flex items-center text-ds-13">
                    {isToday
                      ? <span className="w-[26px] h-[26px] rounded-full bg-teal-600 text-onfill font-bold inline-flex items-center justify-center">{cell.dayNumber}</span>
                      : <span className={cell.inMonth ? 'font-semibold text-gray-900' : 'text-faint'}>{cell.dayNumber}</span>}
                  </div>
                  {cell.inMonth && (
                    <div className="flex flex-col gap-[3px] mt-1">
                      {/* Up to three chips fit a cell; with more, two chips and a count (as drawn). */}
                      {(dayItems.length <= 3 ? dayItems : dayItems.slice(0, 2)).map((item) => <GridChip key={item.id} item={item} onOpen={openItem} />)}
                      {dayItems.length > 3 && <div className="text-xs font-semibold text-gray-600">+{dayItems.length - 2} more</div>}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {isLoading && <p className="text-sm text-gray-500" role="status">Loading the calendar…</p>}
    </div>
  )
}

export default ActivityCalendar
