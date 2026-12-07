// step087. Manage categories (Admin). Like the Modules page, in a dialog: list
// with prospect counts, add, rename, archive / restore, reorder. Hard delete only
// when the category is empty (the database refuses otherwise — ON DELETE RESTRICT).
// Renaming changes nothing else: prospects reference category_id.
import React, { useState } from 'react'
import { ArrowUp, ArrowDown, Pencil, Trash2, Archive, RotateCcw, Check, X } from 'lucide-react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError } from '../ui/FormKit.jsx'
import {
  useProspectCategories, useCategoryUsage, useCreateCategory, useRenameCategory,
  useSetCategoryStatus, useSaveCategoryOrder, useRemoveCategory,
} from '../../hooks/useProspects.js'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'

export function validateCategoryName(name, categories, selfId = null) {
  const n = String(name ?? '').replace(/\s+/g, ' ').trim()
  if (!n) return 'Enter a name.'
  if (n.length > 60) return 'Keep it under 60 characters.'
  if (categories.some((c) => c.id !== selfId && c.name.trim().toLowerCase() === n.toLowerCase())) return 'That category already exists.'
  return ''
}

export function CategoriesModal({ open, onClose }) {
  useFocusTrap(open)
  const { all } = useProspectCategories()
  const { data: usage } = useCategoryUsage()
  const create = useCreateCategory(); const rename = useRenameCategory(); const setStatus = useSetCategoryStatus()
  const saveOrder = useSaveCategoryOrder(); const remove = useRemoveCategory()
  const [name, setName] = useState('')
  const [editId, setEditId] = useState(null)
  const [editName, setEditName] = useState('')
  const [error, setError] = useState('')
  const [view, setView] = useState('Active')

  if (!open) return null
  const count = (id) => usage?.get(id) ?? 0
  const fail = (e) => setError(e?.message ?? 'Something went wrong.')

  const add = (e) => {
    e?.preventDefault()
    const msg = validateCategoryName(name, all)
    if (msg) { setError(msg); return }
    create.mutate(name, { onSuccess: () => { setName(''); setError('') }, onError: fail })
  }
  const saveRename = (c) => {
    const msg = validateCategoryName(editName, all, c.id)
    if (msg) { setError(msg); return }
    rename.mutate({ id: c.id, name: editName }, { onSuccess: () => { setEditId(null); setError('') }, onError: fail })
  }
  const move = (c, dir) => {
    const list = all.slice()
    const i = list.findIndex((x) => x.id === c.id); const j = i + dir
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    saveOrder.mutate(list.map((x, idx) => ({ id: x.id, sortOrder: idx * 10 })), { onError: fail })
  }
  const shown = all.filter((c) => view === 'All' || (view === 'Active' ? c.status === 'active' : c.status === 'archived'))
  const busy = create.isPending || rename.isPending || setStatus.isPending || saveOrder.isPending || remove.isPending
  const icon = 'p-1 rounded text-gray-400 hover:text-gray-900 hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent transition-colors duration-120'

  return (
    <Modal open onClose={onClose} size="md" title="Manage categories" subtitle="Archived categories disappear from pickers but stay on their prospects."
           footer={<button type="button" className="btn-secondary ml-auto" onClick={onClose}>Close</button>}>
      <ModalBody>
        {error && <div className="mb-3"><FormError>{error}</FormError></div>}
        <form onSubmit={add} className="flex gap-2 mb-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name"
                 aria-label="New category name" className="input-base" />
          <button type="submit" className="btn-primary" disabled={busy}>Add</button>
        </form>
        <div role="group" aria-label="Show" className="flex gap-1 mb-2">
          {['Active', 'Archived', 'All'].map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                    className={`px-2 min-h-8 rounded-md text-xs font-medium ${view === v ? 'bg-teal-50 text-teal-700' : 'text-gray-500 hover:bg-gray-100'}`}>{v}</button>
          ))}
        </div>
        <ul className="divide-y divide-gray-100 border border-gray-200 rounded-lg">
          {shown.length === 0 && <li className="px-3 py-3 text-xs text-gray-400 text-center">Nothing here.</li>}
          {shown.map((c) => {
            const n = count(c.id)
            return (
              <li key={c.id} className="flex items-center gap-2 px-3 py-1.5">
                {editId === c.id ? (
                  <form className="flex items-center gap-1 flex-1" onSubmit={(e) => { e.preventDefault(); saveRename(c) }}>
                    <input autoFocus value={editName} onChange={(e) => setEditName(e.target.value)} aria-label="Category name" className="input-base" />
                    <button type="submit" className={icon} aria-label="Save name"><Check size={14} /></button>
                    <button type="button" className={icon} aria-label="Cancel rename" onClick={() => { setEditId(null); setError('') }}><X size={14} /></button>
                  </form>
                ) : (
                  <>
                    <span className={`flex-1 min-w-0 truncate text-sm ${c.status === 'archived' ? 'text-gray-400' : 'text-gray-900'}`}>
                      {c.name}{c.status === 'archived' && <span className="text-gray-400"> (archived)</span>}
                    </span>
                    <span className="text-xs text-gray-400 tnum" title="Prospects in this category">{n.toLocaleString()}</span>
                    <button type="button" className={icon} aria-label={`Move ${c.name} up`} disabled={busy || view !== 'All'} title={view === 'All' ? 'Move up' : 'Switch to "All" to reorder'} onClick={() => move(c, -1)}><ArrowUp size={14} /></button>
                    <button type="button" className={icon} aria-label={`Move ${c.name} down`} disabled={busy || view !== 'All'} title={view === 'All' ? 'Move down' : 'Switch to "All" to reorder'} onClick={() => move(c, 1)}><ArrowDown size={14} /></button>
                    <button type="button" className={icon} aria-label={`Rename ${c.name}`} onClick={() => { setEditId(c.id); setEditName(c.name); setError('') }}><Pencil size={14} /></button>
                    {c.status === 'active'
                      ? <button type="button" className={icon} aria-label={`Archive ${c.name}`} title="Archive" disabled={busy} onClick={() => setStatus.mutate({ id: c.id, status: 'archived' }, { onError: fail })}><Archive size={14} /></button>
                      : <button type="button" className={icon} aria-label={`Restore ${c.name}`} title="Restore" disabled={busy} onClick={() => setStatus.mutate({ id: c.id, status: 'active' }, { onError: fail })}><RotateCcw size={14} /></button>}
                    <button type="button" className={icon} aria-label={`Delete ${c.name}`} disabled={busy || n > 0}
                            title={n > 0 ? 'Has prospects — archive it instead' : 'Delete (empty category)'}
                            onClick={() => { if (window.confirm(`Delete the empty category "${c.name}"?`)) remove.mutate(c.id, { onError: fail }) }}><Trash2 size={14} /></button>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      </ModalBody>
    </Modal>
  )
}

export default CategoriesModal
