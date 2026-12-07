// ─── ProspectDetails ──────────────────────────────────────────────────────────
// step089. The Details card of the prospect page — the shared DetailsCard with the
// same "Label  Value" rows as the lead and client pages. ONLY filled fields are
// drawn: contact name, designation, phone, headcount, and the note ("About"), which
// is plain text with its links and emails clickable and is clamped to a few lines
// with "Show more" (imported notes can be long). Nothing filled → no card at all.
import React, { useState } from 'react'
import { DetailsCard } from '../records/DetailsCard.jsx'
import { Pair } from '../leads/LeadInfoBlock.jsx'
import { LinkedText } from '../ui/LinkedText.jsx'
import { hasValue } from '../../lib/hasValue.js'

function AboutRow({ text }) {
  const [open, setOpen] = useState(false)
  const long = text.length > 200 || text.split('\n').length > 3
  return (
    <div className="pt-1">
      <span className="text-sm text-gray-500">About</span>
      <p className={`text-sm text-gray-900 whitespace-pre-wrap break-words mt-0.5 ${open ? '' : 'line-clamp-3'}`}>
        <LinkedText text={text} />
      </p>
      {long && (
        <button type="button" onClick={() => setOpen((o) => !o)} className="text-sm text-teal-700 hover:underline">
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  )
}

export function ProspectDetails({ prospect }) {
  if (!prospect) return null
  const about = hasValue(prospect.comment) ? prospect.comment.trim() : ''
  const hasHead = prospect.headcount !== null && prospect.headcount !== undefined
  const pairs = [
    hasValue(prospect.contactName) && <Pair key="n" label="Contact">{prospect.contactName}</Pair>,
    hasValue(prospect.designation) && <Pair key="d" label="Designation">{prospect.designation}</Pair>,
    hasValue(prospect.contactPhone) && (
      <Pair key="p" label="Phone">
        <a href={`tel:${prospect.contactPhone.replace(/[^\d+]/g, '')}`} className="hover:text-teal-700 hover:underline">{prospect.contactPhone}</a>
      </Pair>
    ),
    hasHead && <Pair key="h" label="Headcount"><span className="tnum">{Number(prospect.headcount).toLocaleString('en-US')}</span></Pair>,
  ].filter(Boolean)
  if (pairs.length === 0 && !about) return null

  return (
    <DetailsCard storageKey="accord.prospectInfo.collapsed">
      {pairs}
      {about && <AboutRow text={about} />}
    </DetailsCard>
  )
}

export default ProspectDetails
