// ─── ProspectDetails ──────────────────────────────────────────────────────────
// step115b (Batch 3): the "About" card drawn in design-reference/prospect-detail.html:
// title, Phone and Headcount side by side, then Edit at the bottom right.
//   - Website and Email: no columns exist. They are shown ONLY when the About text carries them labelled
//     ("Website: x · Email: y"), split out for display by lib/prospectAbout.js; the stored text is unchanged.
//   - Kept from before, shown ONLY when filled (not drawn): Contact, Designation and the prospect's own
//     note ("About"), clamped with "Show more".
//   - Delete (Admin only, as before) sits next to Edit; it is not drawn.
import React, { useState } from 'react'
import { LinkedText } from '../ui/LinkedText.jsx'
import { CopyText } from '../ui/CopyText.jsx'
import { hasValue } from '../../lib/hasValue.js'
import { splitAbout, websiteHref } from '../../lib/prospectAbout.js'

function Field({ label, children }) {
  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <span className="text-[13px] font-semibold text-gray-900">{label}</span>
      <div className="font-medium">{children}</div>
    </div>
  )
}

const Dash = () => <span className="text-faint">—</span>

function NoteField({ text }) {
  const [open, setOpen] = useState(false)
  const long = text.length > 200 || text.split('\n').length > 3
  return (
    <Field label="About">
      <p className={`font-normal whitespace-pre-wrap break-words ${open ? '' : 'line-clamp-3'}`}><LinkedText text={text} /></p>
      {long && (
        <button type="button" onClick={() => setOpen((o) => !o)} className="text-[13px] text-teal-600 hover:text-teal-700 hover:underline">
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </Field>
  )
}

export function ProspectDetails({ prospect, onEdit, onDelete }) {
  if (!prospect) return null
  const { website, email, rest: note } = splitAbout(hasValue(prospect.comment) ? prospect.comment.trim() : '')
  const hasHead = prospect.headcount !== null && prospect.headcount !== undefined
  return (
    <div className="bg-white border border-gray-200 rounded-3xl p-[22px] flex flex-col gap-4">
      <div className="text-base font-bold">About</div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Phone">
          {hasValue(prospect.contactPhone) ? <CopyText text={prospect.contactPhone} /> : <Dash />}
        </Field>
        <Field label="Headcount">
          {hasHead ? <span className="tnum">{Number(prospect.headcount).toLocaleString('en-US')}</span> : <Dash />}
        </Field>
      </div>
      {website && <Field label="Website"><a href={websiteHref(website)} target="_blank" rel="noopener noreferrer" className="font-normal text-teal-700 underline break-all">{website}</a></Field>}
      {email && <Field label="Email"><a href={`mailto:${email}`} className="font-normal text-teal-700 underline break-all">{email}</a></Field>}
      {hasValue(prospect.contactName) && <Field label="Contact">{prospect.contactName}</Field>}
      {hasValue(prospect.designation) && <Field label="Designation">{prospect.designation}</Field>}
      {note && <NoteField text={note} />}
      <div className="flex justify-end gap-2.5">
        {onDelete && (
          <button type="button" onClick={onDelete}
                  className="inline-flex items-center justify-center px-4 min-h-11 rounded-xl text-sm font-semibold text-chip-red hover:bg-red-50">
            Delete
          </button>
        )}
        <button type="button" onClick={onEdit} className="btn-secondary">Edit</button>
      </div>
    </div>
  )
}

export default ProspectDetails
