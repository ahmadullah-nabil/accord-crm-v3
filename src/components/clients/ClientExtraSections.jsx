// ─── ClientExtraSections (step114, redrawn in step115b Batch 3) ──────────────
// Contacts, Commitments, Documents, Extras and Notes of one client. The data, hooks and permissions are the
// Step 114 ones, untouched: add / edit / delete all work through the tables under RLS, and Documents use the
// existing private attachments bucket (PDF, Word and images only). Only the look changed, to
// design-reference/client-detail.html:
//   ContactsCard, OpenCommitmentsCard   cards of the right-hand column
//   CommitmentsTab, DocumentsTab        tab bodies
//   ExtrasSection, NotesSection         Overview tab
import React, { useRef, useState } from 'react'
import { useConfirm } from '../../hooks/useConfirm.js'
import { DateField } from '../ui/DateField.jsx'
import { formatDate } from '../../lib/commercialTerms.js'
import { useClientTerms } from '../../hooks/useCommercialTerms.js'
import { useUpdateClient } from '../../hooks/useClients.js'
import {
  useClientChildren, useSaveChild, useDeleteChild, useClientDocuments, useAddDocument, useRemoveDocument, useSaveExtras,
} from '../../hooks/useClientChildren.js'
import {
  CONTACT_ROLES, COMMITMENT_STATUSES, DOC_TYPES, DOC_ACCEPT, isAllowedDoc,
} from '../../services/clientChildrenService.js'
import { getDownloadUrl, formatBytes } from '../../services/attachmentService.js'
import { Select } from '../ui/Select.jsx'

const label = (list, v) => list.find(([k]) => k === v)?.[1] ?? v
const LINK = 'text-[13px] font-semibold text-teal-600 hover:text-[#095A4D] underline'
const SMALL_LINK = 'text-ds-12.5 text-gray-500 hover:text-gray-900 underline'
const CARD = 'bg-white border border-gray-200 rounded-3xl p-5 flex flex-col'
const STATUS_CHIP = { open: 'bg-chip-amber-bg text-chip-amber', done: 'bg-chip-green-bg text-chip-green', waived: 'bg-chip-grey-bg text-chip-grey' }

// A tab section: 16px/700 title, the add link on the right, the empty line, the body.
function Section({ title, addLabel = 'Add', onAdd, canEdit, empty, isEmpty, error, children }) {
  return (
    <section className="flex flex-col gap-3.5" aria-label={title}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-bold text-gray-900">{title}</h2>
        {canEdit && onAdd && <button type="button" className={LINK} onClick={onAdd}>{addLabel}</button>}
      </div>
      {error && <p className="text-xs text-chip-red" role="alert">{error}</p>}
      {isEmpty ? <p className="text-ds-13.5 text-gray-500">{empty}</p> : children}
    </section>
  )
}

const Row = ({ first, children }) => <li className={`py-2.5 flex items-start justify-between gap-3 ${first ? '' : 'border-t border-gray-200'}`}>{children}</li>

const RowLinks = ({ onEdit, onDelete, what }) => (
  <span className="inline-flex gap-3 flex-shrink-0">
    {onEdit && <button type="button" className={SMALL_LINK} aria-label={`Edit ${what}`} onClick={onEdit}>Edit</button>}
    {onDelete && <button type="button" className={SMALL_LINK} aria-label={`Delete ${what}`} onClick={onDelete}>Delete</button>}
  </span>
)

