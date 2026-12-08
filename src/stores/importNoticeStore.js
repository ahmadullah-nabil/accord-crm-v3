// step101. What the last successful import did, so the page can say "N imported. Some are hidden
// by your filters". `ready` turns true once the list has reloaded (before that the visible count
// is not final). Cleared by "Clear filters", dismiss, or the next import.
import { create } from 'zustand'

export const useImportNoticeStore = create((set) => ({
  notice: null,   // { module, imported, visibleBefore, ready }
  begin: (module, imported, visibleBefore) => set({ notice: { module, imported, visibleBefore, ready: false } }),
  ready: () => set((s) => (s.notice ? { notice: { ...s.notice, ready: true } } : s)),
  clear: () => set({ notice: null }),
}))
