// ─── LeadOfferSection (step117a) ──────────────────────────────────────────────
// "Offer and proposal" on the lead page (design-reference/lead-offer.html, left): the current offer, then every version with its
// prices next to the others. Old versions are read-only. "Revise offer" opens the dialog that creates the next version.
// A lead whose offer is still only in its own columns shows them as v1 (read from the lead; stored on the first revision).
import React, { useState } from 'react'
import { useLeadOffers } from '../../hooks/useLeadOffers.js'
import { ReviseOfferDialog } from './ReviseOfferDialog.jsx'
import { formatShortDate } from '../../lib/leadActivity.js'
import {
  versionsForLead, offerRows, proposalChips, changeText, changeTone, taka, isYearly, versionName,
} from '../../lib/leadOffer.js'

const CHIP = { teal: 'bg-[#E3F3F0] text-[#0B6556]', green: 'bg-[#E6F4EA] text-[#1B6E3C]' }
const COLS = 'grid-cols-[1fr_1fr_1.2fr_1.3fr_1.6fr]'
const TONE = { up: 'text-[#8A5300]', down: 'text-[#1B6E3C]', same: 'text-gray-500' }

export function LeadOfferSection({ lead, canEdit }) {
  const { data, isError, error, refetch } = useLeadOffers(lead.id)
  const [open, setOpen] = useState(false)
  const versions = versionsForLead(data, lead)
  const current = versions[0] ?? null
  const rows = offerRows(current)
  const chips = proposalChips(current, formatShortDate)
  const anyYearly = versions.some(isYearly)

  return (
    <div className="bg-white border border-gray-200 rounded-3xl p-[22px] flex flex-col gap-3.5 w-full max-w-[700px]" data-testid="offer-section">
      <div className="flex justify-between items-center gap-3">
        <div>
          <div className="text-ds-12.5 text-gray-500 font-semibold uppercase">Lead: {lead.company || lead.name}</div>
          <div className="text-[18px] font-bold">Offer and proposal</div>
        </div>
        {canEdit && (
          <button type="button" className="btn-primary px-[18px] whitespace-nowrap" onClick={() => setOpen(true)}>
            {current ? 'Revise offer' : 'Record offer'}
          </button>
        )}
      </div>

      {isError && (
        <p role="alert" className="text-ds-13 text-chip-red">
          Could not load the earlier versions: {error?.message ?? 'unknown error'}{' '}
          <button type="button" className="underline font-semibold" onClick={() => refetch()}>Retry</button>
        </p>
      )}

      {!current && <p className="text-ds-13.5 text-gray-500" data-testid="offer-empty">No offer recorded yet.</p>}

      {chips.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {chips.map((c) => <span key={c.key} className={`px-2.5 py-[3px] rounded-full text-[12px] font-semibold whitespace-nowrap ${CHIP[c.tone]}`}>{c.text}</span>)}
        </div>
      )}

      {rows.length > 0 && (
        <div>
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5 border-t border-gray-200 text-[14px]">
              <span className="text-gray-500">{k}</span><span className="font-semibold text-right">{v}</span>
            </div>
          ))}
        </div>
      )}

      {versions.length > 0 && (
        <>
          <div className="font-bold mt-1.5">{versions.length > 1 ? 'Earlier versions' : 'Versions'}</div>
          <div className="border border-gray-200 rounded-[10px] overflow-hidden" role="table" aria-label="Offer versions">
            <div role="row" className={`grid ${COLS} px-5 py-3 bg-gray-50 text-ds-12.5 font-semibold text-gray-500`}>
              <div role="columnheader">Version</div><div role="columnheader">Sent</div><div role="columnheader">One-time</div>
              <div role="columnheader">{anyYearly ? 'Recurring' : 'Monthly'}</div><div role="columnheader">Change</div>
            </div>
            {versions.map((v, i) => (
              <div key={v.version} role="row" data-testid={`ver-${v.version}`} className={`grid ${COLS} items-center px-5 py-3 border-t border-gray-200 text-[14px]`}>
                <div role="cell"><b>{versionName(v)}</b>{i === 0 && <> <span className={`px-2.5 py-[3px] rounded-full text-[12px] font-semibold ${CHIP.teal}`}>Current</span></>}</div>
                <div role="cell">{formatShortDate(v.sentDate) || '—'}</div>
                <div role="cell">{v.oneTime > 0 ? taka(v.oneTime) : '—'}</div>
                <div role="cell">{v.recurringAmount > 0 ? `${taka(v.recurringAmount)}${isYearly(v) ? ' per year' : ''}` : '—'}</div>
                <div role="cell"><span className={TONE[changeTone(v, versions[i + 1])]}>{changeText(v, versions[i + 1])}</span></div>
              </div>
            ))}
          </div>
        </>
      )}
      {current && <div className="text-ds-12.5 text-gray-500">
        An offer belongs to one proposal. Each revision adds a new version and keeps the old prices next to it, so you can see how the price moved.
      </div>}

      {open && <ReviseOfferDialog open lead={lead} versions={data} onClose={() => setOpen(false)} />}
    </div>
  )
}

export default LeadOfferSection
