// ─── ProspectsToolbar ─────────────────────────────────────────────────────────
// step089. One ViewHeader row: search (debounced, server-side), Status filter
// (All · Untouched · Lead · Client), Sort (Last activity · Company A–Z · Newest),
// Import / Export / Manage categories, and ONE "Add prospect" button. The
// category strip sits under it (CategoryTabs). Search text is local until the
// debounce fires, so typing never refetches per keystroke.
import React, { useEffect, useState } from 'react'
import { Plus, Upload, Download, Tags } from 'lucide-react'
import { useProspectsStore } from '../../stores/prospectsStore.js'
import { useProspectCategories, useCategoryUsage, useProspectFilters } from '../../hooks/useProspects.js'
import { fetchAllProspects } from '../../services/prospectsService.js'
import { prospectsToCsv } from '../../lib/prospectImport.js'
import { downloadCsv } from '../../lib/downloadCsv.js'
import { PROSPECT_STATUSES, SORT_OPTIONS } from '../../lib/prospectsData.js'
import { useAuthStore } from '../../stores/authStore.js'
import { isAdmin, isManager } from '../../lib/permissions.js'
import { ViewHeader } from '../ui/ViewHeader.jsx'
import { CategoryTabs } from './CategoryTabs.jsx'
import { ColumnsMenu } from '../ui/ColumnsMenu.jsx'
import { PROSPECT_COLUMNS } from '../../lib/prospectColumns.jsx'

export function ProspectsToolbar({ total, onImport, onManage }) {
  const { searchQuery, setSearchQuery, categoryFilter, setCategoryFilter, statusFilter, setStatusFilter,
          sortField, sortDir, setSort, clearFilters, openAddModal,
          columns, toggleColumn, resetColumns } = useProspectsStore()
  const { active } = useProspectCategories()
  const { data: usage } = useCategoryUsage()
  const filters = useProspectFilters()
  const user = useAuthStore((s) => s.user)

  const [text, setText] = useState(searchQuery)
  useEffect(() => { setText(searchQuery) }, [searchQuery])
  useEffect(() => {
    if (text === searchQuery) return undefined
    const t = setTimeout(() => setSearchQuery(text), 350)
    return () => clearTimeout(t)
  }, [text, searchQuery, setSearchQuery])

  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const doExport = async () => {
    setExporting(true); setExportError('')
    try {
      const rows = await fetchAllProspects({
        search: filters.search, categoryIds: filters.categoryIds, status: filters.status,
        sort: filters.sort, dir: filters.dir,
      })
      downloadCsv(prospectsToCsv(rows), `prospects-${new Date().toISOString().slice(0, 10)}.csv`)
    } catch (e) {
      setExportError(e.message || 'Export failed')
    } finally { setExporting(false) }
  }

  const hasFilters = Boolean(searchQuery) || categoryFilter.length > 0 || statusFilter !== 'All'
  const sortValue = `${sortField}:${sortDir}`
  const sortKnown = SORT_OPTIONS.some((o) => `${o.key}:${o.dir}` === sortValue)

  return (
    <>
      <ViewHeader
        title="Prospects"
        count={total}
        search={{ value: text, onChange: setText, placeholder: 'Search prospects' }}
        filters={[{ label: 'Status', value: statusFilter, onChange: setStatusFilter, options: PROSPECT_STATUSES }]}
        hasFilters={hasFilters}
        optionsSlot={<ColumnsMenu defs={PROSPECT_COLUMNS} columns={columns} onToggle={toggleColumn} onReset={resetColumns} />}
        onClearFilters={() => { setText(''); clearFilters() }}
        actions={
          <>
            <select value={sortKnown ? sortValue : ''} aria-label="Sort"
                    onChange={(e) => { const [k, d] = e.target.value.split(':'); setSort(k, d) }}
                    className="text-sm rounded-lg px-2 min-h-9 border outline-none cursor-pointer bg-white border-gray-200 text-gray-600 hover:border-gray-300 transition-colors duration-120">
              {!sortKnown && <option value="" disabled>Sort</option>}
              {SORT_OPTIONS.map((o) => <option key={o.key} value={`${o.key}:${o.dir}`}>{o.label}</option>)}
            </select>
            {isManager(user) && (
              <button onClick={onImport} className="btn-secondary" title="Import prospects from CSV">
                <Upload size={14} /> Import
              </button>
            )}
            <button onClick={doExport} disabled={exporting} className="btn-secondary" title="Export the current filtered result as CSV">
              <Download size={14} /> {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
            {isAdmin(user) && (
              <button onClick={onManage} className="btn-secondary" title="Add, rename, archive or reorder categories">
                <Tags size={14} /> Manage categories
              </button>
            )}
            <button onClick={openAddModal} className="btn-primary">
              <Plus size={14} /> Add prospect
            </button>
          </>
        }
      />
      <CategoryTabs categories={active} usage={usage} value={categoryFilter} onChange={setCategoryFilter} />
      {exportError && <p role="alert" className="text-xs text-red-600">{exportError}</p>}
    </>
  )
}

export default ProspectsToolbar
