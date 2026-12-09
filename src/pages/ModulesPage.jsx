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
import { useAuthStore } from '../stores/authStore.js'
import { isAdmin } from '../lib/permissions.js'
import {
  useOrgModules, useModuleUsage, useCreateModule, useUpdateModuleDesc, useSetModuleStatus,
  useRenameModule, useRemoveModule, useSaveModuleOrder,
} from '../hooks/useOrgModules.js'
import {
  normalizeName, validateModuleName, removalMessage, renameMessage, moveModule,
} from '../lib/moduleList.js'
import { ViewHeader }  from '../components/ui/ViewHeader.jsx'
import { Modal }       from '../components/ui/Modal.jsx'
import { GridTable, GridRow } from '../components/users/GridTable.jsx'
import { ErrorCard, EmptyCard, LoadingCard, ConfirmDialog } from '../components/ui/StateCards.jsx'
import { FormField }   from '../components/ui/FormKit.jsx'
import { UnauthorizedState } from '../components/ui/UnauthorizedState.jsx'

const MODULE_COLS = '2fr 1fr 1.4fr 230px'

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
           title={isEdit ? 'Rename module' : 'Add module'}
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
          <p role="alert" className="text-sm rounded-lg bg-chip-amber-bg text-chip-amber px-3 py-2">
            {renameMessage(module.name, u?.leads ?? 0, u?.clients ?? 0)} Press the button again to continue.
          </p>
        )}
        {error && <p role="alert" className="text-ds-12.5 text-chip-red">{error}</p>}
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
    <ConfirmDialog open title={`Remove "${module.name}"?`}
      body={<>{removalMessage(u.leads, u.clients)}{error && <span role="alert" className="block mt-2 text-chip-red">{error}</span>}</>}
      confirmLabel={u.leads + u.clients === 0 ? 'Delete' : 'Archive'} busy={remove.isPending}
      onConfirm={go} onCancel={onClose} />
  )
}

export function ModulesPage() {
  const user = useAuthStore((s) => s.user)
  const { allModules, isLoading, isError, refetch, isFallback } = useOrgModules()
  const usageQ = useModuleUsage()
  const setStatus = useSetModuleStatus()
  const saveOrder = useSaveModuleOrder()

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
  // One list: active modules first, archived ones after them with an "Archived" chip and Restore (design: Name, Status, Used by).
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allModules
      .filter((m) => !q || m.name.toLowerCase().includes(q))
      .slice()
      .sort((a, b) => (a.status === 'archived') - (b.status === 'archived'))
  }, [allModules, query])

  // Move up / down: swap with the neighbour in the VISIBLE active list; the whole active list is renumbered so the pickers follow.
  const visibleActive = rows.filter((m) => m.status !== 'archived')
  const move = async (m, dir) => {
    const i = visibleActive.findIndex((x) => x.id === m.id)
    const nb = visibleActive[i + dir]
    if (!nb || saveOrder.isPending) return
    const updates = moveModule(allModules.filter((x) => x.status !== 'archived'), m.id, nb.id)
    if (!updates.length) return
    try { await saveOrder.mutateAsync(updates) } catch (err) { bad(err?.message || 'Could not save the order.') }
  }

  if (!isAdmin(user)) {
    return <UnauthorizedState message="Only an admin can manage modules." />
  }

  const ok  = (text) => { setNotice({ kind: 'ok', text }); setForm(null); setRemoving(null) }
  const bad = (text) => setNotice({ kind: 'error', text })

  const restore = async (m) => {
    try { await setStatus.mutateAsync({ id: m.id, status: 'active' }); ok(`"${m.name}" restored.`) }
    catch (err) { bad(err?.message || 'Could not restore.') }
  }

  if (isError) return <ErrorCard title="We could not load modules" onRetry={() => refetch()} />

  const usedBy = (m) => {
    if (usageQ.isError) return <span className="text-chip-red">unavailable</span>
    const u = usage?.get(m.id)
    if (!u) return <span className="text-faint">…</span>
    return <span className="tnum">{u.leads} lead{u.leads === 1 ? '' : 's'} · {u.clients} client{u.clients === 1 ? '' : 's'}</span>
  }

  return (
    <>
      <div className="flex flex-col gap-4">
        {notice && (
          <div role="status" aria-live="polite"
               className={`rounded-xl px-4 py-2.5 text-sm font-medium ${notice.kind === 'ok' ? 'bg-chip-green-bg text-chip-green' : 'bg-chip-red-bg text-chip-red'}`}>
            {notice.text}
          </div>
        )}

        <ViewHeader
          title="Modules"
          subtitle="The list used by leads and clients"
          search={{ value: query, onChange: setQuery, placeholder: 'Search modules' }}
          actions={<button type="button" onClick={() => setForm({})} className="btn-primary" disabled={isFallback}>Add module</button>}
        />

        {isLoading ? <LoadingCard rows={4} /> : rows.length === 0 ? (
          <EmptyCard title={query ? 'Nothing matches this search' : 'No modules yet'}
            description={query ? undefined : 'Add the first module that leads and clients can use.'}
            action={query
              ? <button type="button" className="btn-secondary" onClick={() => setQuery('')}>Clear search</button>
              : <button type="button" className="btn-primary" onClick={() => setForm({})} disabled={isFallback}>Add module</button>} />
        ) : (
          <GridTable cols={MODULE_COLS} label="Modules" heads={['Name', 'Status', 'Used by', '']}>
            {rows.map((m) => (
              <GridRow key={m.id} cols={MODULE_COLS} padY={10}>
                <span className="font-semibold">{m.name}</span>
                <span className={`badge ${m.status === 'archived' ? 'bg-chip-grey-bg text-chip-grey' : 'bg-chip-green-bg text-chip-green'}`}>
                  {m.status === 'archived' ? 'Archived' : 'Active'}
                </span>
                {usedBy(m)}
                <div className="flex gap-2 justify-end items-center">
                  {m.status !== 'archived' && (() => {
                    const i = visibleActive.findIndex((x) => x.id === m.id)
                    const arrow = 'w-7 h-7 rounded-md text-[11px] leading-none text-gray-500 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-30 disabled:hover:bg-transparent'
                    return (
                      <span className="flex gap-0.5 mr-1">
                        <button type="button" aria-label="Move up" title="Move up" className={arrow} disabled={i <= 0 || saveOrder.isPending} onClick={() => move(m, -1)}>▲</button>
                        <button type="button" aria-label="Move down" title="Move down" className={arrow} disabled={i >= visibleActive.length - 1 || saveOrder.isPending} onClick={() => move(m, 1)}>▼</button>
                      </span>
                    )
                  })()}
                  <button type="button" className="btn-secondary" onClick={() => setForm({ module: m })}>Rename</button>
                  {m.status === 'archived'
                    ? <button type="button" className="btn-secondary" onClick={() => restore(m)}>Restore</button>
                    : <button type="button" className="btn-secondary" onClick={() => setRemoving(m)}>Remove</button>}
                </div>
              </GridRow>
            ))}
          </GridTable>
        )}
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
