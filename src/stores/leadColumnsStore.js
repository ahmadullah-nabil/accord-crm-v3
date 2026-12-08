// step096. Which Leads columns are visible: { key: boolean }. A separate tiny store
// (not leadsStore) because lib/leadColumns.jsx imports leadsStore for PRIORITY_COLORS —
// putting it in leadsStore would be a circular import. The page's useColumnPrefs hook
// loads the per-user, per-company choice into it and saves changes back.
import { create } from 'zustand'
import { LEAD_COLUMNS } from '../lib/leadColumns.jsx'
import { defaultColumns, toggleColumn } from '../lib/tableColumns.js'

export const useLeadColumnsStore = create((set) => ({
  columns:      defaultColumns(LEAD_COLUMNS),
  setColumns:   (map) => set({ columns: map }),
  toggleColumn: (key) => set((s) => ({ columns: toggleColumn(s.columns, key, LEAD_COLUMNS) })),
  resetColumns: () => set({ columns: defaultColumns(LEAD_COLUMNS) }),
}))
