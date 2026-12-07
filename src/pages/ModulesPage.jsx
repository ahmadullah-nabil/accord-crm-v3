// ─── ModulesPage ──────────────────────────────────────────────────────────────
//
// step077. Administration → Modules. Admin only (route + sidebar link both
// gated; the database policies are the real lock). Follows ClientsPage:
// ViewHeader toolbar, DataTable, Modal for add/edit.
//
// All data goes through hooks/useOrgModules.js. Rename and Remove call the 038
// RPCs, which also rewrite / protect the lead and client records in one
// transaction; this page only tells the admin what will happen BEFORE they click.

import React, { useEffect, useMemo, useState } from 'react'
import { Boxes, Plus, Pencil, Trash2, ArrowUp, ArrowDown, RotateCcw, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react'
import { useAuthStore } from '../stores/authStore.js'
import { isAdmin } from '../lib/permissions.js'
import {
  useOrgModules, useModuleUsage, useCreateModule, useUpdateModuleDesc, useSetModuleStatus,
  useSaveModuleOrder, useRenameModule, useRemoveModule,
} from '../hooks/useOrgModules.js'
import {
  normalizeName, validateModuleName, swapItems, renumber, removalMessage, renameMessage,
} from '../lib/moduleList.js'
import { ViewHeader }  from '../components/ui/ViewHeader.jsx'
import { DataTable }   from '../components/ui/DataTable.jsx'
import { Modal }       from '../components/ui/Modal.jsx'
import { Segmented, SegButton } from '../components/ui/Segmented.jsx'
import { FormField }   from '../components/ui/FormKit.jsx'
import { UnauthorizedState } from '../components/ui/UnauthorizedState.jsx'

const STATUS_VIEWS = ['Active', 'Archived', 'All']

// ── Add / edit ────────────────────────────────────────────────────────────────
function ModuleFormModal({ module, allModules, usage, onClose, onDone, onError }) {
  const isEdit = Boolean(module)
  const [name, setName] = useState(module?.name ?? '')
  const [description, setDescription] = useState(module?.description ?? '')
  const [confirmRename, setConfirmRename] = useState(false)
  const [error, setError] = useState('')

  const create = useCreateModule()
  const updateDesc = useUpdateModuleDesc()
  const rename = useRenameModule()
  const busy = create.isPending || updateDesc.isPending || rename.isPending

  const renaming = isEdit && normalizeName(name) !== module.name
  const u = module ? usage?.get(module.id) : null

  const submit = async (e) => {
    e?.preventDefault()
    const msg = validateModuleName(name, allModules, module?.id ?? null)
    if (msg) { setError(msg); return }
    if (renaming && !confirmRename) { setConfirmRename(true); return }
    setError('')
    try {
      if (!isEdit) {
        await create.mutateAsync({ name, description })
        onDone(`Module "${normalizeName(name)}" added.`)
        return
      }
      let result = null
      if (renaming) result = await rename.mutateAsync({ id: module.id, name })
      if (normalizeName(description) !== normalizeName(module.description)) {
        await updateDesc.mutateAsync({ id: module.id, description })
      }
      onDone(result
        ? `Renamed to "${normalizeName(name)}": ${result.leads} lead${result.leads === 1 ? '' : 's'} and ${result.clients} client${result.clients === 1 ? '' : 's'} updated.`
        : `Module "${module.name}" saved.`)
    } catch (err) {
      setConfirmRename(false)
      setError(err?.message || 'Could not save the module.')
      onError?.(err)
    }
  }

  return (
    <Modal open onClose={busy ? undefined : onClose} size="sm"
           title={isEdit ? 'Edit module' : 'Add module'}
           footer={
             <div className="flex justify-end gap-2 w-full">
               <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
               <button type="submit" form="module-form" className="btn-primary" disabled={busy}>
                 {busy ? 'Saving…' : confirmRename ? 'Rename and update records' : isEdit ? 'Save' : 'Add module'}
               </button>
             </div>
           }>
      <form id="module-form" onSubmit={submit} className="space-y-3 px-4 py-3 flex-1 min-h-0 overflow-y-auto">
        <FormField label="Name" required>
          <input className="input-base" autoFocus value={name} maxLength={80}
                 onChange={(e) => { setName(e.target.value); setConfirmRename(false); setError('') }} />
        </FormField>
        <FormField label="Description" hint="Optional">
          <textarea className="input-base" rows={3} value={description}
                    onChange={(e) => setDescription(e.target.value)} />
        </FormField>
        {confirmRename && (
          <p role="alert" className="text-sm rounded-md bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-2">
            {renameMessage(module.name, u?.leads ?? 0, u?.clients ?? 0)} Press the button again to continue.
          </p>
        )}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </form>
    </Modal>
  )
}

// ── Remove confirm ────────────────────────────────────────────────────────────
function RemoveModal({ module, usage, onClose, onDone }) {
  const remove = useRemoveModule()
  const [error, setError] = useState('')
  const u = usage?.get(module.id) ?? { leads: 0, clients: 0 }
  const go = async () => {
    try {
      const r = await remove.mutateAsync(module.id)
      onDone(r === 'deleted' ? `"${module.name}" was deleted.` : `"${module.name}" was archived. It stays on the records that use it.`)
    } catch (err) { setError(err?.message || 'Could not remove the module.') }
  }
  return (
    <Modal open onClose={remove.isPending ? undefined : onClose} size="sm" title={`Remove "${module.name}"?`}
           footer={
             <div className="flex justify-end gap-2 w-full">
               <button type="button" className="btn-secondary" onClick={onClose} disabled={remove.isPending}>Cancel</button>
               <button type="button" className="btn-primary" onClick={go} disabled={remove.isPending}>
                 {remove.isPending ? 'Working…' : u.leads + u.clients === 0 ? 'Delete' : 'Archive'}
               </button>
             </div>
           }>
      <div className="px-4 py-3 space-y-2">
        <p className="text-sm text-gray-700">{removalMessage(u.leads, u.clients)}</p>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export function ModulesPage() {
  const user = useAuthStore((s) => s.user)
  const { allModules, isLoading, isError, error, refetch, isFallback } = useOrgModules()
  const usageQ = useModuleUsage()
  const setStatus = useSetModuleStatus()
  const saveOrder = useSaveModuleOrder()

  const [view, setView]   = useState('Active')
  const [query, setQuery] = useState('')
  const [form, setForm]   = useState(null)        // null | { module?: row }
  const [removing, setRemoving] = useState(null)
  const [notice, setNotice] = useState(null)      // { kind: 'ok'|'error', text }

  useEffect(() => {
    if (!notice) return undefined
    const t = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(t)
  }, [notice])

  const usage = usageQ.data
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allModules
      .filter((m) => view === 'All' || (view === 'Active' ? m.status === 'active' : m.status === 'archived'))
      .filter((m) => !q || m.name.toLowerCase().includes(q))
  }, [allModules, view, query])

  if (!isAdmin(user)) {
    return <UnauthorizedState message="Only an admin can manage modules." />
  }

  const ok  = (text) => { setNotice({ kind: 'ok', text }); setForm(null); setRemoving(null) }
  const bad = (text) => setNotice({ kind: 'error', text })

  const move = async (row, dir) => {
    const idx = rows.findIndex((r) => r.id === row.id)
    const other = rows[idx + dir]
    if (!other) return
    const next = swapItems(allModules, row.id, other.id)
    if (!next) return
    try { await saveOrder.mutateAsync(renumber(next, allModules)) }
    catch (err) { bad(err?.message || 'Could not save the new order.') }
  }

  const columns = [
    { key: 'name', label: 'Name', width: '220px',
      render: (m) => <span className="font-medium text-gray-900 truncate">{m.name}</span> },
    // step091 (B11): no Description column when no module has a description.
    ...(allModules.some((m) => m.description) ? [{ key: 'description', label: 'Description', width: '320px',
      render: (m) => m.description
        ? <span className="text-gray-700 truncate" title={m.description}>{m.description}</span>
        : <span className="text-gray-300">—</span> }] : []),
    { key: 'status', label: 'Status', width: '110px',
      render: (m) => m.status === 'archived'
        ? <span className="badge bg-gray-100 text-gray-600">Archived</span>
        : <span className="badge bg-teal-500/10 text-teal-700">Active</span> },
    { key: 'usage', label: 'Used by', width: '180px',
      render: (m) => {
        if (usageQ.isError) return <span className="text-xs text-red-600">unavailable</span>
        const u = usage?.get(m.id)
        if (!u) return <span className="text-gray-300">…</span>
        return <span className="tnum text-gray-700">{u.leads} lead{u.leads === 1 ? '' : 's'} · {u.clients} client{u.clients === 1 ? '' : 's'}</span>
      } },
  ]

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-3">
        <AlertCircle size={22} className="text-red-400" />
        <p className="text-sm font-semibold text-gray-800">Failed to load modules</p>
        <p className="text-xs text-gray-500 max-w-xs">{error?.message ?? 'An unexpected error occurred.'}</p>
        <p className="text-xs text-gray-500 max-w-xs">
          Pickers elsewhere are showing the built-in list until this is fixed. If migrations 037 and 038 have not been run, run them first.
        </p>
        <button onClick={() => refetch()} className="btn-secondary text-sm gap-1.5"><RefreshCw size={14} /> Retry</button>
      </div>
    )
  }

  return (
    <>
      <div className="space-y-2 max-w-[1200px]">
        {notice && (
          <div role="status" aria-live="polite"
               className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm
                           ${notice.kind === 'ok' ? 'bg-teal-500/10 border-teal-500/30 text-teal-800'
                                                  : 'bg-red-50 border-red-200 text-red-700'}`}>
            {notice.kind === 'ok' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            {notice.text}
          </div>
        )}

        <ViewHeader
          title="Modules"
          count={rows.length}
          total={allModules.length}
          leading={
            <Segmented>
              {STATUS_VIEWS.map((v) => (
                <SegButton key={v} active={view === v} onClick={() => setView(v)}>{v}</SegButton>
              ))}
            </Segmented>
          }
          search={{ value: query, onChange: setQuery, placeholder: 'Search modules' }}
          actions={
            <button onClick={() => setForm({})} className="btn-primary" disabled={isFallback}>
              <Plus size={14} /> Add module
            </button>
          }
        />

        <DataTable
          columns={columns}
          rows={rows}
          isLoading={isLoading}
          rowActions={(m) => {
            const idx = rows.findIndex((r) => r.id === m.id)
            const canMove = !query.trim()          // reordering a filtered-by-search list is ambiguous
            return [
              { label: 'Edit', icon: Pencil, onClick: () => setForm({ module: m }) },
              canMove && idx > 0 && { label: 'Move up', icon: ArrowUp, onClick: () => move(m, -1) },
              canMove && idx < rows.length - 1 && { label: 'Move down', icon: ArrowDown, onClick: () => move(m, 1) },
              m.status === 'archived'
                ? { label: 'Restore', icon: RotateCcw, onClick: async () => {
                      try { await setStatus.mutateAsync({ id: m.id, status: 'active' }); ok(`"${m.name}" restored.`) }
                      catch (err) { bad(err?.message || 'Could not restore.') }
                    } }
                : { label: 'Remove', icon: Trash2, danger: true, onClick: () => setRemoving(m) },
            ].filter(Boolean)
          }}
          onRowClick={(m) => setForm({ module: m })}
          onAddNew={() => setForm({})}
          empty={{
            icon: Boxes,
            // step091: same decision as every list (lib/emptyState.js).
            title: query ? 'Nothing matches these filters' : view === 'Archived' ? 'No archived modules' : 'No modules yet.',
            action: query
              ? <button type="button" className="btn-secondary" onClick={() => setQuery('')}>Clear filters</button>
              : view === 'Archived' ? null : <button type="button" className="btn-primary" onClick={() => setForm({})} disabled={isFallback}><Plus size={14} /> Add module</button>,
          }}
        />
      </div>

      {form && (
        <ModuleFormModal module={form.module} allModules={allModules} usage={usage}
                         onClose={() => setForm(null)} onDone={ok} />
      )}
      {removing && (
        <RemoveModal module={removing} usage={usage} onClose={() => setRemoving(null)} onDone={ok} />
      )}
    </>
  )
}

export default ModulesPage
