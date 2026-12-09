// step087. Manage categories (Admin). Like the Modules page, in a dialog: list
// with prospect counts, add, rename, archive / restore, reorder. Hard delete only
// when the category is empty (the database refuses otherwise — ON DELETE RESTRICT).
// Renaming changes nothing else: prospects reference category_id.
import React, { useState } from 'react'
import { useConfirm } from '../../hooks/useConfirm.js'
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
  const ask = useConfirm()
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

  const link = 'text-ds-13 font-medium text-gray-500 hover:text-gray-900 underline disabled:opacity-40 disabled:no-underline'

  return (
    <Modal open onClose={onClose} size="md" title="Manage categories" subtitle="A category with companies in it cannot be deleted until it is empty."
           footer={<button type="button" className="btn-primary" onClick={onClose}>Done</button>}>
      <ModalBody>
        <div className="flex flex-col gap-[18px]">
          {error && <FormError>{error}</FormError>}
          <form onSubmit={add} className="flex gap-2.5">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name"
                   aria-label="New category name" className="input-base" />
            <button type="submit" className="btn-primary" disabled={busy}>Add</button>
          </form>
          {/* Kept from before, not drawn: Active / Archived / All view. */}
          <div role="group" aria-label="Show" className="flex gap-3 -mb-2">
            {['Active', 'Archived', 'All'].map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                      className={`text-ds-13 ${view === v ? 'font-semibold text-teal-800' : 'font-medium text-gray-500 hover:text-gray-900'}`}>{v}</button>
            ))}
          </div>
          <div>
            {shown.length === 0 && <div className="py-3 border-t border-gray-200 text-ds-13 text-gray-500 text-center">Nothing here.</div>}
            {shown.map((c) => {
              const n = count(c.id)
              return (
                <div key={c.id} className="flex items-center gap-3 py-3 border-t border-gray-200">
                  {editId === c.id ? (
                    <form className="flex items-center gap-2.5 flex-1" onSubmit={(e) => { e.preventDefault(); saveRename(c) }}>
                      <input autoFocus value={editName} onChange={(e) => setEditName(e.target.value)} aria-label="Category name" className="input-base" />
                      <button type="submit" className="btn-primary" aria-label="Save name">Save</button>
                      <button type="button" className="btn-secondary" aria-label="Cancel rename" onClick={() => { setEditId(null); setError('') }}>Cancel</button>
                    </form>
                  ) : (
                    <>
                      <div className={`flex-1 min-w-0 truncate font-semibold ${c.status === 'archived' ? 'text-gray-500' : ''}`}>
                        {c.name}{c.status === 'archived' && <span className="font-normal"> (archived)</span>}
                      </div>
                      <span className="text-gray-500 text-[13px] whitespace-nowrap tnum">{n.toLocaleString('en-US')} {n === 1 ? 'company' : 'companies'}</span>
                      {view === 'All' && (
                        <>
                          <button type="button" className={link} aria-label={`Move ${c.name} up`} disabled={busy} onClick={() => move(c, -1)}>Up</button>
                          <button type="button" className={link} aria-label={`Move ${c.name} down`} disabled={busy} onClick={() => move(c, 1)}>Down</button>
                        </>
                      )}
                      {c.status === 'active'
                        ? <button type="button" className={link} aria-label={`Archive ${c.name}`} disabled={busy} onClick={() => setStatus.mutate({ id: c.id, status: 'archived' }, { onError: fail })}>Archive</button>
                        : <button type="button" className={link} aria-label={`Restore ${c.name}`} disabled={busy} onClick={() => setStatus.mutate({ id: c.id, status: 'active' }, { onError: fail })}>Restore</button>}
                      <button type="button" className="btn-secondary" aria-label={`Rename ${c.name}`} onClick={() => { setEditId(c.id); setEditName(c.name); setError('') }}>Rename</button>
                      <span title={n > 0 ? "A category with companies in it cannot be deleted until it is empty" : "Delete (empty category)"} className="inline-flex">
                        <button type="button" className="btn-secondary" aria-label={`Delete ${c.name}`} disabled={busy || n > 0}
                              onClick={async () => { if (await ask({ title: `Delete the empty category "${c.name}"?`, body: 'No prospect uses it.', confirmLabel: 'Delete category', cancelLabel: 'Keep category' })) remove.mutate(c.id, { onError: fail }) }}>Delete</button>
                      </span>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </ModalBody>
    </Modal>
  )
}

export default CategoriesModal
