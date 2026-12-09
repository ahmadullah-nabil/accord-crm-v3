// ─── clientChildrenService (step114) ─────────────────────────────────────────
// Contacts, commitments and documents of one client, straight through the tables
// under RLS (writes go through can_write_client). Documents reuse the existing
// private `attachments` bucket (026): the file goes up via attachmentService, the
// client_documents row only links it. Commitment reminder tasks are kept by a
// database trigger, so nothing here touches tasks.
import { supabase } from '../lib/supabaseClient.js'
import { throwClassified } from '../lib/supabaseErrors.js'
import { uploadAttachment, deleteAttachment } from './attachmentService.js'

const clean = (v) => { const t = String(v ?? '').trim(); return t === '' ? null : t }
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? v : null)

export const CONTACT_ROLES = [
  ['primary', 'Primary'], ['billing', 'Billing'], ['hr', 'HR'], ['decision_maker', 'Decision maker'], ['technical', 'Technical'], ['other', 'Other'],
]
export const COMMITMENT_STATUSES = [['open', 'Open'], ['done', 'Done'], ['waived', 'Waived']]
export const DOC_TYPES = [['agreement', 'Agreement'], ['proposal', 'Proposal'], ['amendment', 'Amendment'], ['other', 'Other']]
/** PDF, Word and images only (the bucket itself allows more). */
export const DOC_ACCEPT = '.pdf,.doc,.docx,image/*'
const DOC_MIME = /^(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|image\/.+)$/
const DOC_EXT = /\.(pdf|docx?|png|jpe?g|gif|webp|heic)$/i
export const isAllowedDoc = (file) => Boolean(file) && (DOC_MIME.test(file.type || '') || DOC_EXT.test(file.name || ''))

const toContact = (r) => ({ id: r.id, clientId: r.client_id, name: r.name, role: r.role, designation: r.designation ?? '', phone: r.phone ?? '', email: r.email ?? '', note: r.note ?? '' })
const toCommitment = (r) => ({ id: r.id, clientId: r.client_id, text: r.text, dueDate: r.due_date ?? '', status: r.status, note: r.note ?? '' })
const toDoc = (r) => ({
  id: r.id, clientId: r.client_id, attachmentId: r.attachment_id, docType: r.doc_type, versionLabel: r.version_label ?? '', docDate: r.doc_date ?? '',
  filename: r.attachment?.filename ?? 'File', storagePath: r.attachment?.storage_path ?? null, sizeBytes: r.attachment?.size_bytes ?? 0,
})

const rowOf = (kind, p) => kind === 'contacts'
  ? { name: clean(p.name), role: p.role || 'primary', designation: clean(p.designation), phone: clean(p.phone), email: clean(p.email), note: clean(p.note) }
  : { text: clean(p.text), due_date: date(p.dueDate), status: p.status || 'open', note: clean(p.note) }

const TABLE = { contacts: 'client_contacts', commitments: 'client_commitments' }
const MAP = { contacts: toContact, commitments: toCommitment }

export async function listChildren(kind, clientId) {
  const { data, error } = await supabase.from(TABLE[kind]).select('*').eq('client_id', clientId)
    .order(kind === 'commitments' ? 'due_date' : 'created_at', { ascending: true, nullsFirst: false })
  if (error) throwClassified(error)
  return (data ?? []).map(MAP[kind])
}
export async function saveChild(kind, clientId, p) {
  const row = rowOf(kind, p)
  if (kind === 'contacts' ? !row.name : !row.text) throw new Error(kind === 'contacts' ? 'Enter a name.' : 'Enter what was promised.')
  const q = p.id
    ? supabase.from(TABLE[kind]).update(row).eq('id', p.id).select().single()
    : supabase.from(TABLE[kind]).insert({ ...row, client_id: clientId }).select().single()
  const { data, error } = await q
  if (error) throwClassified(error)
  return MAP[kind](data)
}
export async function deleteChild(kind, id) {
  const { error } = await supabase.from(TABLE[kind]).delete().eq('id', id)
  if (error) throwClassified(error)
  return { id }
}

export async function listDocuments(clientId) {
  const { data, error } = await supabase.from('client_documents')
    .select('*, attachment:attachments(id, filename, storage_path, size_bytes)').eq('client_id', clientId)
    .order('created_at', { ascending: false })
  if (error) throwClassified(error)
  return (data ?? []).map(toDoc)
}
export async function addDocument(clientId, { file, docType, versionLabel, docDate }) {
  if (!isAllowedDoc(file)) throw new Error('Only PDF, Word and image files can be added here.')
  const att = await uploadAttachment(file, { relatedType: 'client', relatedId: clientId })
  const { data, error } = await supabase.from('client_documents').insert({
    client_id: clientId, attachment_id: att.id, doc_type: docType || 'other', version_label: clean(versionLabel), doc_date: date(docDate),
  }).select('*, attachment:attachments(id, filename, storage_path, size_bytes)').single()
  if (error) {
    await deleteAttachment(att.id, att.storagePath).catch(() => {})   // do not leave the file behind
    throwClassified(error)
  }
  return toDoc(data)
}
export async function removeDocument(doc) {
  const { error } = await supabase.from('client_documents').delete().eq('id', doc.id)
  if (error) throwClassified(error)
  if (doc.attachmentId) await deleteAttachment(doc.attachmentId, doc.storagePath).catch(() => {})
  return { id: doc.id }
}

/** Extras are informational (not in any calculation): edited in place on the active terms row. */
export async function saveExtras(termsId, extras) {
  const list = (extras ?? []).filter((x) => String(x.item || '').trim())
    .map((x) => ({ item: x.item.trim(), price: x.price === '' || x.price == null ? null : Number(x.price), basis: clean(x.basis), note: clean(x.note) }))
  const { error } = await supabase.from('client_commercial_terms').update({ extras: list }).eq('id', termsId)
  if (error) throwClassified(error)
  return list
}
