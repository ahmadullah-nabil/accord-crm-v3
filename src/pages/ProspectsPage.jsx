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
import { Building2, RefreshCw, UserPlus, Upload, Plus, Trash2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useProspectsList, useProspectCategories, useDeleteProspect, useLinkProspect } from '../hooks/useProspects.js'
import { useProspectsStore } from '../stores/prospectsStore.js'
import { useAuthStore } from '../stores/authStore.js'
import { useActiveOrg } from '../hooks/useOrganizations.js'
import { isAdmin, isManager } from '../lib/permissions.js'
import { loadView, saveView, loadPageSize, savePageSize } from '../lib/prospectView.js'
import { PROSPECT_COLUMNS } from '../lib/prospectColumns.jsx'
import { useColumnPrefs } from '../hooks/useColumnPrefs.js'
import { emptyDecision } from '../lib/emptyState.js'
import { ProspectsToolbar }     from '../components/prospects/ProspectsToolbar.jsx'
import { ProspectsTable }       from '../components/prospects/ProspectsTable.jsx'
import { Pagination }           from '../components/prospects/Pagination.jsx'
import { ProspectFormModal }    from '../components/prospects/ProspectFormModal.jsx'
import { ConvertDialog }        from '../components/prospects/ConvertDialog.jsx'
import { LinkPickerDialog }     from '../components/prospects/LinkPickerDialog.jsx'
import { CategoriesModal }      from '../components/prospects/CategoriesModal.jsx'
import { ImportNotice } from '../components/ui/ImportNotice.jsx'
import { ImportProspectsModal } from '../components/prospects/ImportProspectsModal.jsx'
import { UnauthorizedState }    from '../components/ui/UnauthorizedState.jsx'
import { BulkDeleteDialog }     from '../components/ui/BulkDeleteDialog.jsx'
import { idsSource, filterSource, runBulkDelete, describeFilter } from '../lib/bulkDelete.js'
import { deleteProspectsChunk } from '../services/bulkDeleteService.js'
import { fetchAllProspects, fetchProspectIdsPage } from '../services/prospectsService.js'
import { prospectsToCsv } from '../lib/prospectImport.js'
import { downloadCsv } from '../lib/downloadCsv.js'
import { FormError }            from '../components/ui/FormKit.jsx'
import { useConfirm } from '../hooks/useConfirm.js'

const mainEl = () => document.querySelector('main')

