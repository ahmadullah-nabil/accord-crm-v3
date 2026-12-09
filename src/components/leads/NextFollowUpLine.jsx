// ─── NextFollowUpLine ─────────────────────────────────────────────────────────
//
// step079. One line under the header, only when the lead has an open follow-up
// task: "Next follow-up: 16 Dec 2026 · Call" with Done and Reschedule. Overdue
// is shown in the danger colour AND with the word "Overdue", so it does not
// depend on colour alone. Reschedule opens a small inline date row (with the
// same quick-date chips as the dialog).

import React, { useState } from 'react'
import { Check, CalendarClock } from 'lucide-react'
import { formatShortDate, quickDate, QUICK_DATES } from '../../lib/leadActivity.js'
import { todayDhaka } from '../../lib/datePick.js'
import { DateField } from '../ui/DateField.jsx'

export function NextFollowUpLine({ next, canEdit, onDone, onReschedule }) {
  const [editing, setEditing] = useState(false)
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!next) return null

  const run = async (fn) => {
    setBusy(true); setError('')
    try { await fn(); setEditing(false); setDate('') }
    catch (e) { setError(e?.message || 'Could not update the follow-up.') }
    finally { setBusy(false) }
  }

  return (
    <div className={`px-4 py-2 border-b border-gray-100 flex flex-wrap items-center gap-x-3 gap-y-1.5
                     ${next.overdue ? 'bg-red-50' : 'bg-gray-50'}`}>
      <p className={`text-sm ${next.overdue ? 'text-red-600 font-medium' : 'text-gray-700'}`}>
        {next.overdue && <span className="font-semibold">Overdue · </span>}
        Next follow-up: <span className="font-medium tnum">{formatShortDate(next.due)}</span> · {next.kind}
      </p>

      {canEdit && !editing && (
        <div className="flex items-center gap-1.5">
          <button type="button" disabled={busy} onClick={() => run(onDone)}
                  className="btn-secondary min-h-9 px-2.5 text-sm">
            <Check size={14} /> Done
          </button>
          <button type="button" disabled={busy} onClick={() => setEditing(true)}
                  className="btn-secondary min-h-9 px-2.5 text-sm">
            <CalendarClock size={14} /> Reschedule
          </button>
        </div>
      )}

      {editing && (
        <div className="flex flex-wrap items-center gap-1.5">
          <DateField aria-label="New follow-up date" quick value={date} min={todayDhaka()}
                 onChange={(e) => setDate(e.target.value)} className="input-base min-h-9 w-auto" autoFocus />
          {QUICK_DATES.filter((q) => q.days !== null).map((q) => (
            <button key={q.key} type="button" onClick={() => setDate(quickDate(q.key, todayDhaka()))}
                    className="btn-ghost min-h-9 px-2 text-sm">{q.label}</button>
          ))}
          <button type="button" disabled={!date || busy} onClick={() => run(() => onReschedule(date))}
                  className="btn-primary min-h-9 px-3 text-sm">Save</button>
          <button type="button" disabled={busy} onClick={() => { setEditing(false); setDate('') }}
                  className="btn-ghost min-h-9 px-2 text-sm">Cancel</button>
        </div>
      )}
      {error && <p className="text-sm text-red-600 w-full">{error}</p>}
    </div>
  )
}

export default NextFollowUpLine
