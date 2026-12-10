// ─── LeadOfferSection (step117a, reshaped in step117a2) ───────────────────────
// "Offer and proposal" card in the right column of the lead page (above the Status card). Chips, the current offer as label/value
// rows, then every version (the latest has the Current badge and appears ONLY in this list) with its change text, then the
// Revise offer button. The Revise / Record offer dialog is the only way to change an offer from this page.
// A lead whose offer is still only in its own columns shows them as v1 (read from the lead; stored on the first revision).
// No version at all: only "No offer recorded yet." and the Record offer button.
import React, { useState } from 'react'
import { useLeadOffers } from '../../hooks/useLeadOffers.js'
import { ReviseOfferDialog } from './ReviseOfferDialog.jsx'
import { formatShortDate } from '../../lib/leadActivity.js'
import { formatDayMonth } from '../../lib/leadOffer.js'
import { versionsForLead, offerRows, proposalChips, changeText, changeTone, versionName, versionPriceText } from '../../lib/leadOffer.js'

const CHIP = { teal: 'bg-[#E3F3F0] text-[#0B6556]', green: 'bg-[#E6F4EA] text-[#1B6E3C]' }

/** The date a version row shows: the day it was sent, else the day it was made. */
export const versionDate = (v) => formatDayMonth(v.sentDate || String(v.createdAt ?? '').slice(0, 10)) || ''

export function LeadOfferSection({ lead, canEdit }) {
  const { data, isError, error, refetch } = useLeadOffers(lead.id)
  const [open, setOpen] = useState(false)
  const versions = versionsForLead(data, lead)
  const current = versions[0] ?? null
  const rows = offerRows(current, lead.headcount)
  const chips = proposalChips(current, formatShortDate)

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col gap-3 w-full min-w-0" data-testid="offer-section">
      <div className="text-[15px] font-bold">Offer and proposal</div>

      {isError && (
        <p role="alert" className="text-ds-13 text-chip-red">
          Could not load the earlier versions: {error?.message ?? 'unknown error'}{' '}
          <button type="button" className="underline font-semibold" onClick={() => refetch()}>Retry</button>
        </p>
      )}

      {!current && <p className="text-[14px] text-gray-500 m-0 pt-[18px] pb-1.5" data-testid="offer-empty">No offer recorded yet.</p>}

      {chips.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {chips.map((c) => <span key={c.key} className={`px-2.5 py-[3px] rounded-full text-[12px] font-semibold ${CHIP[c.tone]}`}>{c.text}</span>)}
        </div>
      )}

      {rows.length > 0 && (
        <div data-testid="offer-rows">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2.5 border-t border-[#EEF1F4] text-[14px]">
              <span className="text-gray-500 min-w-0 break-words">{k}</span><span className={`${k === 'Total value, derived' ? 'font-bold' : 'font-semibold'} text-right min-w-0 break-words`}>{v}</span>
            </div>
          ))}
        </div>
      )}

      {versions.length > 0 && (
        <div data-testid="offer-versions">
          <div className="font-bold text-[12.5px] uppercase tracking-wide text-gray-500 mt-1.5 mb-1">Versions</div>
          {versions.map((v, i) => {
            const prev = versions[i + 1]
            const tone = prev && changeTone(v, prev) !== 'same' ? 'text-[#8A5300]' : 'text-gray-500'
            return (
              <div key={v.version} data-testid={`ver-${v.version}`} className="py-[11px] border-t border-[#EEF1F4] text-[14px]">
                <div className="flex justify-between gap-x-2 gap-y-0.5 flex-wrap items-center">
                  <div className="flex gap-2 items-center flex-wrap min-w-0">
                    <b>{versionName(v)}</b>
                    {i === 0 && <span className={`px-2.5 py-[3px] rounded-full text-[12px] font-semibold whitespace-nowrap ${CHIP.teal}`}>Current</span>}
                    <span className="text-gray-500 text-[12.5px]">{versionDate(v)}</span>
                  </div>
                  <div className="font-semibold text-[13px] text-right min-w-0 break-words">{versionPriceText(v) || '—'}</div>
                </div>
                <div className={`text-[12.5px] mt-[3px] break-words ${tone}`}>{changeText(v, prev)}</div>
              </div>
            )
          })}
        </div>
      )}

      {canEdit && (
        <button type="button" className="btn-primary self-start mt-1 whitespace-normal" onClick={() => setOpen(true)}>
          {current ? 'Revise offer' : 'Record offer'}
        </button>
      )}

      {open && <ReviseOfferDialog open lead={lead} versions={data} onClose={() => setOpen(false)} />}
    </div>
  )
}

export default LeadOfferSection
