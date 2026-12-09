import { create } from 'zustand'

// UI-only state for the Notifications module.
// All notification data lives in React Query (useNotifications hooks). Filtering happens in lib/notificationsView.js.
export const useNotificationsStore = create((set) => ({
  // ── Filters ────────────────────────────────────────────────────────────────
  searchQuery:      '',
  categoryFilter:   'All',
  readFilter:       'All',   // 'All' | 'Unread' | 'Read'

  // ── Filter actions ─────────────────────────────────────────────────────────
  setSearchQuery:    (q) => set({ searchQuery: q }),
  setCategoryFilter: (c) => set({ categoryFilter: c }),
  setReadFilter:     (r) => set({ readFilter: r }),

  clearFilters: () =>
    set({ searchQuery: '', categoryFilter: 'All', readFilter: 'All' }),
}))
