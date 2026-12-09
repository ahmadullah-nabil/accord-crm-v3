// ─── AttendeePicker ───────────────────────────────────────────────────────────
//
// step115b (Batch 4): the "Attendees" box of design-reference/meeting-form.html — chips on top, one input below:
// "Pick a CRM user, or paste an email and press Enter".
//
// STORAGE IS UNCHANGED (this is presentation only):
//   - a CRM user you pick is saved in `participants` (their name), exactly as before;
//   - a pasted email (or a CRM contact, while the Contacts module is on) is saved in `attendees`
//     as { email, name, source: 'external' | 'contact' }, with the same checks as before
//     (a valid address, no duplicates, lower-cased).
// Nothing is sent from here (invitation sending is Step 116).

import React, { useMemo, useState } from 'react'
import { useContacts } from '../../hooks/useContacts.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { isModuleEnabled } from '../../config/modules.js'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

const CHIP = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-semibold text-[13px]'

// Defined OUTSIDE the picker: a component created inside a render is a new type every render, which replaced the
// button between mousedown and mouseup (the field's blur re-renders it) and swallowed the click.
const Row = ({ children, onClick }) => (
  <button type="button" className="w-full px-3 py-2 text-left hover:bg-gray-50 text-ds-13.5" onClick={onClick}>{children}</button>
)

/**
 * @param {Array}    attendees            [{email,name,source}]
 * @param {Function} onChange             next attendees array
 * @param {Array}    participants         CRM users by name
 * @param {Function} onParticipantsChange next participants array
 */
export function AttendeePicker({ attendees = [], onChange, participants = [], onParticipantsChange, disabled = false }) {
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')

  const { names: allNames } = useAssignableMembers()
  const memberNames = useMemo(() => [...new Set(allNames)], [allNames])
  // step109: contact suggestions only while the Contacts module is on; typed emails still work.
  const { data: contactRows = [] } = useContacts()
  const contacts = isModuleEnabled('contacts') ? contactRows : []

  const taken = useMemo(() => new Set(attendees.map((a) => a.email.toLowerCase())), [attendees])

  const q = query.trim().toLowerCase()
  const userMatches = useMemo(() => {
    if (!q) return []
    return memberNames.filter((n) => !participants.includes(n) && n.toLowerCase().includes(q)).slice(0, 6)
  }, [memberNames, participants, q])

  // Only contacts that have an address can be invited.
  const contactMatches = useMemo(() => {
    if (!q) return []
    return contacts
      .filter((c) => c.email && !taken.has(c.email.toLowerCase()))
      .filter((c) => `${c.name ?? ''} ${c.email} ${c.company ?? ''}`.toLowerCase().includes(q))
      .slice(0, 6)
  }, [contacts, q, taken])

  const typedIsEmail = useMemo(() => EMAIL_RE.test(q) && !taken.has(q), [q, taken])

  const addAttendee = (attendee) => {
    const email = attendee.email.trim().toLowerCase()
    if (!EMAIL_RE.test(email)) { setError('That does not look like an email address.'); return }
    if (taken.has(email)) { setError('That address is already added.'); return }
    onChange([...attendees, { ...attendee, email }])
    setError('')
    setQuery('')
  }
  const addUser = (name) => {
    if (!name || participants.includes(name)) return
    onParticipantsChange?.([...participants, name])
    setError('')
    setQuery('')
  }
  const removeAttendee = (email) => onChange(attendees.filter((a) => a.email.toLowerCase() !== email.toLowerCase()))
  const removeUser = (name) => onParticipantsChange?.(participants.filter((p) => p !== name))

  const matchCount = userMatches.length + contactMatches.length
  const hasMenu = matchCount > 0 || typedIsEmail

  const onKeyDown = (e) => {
    if (e.key !== 'Enter') return
    // Inside the meeting form an unhandled Enter would save the meeting instead of adding the person.
    e.preventDefault()
    if (typedIsEmail) addAttendee({ email: query, name: '', source: 'external' })
    else if (userMatches.length === 1 && contactMatches.length === 0) addUser(userMatches[0])
    else if (contactMatches.length === 1 && userMatches.length === 0) {
      const c = contactMatches[0]
      addAttendee({ email: c.email, name: c.name || '', source: 'contact' })
    } else if (q) setError('Pick a CRM user from the list, or paste a full email address.')
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative border border-gray-300 rounded-xl p-2.5 flex flex-col gap-2.5 focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/20">
        {(participants.length > 0 || attendees.length > 0) && (
          <div className="flex gap-2 flex-wrap">
            {participants.map((name) => (
              <span key={`u-${name}`} className={`${CHIP} bg-teal-50 text-teal-800`}>
                {name} (CRM user)
                <button type="button" disabled={disabled} onClick={() => removeUser(name)} aria-label={`Remove ${name}`} className="leading-none text-teal-800">&times;</button>
              </span>
            ))}
            {attendees.map((a) => (
              <span key={a.email} className={`${CHIP} bg-chip-grey-bg text-chip-grey`}>
                {a.name ? `${a.name} (${a.email})` : a.email}
                <button type="button" disabled={disabled} onClick={() => removeAttendee(a.email)} aria-label={`Remove ${a.email}`} className="leading-none">&times;</button>
              </span>
            ))}
          </div>
        )}
        <input
          type="text"
          className="w-full bg-transparent outline-none text-sm text-gray-900 placeholder-gray-500"
          placeholder="Pick a CRM user, or paste an email and press Enter"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setError('') }}
          onKeyDown={onKeyDown}
          disabled={disabled}
          aria-label="Add an attendee"
        />
        {hasMenu && (
          <ul className="absolute z-20 left-0 right-0 top-full mt-1 rounded-xl border border-gray-200 bg-white shadow-card-lg max-h-56 overflow-auto py-1">
            {userMatches.map((n) => (
              <li key={`u-${n}`}><Row onClick={() => addUser(n)}>{n} <span className="text-gray-500">· CRM user</span></Row></li>
            ))}
            {contactMatches.map((c) => (
              <li key={c.id}><Row onClick={() => addAttendee({ email: c.email, name: c.name || '', source: 'contact' })}>
                {c.name || c.email} <span className="text-gray-500">· {c.email}</span></Row></li>
            ))}
            {typedIsEmail && (
              <li><Row onClick={() => addAttendee({ email: query, name: '', source: 'external' })}>
                <span className="text-teal-700">Add {q}</span></Row></li>
            )}
          </ul>
        )}
      </div>
      {error && <p className="text-ds-12.5 text-chip-red">{error}</p>}
    </div>
  )
}

export default AttendeePicker
