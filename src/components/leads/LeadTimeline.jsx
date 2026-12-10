// ─── LeadTimeline ─────────────────────────────────────────────────────────────
// step115b Batch 3. The History list drawn in design-reference/lead-detail.html: a 10px dot (teal for things that
// happened, grey for notes and the "created / imported" line), a 600 title, an optional body, and a muted
// "date, person" line. The type of every row is in its words ("Note added", "Meeting scheduled: ..."), never only a colour.
import React, { useState } from 'react'
import { rowTitle, rowBody, rowSub, rowTone } from '../../lib/leadDetail.js'
import { offerSummaryText, versionPriceText } from '../../lib/leadOffer.js'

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

/** "Offer v2 · ৳200,000 + ৳30,000 per month" for an email that carried an offer (the price is read from the stored version). */
export function offerChipText(row, offers) {
  if (!row.offerVersion) return ''
  const v = (offers ?? []).find((o) => o.version === row.offerVersion)
  const price = v ? versionPriceText(v) : ''
  return `Offer v${row.offerVersion}${price ? ` · ${price}` : ''}`
}

/** The grey text beside the chip, read from the stored version. */
export const offerSummary = (row, offers) => offerSummaryText((offers ?? []).find((o) => o.version === row.offerVersion))

export function LeadTimeline({ rows, highlightId, offers = [] }) {
  return (
    <div className="flex flex-col gap-[18px]">
      {rows.map((r) => {
        const body = rowBody(r)
        return (
          <div key={r.id} className={`flex gap-3 transition-colors duration-500 ${r.id === highlightId ? 'bg-teal-50 rounded-md' : ''}`}>
            <div className={`w-2.5 h-2.5 rounded-full mt-1.5 flex-none ${rowTone(r) === 'teal' ? 'bg-teal-600' : 'bg-gray-300'}`} aria-hidden="true" />
            <div className="min-w-0 flex flex-col items-start">
              <div className="font-semibold break-words">{rowTitle(r)}</div>
              {body && <Body text={body} />}
              {r.offerVersion > 0 && (
                <div className="mt-1.5 flex gap-2 items-center flex-wrap">
                  <span data-testid="offer-chip" className="px-2.5 py-[3px] rounded-full text-[12px] font-semibold bg-[#E3F3F0] text-[#0B6556] whitespace-nowrap">Offer v{r.offerVersion}</span>
                  {offerSummary(r, offers) && <span data-testid="offer-chip-text" className="text-ds-12.5 text-gray-500 break-words min-w-0">{offerSummary(r, offers)}</span>}
                </div>
              )}
              <div className="text-ds-12.5 text-gray-500">{rowSub(r)}</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default LeadTimeline
