// ─── Prospects UI Store ───────────────────────────────────────────────────────
// step087. UI state only (filters, page, sort, dialogs). The rows live in React
// Query (hooks/useProspects.js); they are fetched one page at a time, so there is
// no client-side filtering here. Reset on a company switch (workspaceStore).
import { create } from 'zustand'
import { DEFAULT_SORT, PAGE_SIZE } from '../lib/prospectsData.js'
import { defaultColumns, toggleColumn } from '../lib/prospectColumns.jsx'

export const useProspectsStore = create((set) => ({
  searchQuery:    '',
  categoryFilter: [],          // category ids
  statusFilter:   'All',       // All | Prospect | Lead | Client
  sortField:      DEFAULT_SORT.key,   // step092: first visit = Needs attention
  sortDir:        DEFAULT_SORT.dir,
  page:           1,
  pageSize:       PAGE_SIZE,
  columns:        defaultColumns(),   // step095: { key: boolean }; loaded per user + company by the page

  formOpen:   false,
  editing:    null,            // a prospect row, or null = new
  highlightId: null,           // the row just added (list highlights it briefly)
  listScroll: 0,               // scrollTop of the list, kept while a prospect is open
  openMore:   false,           // open the form with "More details" expanded

  setSearchQuery:    (q) => set({ searchQuery: q, page: 1 }),
  setCategoryFilter: (ids) => set({ categoryFilter: ids, page: 1 }),
  setStatusFilter:   (v) => set({ statusFilter: v, page: 1 }),
  setSort: (field, dir) => set({ sortField: field, sortDir: dir, page: 1 }),
  toggleColumn: (key) => set((s) => ({ columns: toggleColumn(s.columns, key) })),
  setColumns: (map) => set({ columns: map }),
  resetColumns: () => set({ columns: defaultColumns() }),
  setPage: (n) => set({ page: Math.max(1, n) }),
  setPageSize: (n) => set({ pageSize: n, page: 1 }),
  clearFilters: () => set({ searchQuery: '', categoryFilter: [], statusFilter: 'All', page: 1 }),

  setHighlight:  (id)  => set({ highlightId: id }),
  setListScroll: (n)   => set({ listScroll: n }),

  openAddModal:  ()    => set({ formOpen: true, editing: null, openMore: false }),
  openEditModal: (row, more = false) => set({ formOpen: true, editing: row, openMore: more }),
  closeForm:     ()    => set({ formOpen: false, editing: null, openMore: false }),
}))
