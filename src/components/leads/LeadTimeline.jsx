// ─── LeadTimeline ─────────────────────────────────────────────────────────────
// step115b Batch 3. The History list drawn in design-reference/lead-detail.html: a 10px dot (teal for things that
// happened, grey for notes and the "created / imported" line), a 600 title, an optional body, and a muted
// "date, person" line. The type of every row is in its words ("Note added", "Meeting scheduled: ..."), never only a colour.
import React, { useState } from 'react'
import { rowTitle, rowBody, rowSub, rowTone } from '../../lib/leadDetail.js'

function Body({ text }) {
  const [open, setOpen] = useState(false)
  const long = text.length > 220 || text.split('\n').length > 3
  return (
    <div className="text-ds-13.5">
      <p className={`whitespace-pre-wrap break-words ${open ? '' : 'line-clamp-3'}`}>{text}</p>
      {long && (
        <button type="button" onClick={() => setOpen((o) => !o)} className="text-ds-13 font-semibold text-teal-700 hover:underline">
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  )
}

export function LeadTimeline({ rows, highlightId }) {
  return (
    <div className="flex flex-col gap-[18px]">
      {rows.map((r) => {
        const body = rowBody(r)
        return (
          <div key={r.id} className={`flex gap-3 transition-colors duration-500 ${r.id === highlightId ? 'bg-teal-50 rounded-md' : ''}`}>
            <div className={`w-2.5 h-2.5 rounded-full mt-1.5 flex-none ${rowTone(r) === 'teal' ? 'bg-teal-600' : 'bg-gray-300'}`} aria-hidden="true" />
            <div className="min-w-0">
              <div className="font-semibold break-words">{rowTitle(r)}</div>
              {body && <Body text={body} />}
              <div className="text-ds-12.5 text-gray-500">{rowSub(r)}</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default LeadTimeline
