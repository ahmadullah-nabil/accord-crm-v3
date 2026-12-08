// ─── ProspectsPage ────────────────────────────────────────────────────────────
// step087 / step089. Categorised prospect lists — companies you MIGHT sell to. A
// row opens the prospect page (/prospects/:id: details + comment history); a
// prospect becomes a lead with one click (Convert), and the list says when the
// company is already a lead or a client.
//
// Server-driven: one page (50) at a time from prospects_with_status(); search,
// category, status, sort and paging all run in the database, so it stays quick
// with thousands of rows.
//
// COMING BACK FROM A PROSPECT: filters, search, sort and page live in
// prospectsStore (kept while the app runs); category / status / sort are also
// remembered per company in localStorage (lib/prospectView.js). The list's scroll
// position is saved on the way out and restored once the rows are back.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Building2, RefreshCw, UserPlus, Upload, Plus } from 'lucide-react'
import { useProspectsList, useProspectCategories, useDeleteProspect, useLinkProspect } from '../hooks/useProspects.js'
import { useProspectsStore } from '../stores/prospectsStore.js'
import { useAuthStore } from '../stores/authStore.js'
import { useActiveOrg } from '../hooks/useOrganizations.js'
import { isAdmin, isManager } from '../lib/permissions.js'
import { loadView, saveView, loadPageSize, savePageSize } from '../lib/prospectView.js'
import { loadColumns, saveColumns } from '../lib/prospectColumns.jsx'
import { emptyDecision } from '../lib/emptyState.js'
import { ProspectsToolbar }     from '../components/prospects/ProspectsToolbar.jsx'
import { ProspectsTable }       from '../components/prospects/ProspectsTable.jsx'
import { Pagination }           from '../components/prospects/Pagination.jsx'
import { ProspectFormModal }    from '../components/prospects/ProspectFormModal.jsx'
import { ConvertDialog }        from '../components/prospects/ConvertDialog.jsx'
import { LinkPickerDialog }     from '../components/prospects/LinkPickerDialog.jsx'
import { CategoriesModal }      from '../components/prospects/CategoriesModal.jsx'
import { ImportProspectsModal } from '../components/prospects/ImportProspectsModal.jsx'
import { UnauthorizedState }    from '../components/ui/UnauthorizedState.jsx'
import { FormError }            from '../components/ui/FormKit.jsx'

const mainEl = () => document.querySelector('main')

