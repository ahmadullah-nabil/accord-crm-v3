// ─── AttendeePicker ───────────────────────────────────────────────────────────
//
// The "Attendees" box of design-reference/meeting-form.html: chips on top, one input below:
// "Pick a CRM user, or paste an email and press Enter".
//
// step116 (Batch 1): ONE list. `value` is an array of attendee items (see src/lib/meetingAttendees.js):
//   { kind: 'user', userId, email, name }   a CRM user; the email is the one on their profile
//   { kind: 'external', email, name }       a typed email, or a CRM contact (while the Contacts module is on)
//   { legacy: true, name }                  a name from an old meeting that could not be matched to one person.
//                                           Shown as "no email" and never mailed; it can be removed.
// A typed email is checked for format, lower-cased and de-duplicated (also against a CRM user with that address).
// The list is saved to meeting_attendees by the meeting hooks. Nothing is sent from here.

import React, { useMemo, useState } from 'react'
import { useContacts } from '../../hooks/useContacts.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { isModuleEnabled } from '../../config/modules.js'
import { checkNewEmail, dedupeAttendees, normalizeEmail, EMAIL_RE } from '../../lib/meetingAttendees.js'

const CHIP = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-semibold text-[13px]'

// Defined OUTSIDE the picker: a component created inside a render is a new type every render, which replaced the
// button between mousedown and mouseup (the field's blur re-renders it) and swallowed the click.
const Row = ({ children, onClick }) => (
  <button type="button" className="w-full px-3 py-2 text-left hover:bg-gray-50 text-ds-13.5" onClick={onClick}>{children}</button>
)

/**
 * @param {Array}    value     attendee items
 * @param {Function} onChange  next attendee items
 */
export function AttendeePicker({ value = [], onChange, disabled = false }) {
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')

  const { members } = useAssignableMembers()
  // step109: contact suggestions only while the Contacts module is on; typed emails still work.
  const { data: contactRows = [] } = useContacts()
  const contacts = isModuleEnabled('contacts') ? contactRows : []

  const takenEmails = useMemo(() => new Set(value.filter((a) => !a.legacy).map((a) => normalizeEmail(a.email))), [value])
  const takenUsers = useMemo(() => new Set(value.filter((a) => a.kind === 'user').map((a) => a.userId)), [value])

  const q = query.trim().toLowerCase()
  // CRM users by name or email. One with no email on their profile is listed but cannot be picked (it cannot be invited).
  const userMatches = useMemo(() => {
    if (!q) return []
    return members
      .filter((m) => m.id && m.name && !takenUsers.has(m.id) && !takenEmails.has(normalizeEmail(m.email)))
      .filter((m) => `${m.name} ${m.email ?? ''}`.toLowerCase().includes(q))
      .slice(0, 6)
  }, [members, takenUsers, takenEmails, q])

  // Only contacts that have an address can be invited.
  const contactMatches = useMemo(() => {
    if (!q) return []
    return contacts
      .filter((c) => c.email && !takenEmails.has(normalizeEmail(c.email)))
      .filter((c) => `${c.name ?? ''} ${c.email} ${c.company ?? ''}`.toLowerCase().includes(q))
      .slice(0, 6)
  }, [contacts, q, takenEmails])

  const typedIsEmail = useMemo(() => EMAIL_RE.test(q) && !takenEmails.has(q), [q, takenEmails])

  const finish = (next) => { onChange(dedupeAttendees(next)); setError(''); setQuery('') }
  const addExternal = (email, name, raw) => {
    const check = checkNewEmail(raw ?? email, value)
    if (!check.ok) { setError(check.error); return }
    finish([...value, { kind: 'external', email: check.email, name: name || '' }])
  }
  const addUser = (m) => {
    if (!m.email) { setError(`${m.name} has no email address on their profile, so they cannot be invited.`); return }
    finish([...value, { kind: 'user', userId: m.id, email: m.email, name: m.name }])
  }
  const remove = (a) => onChange(value.filter((x) => x !== a))

  const matchCount = userMatches.length + contactMatches.length
  const hasMenu = matchCount > 0 || typedIsEmail

  const onKeyDown = (e) => {
    if (e.key !== 'Enter') return
    // Inside the meeting form an unhandled Enter would save the meeting instead of adding the person.
    e.preventDefault()
    if (typedIsEmail) addExternal(query, '')
    else if (userMatches.length === 1 && contactMatches.length === 0) addUser(userMatches[0])
    else if (contactMatches.length === 1 && userMatches.length === 0) {
      const c = contactMatches[0]
      addExternal(c.email, c.name)
    } else if (q.includes('@')) addExternal(query, '')   // says exactly what is wrong: not an address, or already added
    else if (q) setError('Pick a CRM user from the list, or type a full email address.')
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative border border-gray-300 rounded-xl p-2.5 flex flex-col gap-2.5 focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/20">
        {value.length > 0 && (
          <div className="flex gap-2 flex-wrap">
            {value.map((a) => {
              const label = a.legacy ? `${a.name} (no email)` : a.kind === 'user' ? `${a.name || a.email} (CRM user)` : a.name ? `${a.name} (${a.email})` : a.email
              const tone = a.legacy ? 'bg-chip-grey-bg text-gray-500' : a.kind === 'user' ? 'bg-teal-50 text-teal-800' : 'bg-chip-grey-bg text-chip-grey'
              return (
                <span key={a.legacy ? `n-${a.name}` : a.kind === 'user' ? `u-${a.userId}` : `e-${a.email}`} className={`${CHIP} ${tone}`}>
                  {label}
                  <button type="button" disabled={disabled} onClick={() => remove(a)} aria-label={`Remove ${a.name || a.email}`} className="leading-none">&times;</button>
                </span>
              )
            })}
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
            {userMatches.map((m) => (
              <li key={`u-${m.id}`}><Row onClick={() => addUser(m)}>{m.name} <span className="text-gray-500">· CRM user{m.email ? '' : ' · no email on file'}</span></Row></li>
            ))}
            {contactMatches.map((c) => (
              <li key={c.id}><Row onClick={() => addExternal(c.email, c.name)}>
                {c.name || c.email} <span className="text-gray-500">· {c.email}</span></Row></li>
            ))}
            {typedIsEmail && (
              <li><Row onClick={() => addExternal(query, '')}>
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
