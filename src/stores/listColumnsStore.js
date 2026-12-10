// step117c. The visible-columns choice for Clients, Tasks and Meetings: { key: boolean }.
// The page's useColumnPrefs hook loads the per-person, per-company choice into it and saves
// changes back (same machinery as Leads and Prospects).
import { create } from 'zustand'
import { defaultColumns, toggleColumn } from '../lib/tableColumns.js'
import { CLIENT_COLUMNS, TASK_COLUMNS, MEETING_COLUMNS } from '../lib/listColumns.js'

const make = (defs) => create((set) => ({
  columns:      defaultColumns(defs),
  setColumns:   (map) => set({ columns: map }),
  toggleColumn: (key) => set((s) => ({ columns: toggleColumn(s.columns, key, defs) })),
  resetColumns: () => set({ columns: defaultColumns(defs) }),
}))

export const useClientColumnsStore  = make(CLIENT_COLUMNS)
export const useTaskColumnsStore    = make(TASK_COLUMNS)
export const useMeetingColumnsStore = make(MEETING_COLUMNS)