export function ProspectsPage() {
  const { sortField, sortDir, page, pageSize, setPage, openAddModal, openEditModal,
          searchQuery, categoryFilter, statusFilter, clearFilters, highlightId, setHighlight,
          setCategoryFilter, setPageSize } = useProspectsStore()
  const user = useAuthStore((s) => s.user)
  const { orgId } = useActiveOrg()
  const { all: allCats, isLoading: catsLoading } = useProspectCategories()
  const { data, isLoading, isError, error, refetch, isFetching } = useProspectsList()
  const deleteM = useDeleteProspect()
  const linkM = useLinkProspect()

  const rows = useMemo(() => data?.rows ?? [], [data])
  const total = data?.total ?? 0

  const [selected, setSelected] = useState(() => new Set())
  const [convertRows, setConvertRows] = useState(null)
  const [linkTarget, setLinkTarget] = useState(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [actionError, setActionError] = useState('')

  // ── remembered view (category / status / sort, per company) ───────────────
  const [hydrated, setHydrated] = useState(false)
  const [colsLoadedFor, setColsLoadedFor] = useState(null)
  const columns = useProspectsStore((s) => s.columns)
  useEffect(() => {
    // Save only after THIS user+company's choice has been loaded (never the previous company's).
    if (!orgId || colsLoadedFor !== `${user?.id}:${orgId}`) return
    saveColumns(window.localStorage, user?.id, orgId, columns)
  }, [columns, orgId, user?.id, colsLoadedFor])
  useLayoutEffect(() => {
    if (!orgId) return
    // Category ids are validated once the categories have loaded (below).
    const v = loadView(window.localStorage, orgId, null)
    useProspectsStore.setState({
      ...(v.statusFilter ? { statusFilter: v.statusFilter } : {}),
      ...(v.sortField ? { sortField: v.sortField, sortDir: v.sortDir } : {}),
      ...(v.categoryFilter ? { categoryFilter: v.categoryFilter } : {}),
    })
    // step092: rows per page is the PERSON's choice (not the company's).
    const size = loadPageSize(window.localStorage, user?.id)
    if (size !== useProspectsStore.getState().pageSize) useProspectsStore.setState({ pageSize: size })
    // step095: visible columns, per person AND company.
    useProspectsStore.setState({ columns: loadColumns(window.localStorage, user?.id, orgId) })
    setColsLoadedFor(`${user?.id}:${orgId}`)
    setHydrated(true)
  }, [orgId, user?.id])
  const onPageSize = (n) => { setPageSize(n); savePageSize(window.localStorage, user?.id, n) }
  useEffect(() => {
    if (catsLoading || categoryFilter.length === 0) return
    if (!allCats.some((c) => c.id === categoryFilter[0])) setCategoryFilter([])   // category was removed
  }, [catsLoading, allCats, categoryFilter, setCategoryFilter])
  useEffect(() => {
    if (!hydrated || !orgId) return
    saveView(window.localStorage, orgId, { categoryFilter, statusFilter, sortField, sortDir })
  }, [hydrated, orgId, categoryFilter, statusFilter, sortField, sortDir])

  // ── scroll position: saved while here, restored once rows are back ─────────
  const scrollRef = useRef(useProspectsStore.getState().listScroll)
  const restored = useRef(false)
  useEffect(() => {
    const m = mainEl()
    if (!m) return undefined
    const onScroll = () => { scrollRef.current = m.scrollTop }
    m.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      m.removeEventListener('scroll', onScroll)
      useProspectsStore.getState().setListScroll(scrollRef.current)
    }
  }, [])
  useLayoutEffect(() => {
    if (restored.current || isLoading || !data) return
    restored.current = true
    const m = mainEl()
    if (m && scrollRef.current > 0) m.scrollTop = scrollRef.current
  }, [isLoading, data])

  // The "just added" highlight fades after a moment.
  useEffect(() => {
    if (!highlightId) return undefined
    const t = setTimeout(() => setHighlight(null), 2500)
    return () => clearTimeout(t)
  }, [highlightId, setHighlight])

  useEffect(() => { setSelected(new Set()) }, [rows])
  // A page that no longer exists (rows deleted / filter narrowed) → last page.
  useEffect(() => {
    if (!isLoading && data && rows.length === 0 && total > 0 && page > 1) setPage(Math.ceil(total / pageSize))
  }, [isLoading, data, rows.length, total, page, pageSize, setPage])

  const hasFilters = Boolean(searchQuery) || categoryFilter.length > 0 || statusFilter !== 'All'
  const selectedRows = rows.filter((r) => selected.has(r.id))

  if (isError) {
    if (error?.isUnauthorized) return <UnauthorizedState message={error.message} onRetry={refetch} />
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-3">
        <div className="w-10 h-10 bg-red-500/10 rounded-lg flex items-center justify-center">
          <Building2 size={18} className="text-red-500" />
        </div>
        <div>
          <p className="text-sm font-medium text-gray-900 mb-0.5">Could not load prospects</p>
          <p className="text-xs text-gray-500 max-w-xs">{error?.message ?? 'Something went wrong. Try again.'}</p>
        </div>
        <button onClick={() => refetch()} className="btn-secondary"><RefreshCw size={13} /> Try again</button>
      </div>
    )
  }

  // step091: same decision as every other list (lib/emptyState.js).
  const dec = emptyDecision({ noun: 'prospects', hasFilters, canAdd: true, canImport: isManager(user) })
  const empty = dec.kind === 'filtered'
    ? { icon: Building2, title: dec.title,
        action: <button className="btn-secondary" onClick={clearFilters}>Clear filters</button> }
    : { icon: Building2, title: dec.title,
        action: (
          <div className="flex gap-2">
            {dec.import && <button className="btn-secondary" onClick={() => setImportOpen(true)}><Upload size={14} /> Import</button>}
            <button className="btn-primary" onClick={openAddModal}><Plus size={14} /> Add prospect</button>
          </div>
        ) }

  const onDelete = (p) => {
    if (!window.confirm(`Delete prospect "${p.company}"? Its comments are deleted too.`)) return
    setActionError('')
    deleteM.mutate(p.id, { onError: (e) => setActionError(e.message) })
  }
  const onUnlink = (p, kind) => {
    setActionError('')
    linkM.mutate({ id: p.id, ...(kind === 'client' ? { clientId: null } : { leadId: null }) }, { onError: (e) => setActionError(e.message) })
  }

  return (
    <>
      <div className="space-y-2">
        <ProspectsToolbar total={total} onImport={() => setImportOpen(true)} onManage={() => setCategoriesOpen(true)} />

        {actionError && <FormError>{actionError}</FormError>}

        {selected.size > 0 && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-100 text-sm text-teal-700">
            <span className="font-medium">{selected.size} selected</span>
            <button type="button" className="btn-secondary ml-auto" onClick={() => setConvertRows(selectedRows)}>
              <UserPlus size={14} /> Convert {selected.size} to leads
            </button>
            <button type="button" className="text-xs text-gray-500 hover:text-gray-900" onClick={() => setSelected(new Set())}>Clear</button>
          </div>
        )}

        <div className={isFetching && !isLoading ? 'opacity-70 transition-opacity' : ''}>
          <ProspectsTable
            rows={rows}
            isLoading={isLoading}
            onEdit={openEditModal}
            onConvert={setConvertRows}
            onLink={(prospect, kind) => setLinkTarget({ prospect, kind })}
            onUnlink={onUnlink}
            onDelete={onDelete}
            canDelete={isAdmin(user)}
            selected={selected}
            onSelectedChange={setSelected}
            highlightId={highlightId}
            empty={empty}
          />
        </div>

        {!isLoading && total > 0 && (
          <Pagination page={page} pageSize={pageSize} total={total} onPage={setPage} onPageSize={onPageSize} selectedCount={selected.size} />
        )}
      </div>

      <ProspectFormModal />
      <ConvertDialog rows={convertRows} onClose={() => setConvertRows(null)} onDone={() => setSelected(new Set())} />
      <LinkPickerDialog target={linkTarget} onClose={() => setLinkTarget(null)} />
      <CategoriesModal open={categoriesOpen} onClose={() => setCategoriesOpen(false)} />
      <ImportProspectsModal open={importOpen} onClose={() => setImportOpen(false)} />
    </>
  )
}

export default ProspectsPage
