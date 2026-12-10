// ─── MeetingOutcomeBanner (step116d / A5) ─────────────────────────────────────
// Shown on a meeting that has ended and has no outcome notes (never on a cancelled or completed one):
// "This meeting ended 2 hours ago. What happened?" + "Record what happened". "Not now" in the dialog hides it for this session.
import React, { useState } from 'react'
import { MeetingOutcomeDialog } from './MeetingOutcomeDialog.jsx'
import { needsOutcome, endedAgo, outcomeHidden, hideOutcomeBanner, outcomeTimeRange } from '../../lib/meetingOutcome.js'

export function MeetingOutcomeBanner({ meeting, canEdit }) {
  const [open, setOpen] = useState(false)
  const [, bump] = useState(0)
  if (!canEdit || !meeting || !needsOutcome(meeting) || outcomeHidden(meeting.id)) return null
  const close = () => { setOpen(false); hideOutcomeBanner(meeting.id); bump((n) => n + 1) }
  return (
    <>
      <div role="status" data-testid="outcome-banner"
           className="bg-[#FFF8E8] border border-[#F3E2BD] rounded-xl px-[18px] py-4 flex justify-between items-center gap-4 flex-wrap">
        <div className="min-w-0">
          <div className="font-bold text-[14.5px] text-[#8A5300] break-words">This meeting ended {endedAgo(meeting)}. What happened?</div>
          <div className="text-[13px] text-[#43505C] break-words">
            {[meeting.title, outcomeTimeRange(meeting)].filter(Boolean).join(' · ')}. Your note goes straight to the {meeting.relatedType === 'Lead' ? 'lead ' : ''}History.
          </div>
        </div>
        <button type="button" className="btn-primary px-[18px] whitespace-nowrap" onClick={() => setOpen(true)}>Record what happened</button>
      </div>
      {open && <MeetingOutcomeDialog meeting={meeting} onClose={close} onSaved={() => bump((n) => n + 1)} />}
    </>
  )
}

export default MeetingOutcomeBanner
