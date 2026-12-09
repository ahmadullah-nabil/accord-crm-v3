import { create } from 'zustand'
import { isTaskOverdue } from '../lib/dates.js'

// UI-only state for the Tasks module.
// All server/data state lives in React Query (useTasks / useTask hooks).
export const useTasksStore = create((set, get) => ({
  // ── Filters ────────────────────────────────────────────────────────────────
  searchQuery:    '',
  statusFilter:   'All',
  priorityFilter: 'All',
  assigneeFilter: 'All',
  relatedFilter:  'All',      // 'All' | a related type (Lead, Meeting, …) | 'None'
  sortField:      'dueDate',
  sortDir:        'asc',

  // ── UI state ───────────────────────────────────────────────────────────────
  selectedTaskId:  null,
  detailPanelOpen: false,
  addModalOpen:    false,
  editModalOpen:   false,

  // ── Prefill: set when opening the add modal from another module ────────────
  // TaskFormModal reads this when it resets for a new task (!isEdit).
  // Cleared by closeAddModal().
  prefillData: null,

  // ── Filter actions ─────────────────────────────────────────────────────────
  setSearchQuery:    (q) => set({ searchQuery: q }),
  setStatusFilter:   (s) => set({ statusFilter: s }),
  setPriorityFilter: (p) => set({ priorityFilter: p }),
  setAssigneeFilter: (a) => set({ assigneeFilter: a }),
  setRelatedFilter:  (r) => set({ relatedFilter: r }),

  setSort: (field) =>
    set((s) => ({
      sortField: field,
      sortDir: s.sortField === field && s.sortDir === 'asc' ? 'desc' : 'asc',
    })),

  clearFilters: () =>
    set({
      searchQuery:    '',
      statusFilter:   'All',
      priorityFilter: 'All',
      assigneeFilter: 'All',
      relatedFilter:  'All',
    }),

  // ── Panel / modal actions ──────────────────────────────────────────────────
  openDetail:     (id) => set({ selectedTaskId: id, detailPanelOpen: true }),
  closeDetail:    ()   => set({ detailPanelOpen: false, selectedTaskId: null }),

  openAddModal:   ()     => set({ addModalOpen: true,  prefillData: null }),
  closeAddModal:  ()     => set({ addModalOpen: false, prefillData: null }),

  openEditModal:  (id) => set({ editModalOpen: true, selectedTaskId: id }),
  closeEditModal: ()   => set({ editModalOpen: false }),

  // ── openAddModalWithPrefill ────────────────────────────────────────────────
  // Opens the "Create Follow-up Task" modal pre-populated with data from
  // another module (e.g. a Meeting). TaskFormModal reads prefillData in its
  // useEffect when it resets for a new task.
  //
  // Usage:
  //   useTasksStore.getState().openAddModalWithPrefill({
  //     relatedType:  'Meeting',
  //     relatedId:    meeting.id,
  //     relatedLabel: meeting.title,
  //     title:        `Follow-up: ${meeting.title}`,
  //     dueDate:      nextWeekDateString,
  //     assignee:     meeting.organizer,
  //   })
  openAddModalWithPrefill: (data) =>
    set({ addModalOpen: true, prefillData: data }),

  // ── Client-side filter + sort (applied over React Query data) ─────────────
  applyFilters: (tasks = []) => {
    const {
      searchQuery, statusFilter, priorityFilter, assigneeFilter, relatedFilter, sortField, sortDir,
    } = get()

    let result = tasks.filter((t) => {
      const q = searchQuery.toLowerCase()
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !(t.relatedLabel || '').toLowerCase().includes(q) &&
        !(t.assignee || '').toLowerCase().includes(q) &&
        !(t.description || '').toLowerCase().includes(q)
      ) return false
      if (statusFilter === 'Overdue') {
        // 'Overdue' is not a stored status — nothing writes it. Comparing
        // t.status against it matched nothing and the quick tab returned an
        // empty list. Derive it instead; the other statuses stay a plain
        // equality check because they ARE stored.
        if (!isTaskOverdue(t)) return false
      } else if (statusFilter !== 'All' && t.status !== statusFilter) return false
      if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false
      if (assigneeFilter !== 'All' && t.assignee !== assigneeFilter) return false
      if (relatedFilter !== 'All') {
        const type = t.relatedType && t.relatedType !== 'None' && t.relatedId ? t.relatedType : 'None'
        if (type !== relatedFilter) return false
      }
      return true
    })

    result.sort((a, b) => {
      let av = a[sortField] ?? ''
      let bv = b[sortField] ?? ''
      // Null dates sort to end
      if (sortField === 'dueDate') {
        if (!av) return 1
        if (!bv) return -1
      }
      if (av < bv) return sortDir === 'asc' ? -1 : 1
      if (av > bv) return sortDir === 'asc' ? 1  : -1
      return 0
    })

    return result
  },
}))