// ── Contacts (right-hand card) ──────────────────────────────────────────────
export function ContactsCard({ clientId, canEdit }) {
  const { data = [], isError, error } = useClientChildren('contacts', clientId)
  const save = useSaveChild('contacts', clientId)
  const del = useDeleteChild('contacts', clientId)
  const ask = useConfirm()
  const [draft, setDraft] = useState(null)
  const [msg, setMsg] = useState('')
  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }))
  const submit = (e) => {
    e.preventDefault(); setMsg('')
    save.mutate(draft, { onSuccess: () => setDraft(null), onError: (er) => setMsg(er.message) })
  }
  return (
    <section className={`${CARD} gap-3.5`} aria-label="Contacts">
      <div className="flex justify-between items-center">
        <div className="text-[13px] font-bold">Contacts</div>
        {canEdit && <button type="button" className={LINK} onClick={() => setDraft({ name: '', role: 'primary', designation: '', phone: '', email: '', note: '' })}>Add contact</button>}
      </div>
      {(isError || msg) && <p className="text-xs text-chip-red" role="alert">{isError ? `Could not load contacts: ${error?.message}` : msg}</p>}
      {!data.length && !draft && <p className="text-ds-13.5 text-gray-500">No contacts yet.</p>}
      {data.map((c) => (
        <div key={c.id}>
          <div className="flex items-start justify-between gap-2">
            <div className="font-semibold">
              {c.name}
              <span className={`badge !inline !px-2 !py-0.5 text-ds-11.5 ml-1.5 ${c.role === 'primary' ? 'bg-teal-50 text-teal-800' : 'bg-chip-grey-bg text-chip-grey'}`}>{label(CONTACT_ROLES, c.role)}</span>
            </div>
            {canEdit && <RowLinks what={`contact ${c.name}`} onEdit={() => setDraft(c)}
              onDelete={async () => { if (await ask({ title: `Delete contact "${c.name}"?`, body: 'The contact is removed from this client.', confirmLabel: 'Delete contact', cancelLabel: 'Keep contact' })) del.mutate(c.id, { onError: (er) => setMsg(er.message) }) }} />}
          </div>
          <div className="text-ds-12.5 text-gray-500">{[c.designation, c.email, c.phone].filter(Boolean).join(', ')}</div>
          {c.note && <div className="text-ds-12.5 text-gray-500">{c.note}</div>}
        </div>
      ))}
      {draft && (
        <form onSubmit={submit} className="grid grid-cols-2 gap-2">
          <input className="input-base" aria-label="Contact name" placeholder="Name" value={draft.name} onChange={set('name')} autoFocus />
          <Select className="input-base" aria-label="Contact role" value={draft.role} onChange={set('role')}>{CONTACT_ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
          <input className="input-base" aria-label="Designation" placeholder="Designation" value={draft.designation} onChange={set('designation')} />
          <input className="input-base" aria-label="Phone" placeholder="Phone" value={draft.phone} onChange={set('phone')} />
          <input className="input-base" aria-label="Email" placeholder="Email" value={draft.email} onChange={set('email')} />
          <input className="input-base" aria-label="Note" placeholder="Note" value={draft.note} onChange={set('note')} />
          <div className="col-span-2 flex gap-2">
            <button type="submit" className="btn-primary min-h-9" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save contact'}</button>
            <button type="button" className="btn-secondary min-h-9" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  )
}

// ── Open commitments (right-hand card, read only) ───────────────────────────
export function OpenCommitmentsCard({ clientId }) {
  const { data = [] } = useClientChildren('commitments', clientId)
  const open = data.filter((c) => c.status === 'open')
  return (
    <section className={`${CARD} gap-2.5`} aria-label="Open commitments">
      <div className="flex justify-between items-center">
        <div className="text-[13px] font-bold">Open commitments</div>
        <span className="badge !px-2 !py-0.5 text-ds-11.5 bg-chip-amber-bg text-chip-amber">{open.length} open</span>
      </div>
      {open.length === 0 && <p className="text-ds-13.5 text-gray-500">No open commitments.</p>}
      {open.map((c) => (
        <div key={c.id} className="flex flex-col gap-2.5">
          <div className="font-semibold">{c.text}</div>
          {c.dueDate && <div className="text-ds-12.5 text-gray-500 -mt-1.5">Due {formatDate(c.dueDate)}, reminder task created</div>}
        </div>
      ))}
    </section>
  )
}

// ── Commitments (tab) ───────────────────────────────────────────────────────
export function CommitmentsTab({ clientId, canEdit }) {
  const { data = [], isError, error } = useClientChildren('commitments', clientId)
  const save = useSaveChild('commitments', clientId)
  const del = useDeleteChild('commitments', clientId)
  const ask = useConfirm()
  const [draft, setDraft] = useState(null)
  const [msg, setMsg] = useState('')
  const submit = (e) => {
    e.preventDefault(); setMsg('')
    save.mutate(draft, { onSuccess: () => setDraft(null), onError: (er) => setMsg(er.message) })
  }
  const setStatus = (c, status) => save.mutate({ ...c, status }, { onError: (er) => setMsg(er.message) })
  return (
    <Section title="Commitments" addLabel="Add commitment" canEdit={canEdit} onAdd={() => setDraft({ text: '', dueDate: '', status: 'open', note: '' })}
             isEmpty={!data.length && !draft} empty="No commitments yet." error={isError ? `Could not load commitments: ${error?.message}` : msg}>
      <ul className="text-ds-13.5 border border-gray-200 rounded-[10px] px-4 [&_.badge]:!inline">
        {data.map((c, i) => (
          <Row key={c.id} first={i === 0}>
            <span className="min-w-0">
              <span className={`font-semibold ${c.status === 'open' ? '' : 'text-gray-500'}`}>{c.text}</span>{' '}
              <span className={`badge ${STATUS_CHIP[c.status] ?? STATUS_CHIP.waived}`}>{label(COMMITMENT_STATUSES, c.status)}</span>
              <span className="block text-ds-12.5 text-gray-500">{c.dueDate ? `Due ${formatDate(c.dueDate)}` : 'No due date'}</span>
              {c.note && <span className="block text-ds-12.5 text-gray-500">{c.note}</span>}
            </span>
            {canEdit && (
              <span className="inline-flex items-center gap-3 flex-shrink-0">
                {c.status === 'open' && <button type="button" className={SMALL_LINK} onClick={() => setStatus(c, 'done')}>Mark done</button>}
                {c.status === 'open' && <button type="button" className={SMALL_LINK} onClick={() => setStatus(c, 'waived')}>Waive</button>}
                {c.status !== 'open' && <button type="button" className={SMALL_LINK} onClick={() => setStatus(c, 'open')}>Reopen</button>}
                <RowLinks what={`commitment ${c.text}`} onEdit={() => setDraft(c)}
                  onDelete={async () => { if (await ask({ title: 'Delete this commitment?', body: 'The commitment is removed from this client.', confirmLabel: 'Delete commitment', cancelLabel: 'Keep commitment' })) del.mutate(c.id, { onError: (er) => setMsg(er.message) }) }} />
              </span>
            )}
          </Row>
        ))}
      </ul>
      {draft && (
        <form onSubmit={submit} className="grid grid-cols-2 gap-2">
          <input className="input-base col-span-2" aria-label="Commitment" placeholder="What was promised" value={draft.text} onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))} autoFocus />
          <DateField value={draft.dueDate} onChange={(e) => setDraft((d) => ({ ...d, dueDate: e.target.value }))} />
          <Select className="input-base" aria-label="Status" value={draft.status} onChange={(e) => setDraft((d) => ({ ...d, status: e.target.value }))}>{COMMITMENT_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
          <input className="input-base col-span-2" aria-label="Note" placeholder="Note" value={draft.note} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} />
          <div className="col-span-2 flex gap-2">
            <button type="submit" className="btn-primary min-h-9" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save commitment'}</button>
            <button type="button" className="btn-secondary min-h-9" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </form>
      )}
    </Section>
  )
}