export function ProspectsPage() {
  const ask = useConfirm()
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
  // step095/096: visible columns, per person AND company (shared hook).
  useColumnPrefs({ prefix: 'accord.prospects.columns', defs: PROSPECT_COLUMNS,
                   columns: useProspectsStore((s) => s.columns), setColumns: useProspectsStore.getState().setColumns })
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

  // step097: keep the selected rows that are still on the page (a refetch after a partial
  // bulk delete leaves the rows that failed selected); other rows drop out.
  useEffect(() => {
    setSelected((prev) => (prev.size === 0 ? prev : new Set(rows.filter((r) => prev.has(r.id)).map((r) => r.id))))
  }, [rows])
  // A page that no longer exists (rows deleted / filter narrowed) → last page.
  useEffect(() => {
    if (!isLoading && data && rows.length === 0 && total > 0 && page > 1) setPage(Math.ceil(total / pageSize))
  }, [isLoading, data, rows.length, total, page, pageSize, setPage])

  // ── step097: bulk delete (Admin only, same as the single delete) ───────────
  const qc = useQueryClient()
  const [delOpen, setDelOpen] = useState(false)
  const [allMatching, setAllMatching] = useState(false)
  const [bulkNote, setBulkNote] = useState('')
  useEffect(() => { setAllMatching(false) }, [searchQuery, categoryFilter, statusFilter, orgId])   // a new filter = a new question
  const canBulkDelete = isAdmin(user)
  const pageAllSelected = rows.length > 0 && selected.size === rows.length
  const bulkCount = allMatching ? total : selected.size
  const bulkFilters = { search: searchQuery.trim(), categoryIds: categoryFilter, status: statusFilter, sort: sortField, dir: sortDir }
  const bulkItems = rows.filter((r) => selected.has(r.id)).map((r) => ({ id: r.id, name: r.company }))
  const bulkPreview = (allMatching ? rows.map((r) => r.company) : bulkItems.map((i) => i.name))
  const runBulk = ({ onProgress }) => runBulkDelete({
    source: allMatching
      ? filterSource((limit, offset) => fetchProspectIdsPage(bulkFilters, limit, offset))
      : idsSource(bulkItems),
    deleteChunk: (ids) => deleteProspectsChunk(orgId, ids),
    total: bulkCount, onProgress,
  })
  const bulkFinished = (res) => {
    if (res.deleted.length) {
      qc.invalidateQueries({ queryKey: ['prospects', orgId] })
      qc.invalidateQueries({ queryKey: ['prospect-categories', orgId] })       // tab counts
      qc.invalidateQueries({ queryKey: ['dashboard'] }); qc.invalidateQueries({ queryKey: ['analytics'] })
    }
    if (res.failed.length === 0 && !res.stopped) {
      setSelected(new Set()); setAllMatching(false)
      setBulkNote(`Deleted ${res.deleted.length} ${res.deleted.length === 1 ? 'prospect' : 'prospects'}.`)
      setTimeout(() => setBulkNote(''), 4000)
    } else setAllMatching(false)                      // failed rows stay selected only on this page
  }
  const bulkExport = async () => {
    const list = allMatching ? await fetchAllProspects(bulkFilters) : rows.filter((r) => selected.has(r.id))
    downloadCsv(prospectsToCsv(list), `prospects-selected-${new Date().toISOString().slice(0, 10)}.csv`)
  }
  const filterWords = describeFilter({
    categoryNames: allCats.filter((c) => categoryFilter.includes(c.id)).map((c) => c.name),
    status: statusFilter, search: searchQuery,
  })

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
          <p className="text-sm text-gray-500 max-w-xs">Something went wrong while loading prospects. Check your connection and try again.</p>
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

  const onDelete = async (p) => {
    if (!(await ask({ title: `Delete prospect "${p.company}"?`, body: 'Its comments are deleted too.', confirmLabel: 'Delete prospect', cancelLabel: 'Keep prospect' }))) return
    setActionError('')
    deleteM.mutate(p.id, { onError: (e) => setActionError(e.message) })
  }
  const onUnlink = (p, kind) => {
    setActionError('')
    linkM.mutate({ id: p.id, ...(kind === 'client' ? { clientId: null } : { leadId: null }) }, { onError: (e) => setActionError(e.message) })
  }

  return (
    <>
      <div className="flex flex-col gap-4">
        <ProspectsToolbar total={total} onImport={() => setImportOpen(true)} onManage={() => setCategoriesOpen(true)} />
        <ImportNotice module="prospects" visible={total} hasFilters={hasFilters} onClear={clearFilters} />

        {actionError && <FormError>{actionError}</FormError>}

        {bulkNote && <p role="status" className="text-xs text-teal-700">{bulkNote}</p>}
        {(selected.size > 0 || allMatching) && (
          <div className="rounded-lg bg-teal-50 border border-teal-100 text-sm text-teal-700">
            <div className="flex items-center gap-2 px-3 py-1.5">
              <span className="font-medium tnum">{allMatching ? `All ${total.toLocaleString('en-US')} matching selected` : `${selected.size} selected`}</span>
              {!allMatching && (
                <button type="button" className="btn-secondary ml-auto" onClick={() => setConvertRows(selectedRows)}>
                  <UserPlus size={14} /> Convert {selected.size} to leads
                </button>
              )}
              {canBulkDelete && (
                <button type="button" onClick={() => setDelOpen(true)} aria-label={`Delete ${bulkCount} selected prospects`}
                        className={`${allMatching ? 'ml-auto ' : ''}inline-flex items-center gap-1.5 px-2 min-h-8 rounded-lg text-sm font-medium text-red-700 hover:bg-red-100`}>
                  <Trash2 size={14} aria-hidden="true" /> Delete
                </button>
              )}
              <button type="button" className="text-xs text-gray-500 hover:text-gray-900" onClick={() => { setSelected(new Set()); setAllMatching(false) }}>Clear selection</button>
            </div>
            {pageAllSelected && !allMatching && total > rows.length && (
              <p className="px-3 pb-1.5 text-xs" role="status">
                {selected.size} selected on this page.{' '}
                {canBulkDelete && <button type="button" className="font-medium underline" onClick={() => setAllMatching(true)}>Select all {total.toLocaleString('en-US')} matching this filter?</button>}
              </p>
            )}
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
            footer={!isLoading && total > 0 ? (
              <Pagination page={page} pageSize={pageSize} total={total} onPage={setPage} onPageSize={onPageSize} selectedCount={selected.size} />
            ) : null}
          />
        </div>

        <p className="text-ds-12.5 text-gray-500 m-0">
          Make lead copies the company and its comments into a new lead and keeps the prospect record.
        </p>
      </div>

      <BulkDeleteDialog
        open={delOpen} plural="prospects" count={bulkCount} names={bulkPreview} allMatching={allMatching}
        filterText={filterWords}
        alsoRemoved="Their comments are deleted too. Leads or clients created from these prospects are kept."
        exportFn={bulkExport} onRun={runBulk} onFinished={bulkFinished} onClose={() => setDelOpen(false)}
      />
      <ProspectFormModal />
      <ConvertDialog rows={convertRows} onClose={() => setConvertRows(null)} onDone={() => setSelected(new Set())} />
      <LinkPickerDialog target={linkTarget} onClose={() => setLinkTarget(null)} />
      <CategoriesModal open={categoriesOpen} onClose={() => setCategoriesOpen(false)} />
      <ImportProspectsModal open={importOpen} onClose={() => setImportOpen(false)} visibleCount={total} />
    </>
  )
}

export default ProspectsPage
