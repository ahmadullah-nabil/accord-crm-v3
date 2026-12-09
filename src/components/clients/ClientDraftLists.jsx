// ─── ClientDraftLists (step114) ──────────────────────────────────────────────
// Optional contacts and commitments entered while creating a client (manual Add client
// and the convert dialog). They are saved in the same transaction as the client. After
// creation the client page edits them directly.
import React from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { FormSection } from '../ui/FormKit.jsx'
import { DateField } from '../ui/DateField.jsx'
import { CONTACT_ROLES } from '../../services/clientChildrenService.js'

export const blankContact = () => ({ name: '', role: 'primary', designation: '', phone: '', email: '' })
export const blankCommitment = () => ({ text: '', due_date: '' })

export function ClientDraftLists({ contacts, setContacts, commitments, setCommitments }) {
  const upC = (i, k, v) => setContacts((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  const upM = (i, k, v) => setCommitments((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  return (
    <>
      <FormSection label="Contacts (optional)">
        {contacts.length === 0 && <p className="text-xs text-gray-500">No contacts yet. You can add them now or later on the client page.</p>}
        {contacts.map((c, i) => (
          <div key={i} className="grid grid-cols-[1.2fr_1fr_1fr_1fr_1.2fr_auto] gap-2 items-center">
            <input className="input-base" aria-label={`Contact ${i + 1} name`} placeholder="Name" value={c.name} onChange={(e) => upC(i, 'name', e.target.value)} />
            <select className="input-base" aria-label={`Contact ${i + 1} role`} value={c.role} onChange={(e) => upC(i, 'role', e.target.value)}>
              {CONTACT_ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input className="input-base" aria-label={`Contact ${i + 1} designation`} placeholder="Designation" value={c.designation} onChange={(e) => upC(i, 'designation', e.target.value)} />
            <input className="input-base" aria-label={`Contact ${i + 1} phone`} placeholder="Phone" value={c.phone} onChange={(e) => upC(i, 'phone', e.target.value)} />
            <input className="input-base" aria-label={`Contact ${i + 1} email`} placeholder="Email" value={c.email} onChange={(e) => upC(i, 'email', e.target.value)} />
            <button type="button" className="min-h-9 px-2 text-gray-400 hover:text-red-600" aria-label={`Remove contact ${i + 1}`}
                    onClick={() => setContacts((l) => l.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
          </div>
        ))}
        <button type="button" className="text-xs text-teal-700 hover:underline inline-flex items-center gap-1" onClick={() => setContacts((l) => [...l, blankContact()])}>
          <Plus size={12} /> Add contact
        </button>
      </FormSection>

      <FormSection label="Commitments (optional)">
        {commitments.length === 0 && <p className="text-xs text-gray-500">No commitments yet. Each open one with a due date gets a reminder task.</p>}
        {commitments.map((c, i) => (
          <div key={i} className="grid grid-cols-[2fr_1fr_auto] gap-2 items-center">
            <input className="input-base" aria-label={`Commitment ${i + 1}`} placeholder="What was promised" value={c.text} onChange={(e) => upM(i, 'text', e.target.value)} />
            <DateField value={c.due_date} onChange={(e) => upM(i, 'due_date', e.target.value)} />
            <button type="button" className="min-h-9 px-2 text-gray-400 hover:text-red-600" aria-label={`Remove commitment ${i + 1}`}
                    onClick={() => setCommitments((l) => l.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
          </div>
        ))}
        <button type="button" className="text-xs text-teal-700 hover:underline inline-flex items-center gap-1" onClick={() => setCommitments((l) => [...l, blankCommitment()])}>
          <Plus size={12} /> Add commitment
        </button>
      </FormSection>
    </>
  )
}

export default ClientDraftLists