// ── Documents (tab) ─────────────────────────────────────────────────────────
export function DocumentsTab({ clientId, canEdit, canDelete }) {
  const { data = [], isError, error } = useClientDocuments(clientId)
  const add = useAddDocument(clientId)
  const remove = useRemoveDocument(clientId)
  const ask = useConfirm()
  const fileRef = useRef(null)
  const [draft, setDraft] = useState(null)
  const [msg, setMsg] = useState('')
  const pick = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!isAllowedDoc(file)) { setMsg('Only PDF, Word and image files can be added here.'); e.target.value = ''; return }
    setMsg(''); setDraft({ file, docType: 'agreement', versionLabel: '', docDate: '' })
  }
  const submit = (e) => {
    e.preventDefault(); setMsg('')
    add.mutate(draft, { onSuccess: () => { setDraft(null); if (fileRef.current) fileRef.current.value = '' }, onError: (er) => setMsg(er.message) })
  }
  const open = async (d) => {
    try { window.open(await getDownloadUrl(d.storagePath), '_blank', 'noopener') } catch (er) { setMsg(er.message) }
  }
  return (
    <Section title="Documents" canEdit={false} isEmpty={!data.length && !draft} empty="No documents yet." error={isError ? `Could not load documents: ${error?.message}` : msg}>
      {data.length > 0 && (
        <ul className="text-ds-13.5 border border-gray-200 rounded-[10px] px-4">
          {data.map((d, i) => (
            <Row key={d.id} first={i === 0}>
              <span className="min-w-0">
                <span className="block font-semibold truncate">{d.filename}</span>
                <span className="block text-ds-12.5 text-gray-500">
                  {[label(DOC_TYPES, d.docType), d.versionLabel, d.docDate ? formatDate(d.docDate) : null, formatBytes(d.sizeBytes)].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="inline-flex gap-3 flex-shrink-0">
                <button type="button" className={SMALL_LINK} aria-label={`Download ${d.filename}`} onClick={() => open(d)}>Download</button>
                {canDelete && <button type="button" className={SMALL_LINK} aria-label={`Delete ${d.filename}`}
                  onClick={async () => { if (await ask({ title: `Delete "${d.filename}"?`, body: 'The file is removed from this client.', confirmLabel: 'Delete document', cancelLabel: 'Keep document' })) remove.mutate(d, { onError: (er) => setMsg(er.message) }) }}>Delete</button>}
              </span>
            </Row>
          ))}
        </ul>
      )}
      {canEdit && !draft && (
        <label className="btn-secondary self-start cursor-pointer">
          Add document
          <input ref={fileRef} type="file" accept={DOC_ACCEPT} className="sr-only" onChange={pick} />
        </label>
      )}
      {draft && (
        <form onSubmit={submit} className="grid grid-cols-3 gap-2">
          <p className="col-span-3 text-xs text-gray-600 truncate">{draft.file.name}</p>
          <Select className="input-base" aria-label="Document type" value={draft.docType} onChange={(e) => setDraft((d) => ({ ...d, docType: e.target.value }))}>{DOC_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
          <input className="input-base" aria-label="Version" placeholder="Version (e.g. v2)" value={draft.versionLabel} onChange={(e) => setDraft((d) => ({ ...d, versionLabel: e.target.value }))} />
          <DateField value={draft.docDate} onChange={(e) => setDraft((d) => ({ ...d, docDate: e.target.value }))} />
          <div className="col-span-3 flex gap-2">
            <button type="submit" className="btn-primary min-h-9" disabled={add.isPending}>{add.isPending ? 'Uploading…' : 'Upload'}</button>
            <button type="button" className="btn-secondary min-h-9" onClick={() => { setDraft(null); if (fileRef.current) fileRef.current.value = '' }}>Cancel</button>
          </div>
        </form>
      )}
    </Section>
  )
}

// ── Extras (informational, stored on the active terms) ──────────────────────
export function ExtrasSection({ clientId, canEdit }) {
  const { data: terms } = useClientTerms(clientId)
  const save = useSaveExtras(clientId)
  const ask = useConfirm()
  const [draft, setDraft] = useState(null)   // { index | null, item, price, basis, note }
  const [msg, setMsg] = useState('')
  const extras = Array.isArray(terms?.extras) ? terms.extras : []
  const commit = (list) => save.mutate({ termsId: terms.id, extras: list }, { onSuccess: () => setDraft(null), onError: (er) => setMsg(er.message) })
  const submit = (e) => {
    e.preventDefault(); setMsg('')
    if (!draft.item.trim()) { setMsg('Enter the item.'); return }
    const row = { item: draft.item, price: draft.price, basis: draft.basis, note: draft.note }
    commit(draft.index == null ? [...extras, row] : extras.map((x, i) => (i === draft.index ? row : x)))
  }
  const blank = { index: null, item: '', price: '', basis: '', note: '' }
  return (
    <Section title="Extras" addLabel="Add extra" canEdit={canEdit && Boolean(terms)} onAdd={() => setDraft(blank)} isEmpty={!extras.length && !draft}
             empty={terms ? 'No extras yet. They are informational and not part of any total.' : 'Add commercial terms first to record extras.'} error={msg}>
      <ul className="text-ds-13.5">
        {extras.map((x, i) => (
          <Row key={i} first={i === 0}>
            <span>{x.item}{x.price != null && <> · {Number(x.price).toLocaleString('en-BD')}</>}{x.basis && <> · {x.basis}</>}{x.note && <span className="block text-ds-12.5 text-gray-500">{x.note}</span>}</span>
            {canEdit && <RowLinks what={`extra ${x.item}`} onEdit={() => setDraft({ index: i, item: x.item, price: x.price ?? '', basis: x.basis ?? '', note: x.note ?? '' })}
              onDelete={async () => { if (await ask({ title: `Delete "${x.item}"?`, body: 'The extra is removed from the commercial terms.', confirmLabel: 'Delete extra', cancelLabel: 'Keep extra' })) commit(extras.filter((_, j) => j !== i)) }} />}
          </Row>
        ))}
      </ul>
      {draft && (
        <form onSubmit={submit} className="grid grid-cols-2 gap-2">
          <input className="input-base" aria-label="Item" placeholder="Item" value={draft.item} onChange={(e) => setDraft((d) => ({ ...d, item: e.target.value }))} autoFocus />
          <input className="input-base tabular-nums" aria-label="Price" placeholder="Price" inputMode="decimal" value={draft.price} onChange={(e) => setDraft((d) => ({ ...d, price: e.target.value.replace(/[^\d.]/g, '') }))} />
          <input className="input-base" aria-label="Basis" placeholder="Basis (e.g. per day)" value={draft.basis} onChange={(e) => setDraft((d) => ({ ...d, basis: e.target.value }))} />
          <input className="input-base" aria-label="Note" placeholder="Note" value={draft.note} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} />
          <div className="col-span-2 flex gap-2">
            <button type="submit" className="btn-primary min-h-9" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save extra'}</button>
            <button type="button" className="btn-secondary min-h-9" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </form>
      )}
    </Section>
  )
}

// ── Notes ───────────────────────────────────────────────────────────────────
export function NotesSection({ client, canEdit }) {
  const update = useUpdateClient()
  const [text, setText] = useState(null)   // null = not editing
  const [msg, setMsg] = useState('')
  const save = () => update.mutate({ id: client.id, notes: text }, { onSuccess: () => setText(null), onError: (er) => setMsg(er.message) })
  return (
    <Section title="Notes" addLabel={client.notes ? 'Edit' : 'Add note'} canEdit={canEdit && text === null} onAdd={() => setText(client.notes || '')}
             isEmpty={!client.notes && text === null} empty="No notes yet." error={msg}>
      {text === null ? <p className="text-ds-13.5 text-gray-900 whitespace-pre-wrap">{client.notes}</p> : (
        <div>
          <textarea className="input-base" rows={4} aria-label="Notes" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn-primary min-h-9" onClick={save} disabled={update.isPending}>{update.isPending ? 'Saving…' : 'Save notes'}</button>
            <button type="button" className="btn-secondary min-h-9" onClick={() => setText(null)}>Cancel</button>
          </div>
        </div>
      )}
    </Section>
  )
}
