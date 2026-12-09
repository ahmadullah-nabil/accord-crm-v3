import { create } from 'zustand'
import { LEAD_SOURCES } from '../lib/leadSources.js'
import { useAuthStore } from './authStore.js'
import {
  getLeads,
  insertLead,
  patchLead,
  patchLeadStage,
  removeLead,
} from '../services/leadsService.js'
import { logActivity, ACTIVITY_TYPES } from '../services/activityService.js'
import {
  notifyLeadAssignment,
  resolveNotificationRecipient,
} from '../services/notificationsService.js'
import { ownershipStamp, TEAM_MEMBER_NAMES } from '../lib/users.js'
import { queryClient } from '../lib/queryClient.js'

// ── Keeping React Query in step with this store ───────────────────────────────
//
// This store is its own cache: it holds `leads` and writes to Supabase itself,
// with no React Query involvement. But the Dashboard's Lead Overview reads the
// SAME data through React Query under ['leads', 'stage-facets'].
//
// Nothing connected the two, so a lead created, edited, re-staged or deleted
// here did not reach the Overview until its 30s staleTime expired. The counts
// were not wrong so much as quietly late, which is harder to notice and harder
// to trust.
//
// Invalidating the ['leads'] PREFIX covers every key nested under it — the
// facets key was deliberately namespaced that way for exactly this. New lead
// queries added later inherit the behaviour without touching this file.
//
// Called only AFTER Supabase confirms. Invalidating on an optimistic update
// would refetch the server's pre-mutation state and visibly undo the change.
function invalidateLeadQueries() {
  queryClient.invalidateQueries({ queryKey: ['leads'] })
}
import { todayLocal } from '../lib/dates.js'
import { matchesStatusFilter, statusOf, LEAD_STATUS_KEYS, statusChangeText, DEFAULT_STATUS_FILTER, effectiveStatusFilter } from '../lib/leadStatus.js'

// ─── Store ────────────────────────────────────────────────────────────────────
//
// Architecture note
// ─────────────────
// The Leads module uses Zustand as both UI state and server cache — unlike
// Contacts/Tasks/Meetings which use React Query for server state.
// This store preserves the identical public API the UI components depend on
// (leads array, addLead, updateLead, updateStage, deleteLead, getFilteredLeads,
// getSelectedLead, plus all filter/sort/UI state actions).
//
// Supabase integration is wired in the four mutating actions (addLead,
// updateLead, updateStage, deleteLead) and the new initialize() action.
// All operations are optimistic: state updates happen immediately so the UI
// feels instant, then the Supabase call is awaited. On failure, isLoading
// is cleared and a console error is logged (errors propagate to callers).

// step073 — a load that started before a company switch must not write the OLD
// company's rows into the store after it was reset. Every initialize() takes a
// ticket; a switch voids all outstanding tickets.
let loadSeq = 0
export function invalidatePendingLeadsLoad() { loadSeq += 1 }

export const useLeadsStore = create((set, get) => ({
  // ── Server state ───────────────────────────────────────────────────────────
  leads:     [],
  isLoading: false,
  error:     null,

  // ── Filter state ───────────────────────────────────────────────────────────
  searchQuery:    '',
  stageFilter:    'All',
  priorityFilter: 'All',
  sourceFilter:   'All',
  assigneeFilter: 'All',
  statusFilter:   DEFAULT_STATUS_FILTER,   // step105: starts on Active; 'All' is an explicit choice
  statusChosen:   false,                   // true once the person picks a status (or All)
  sortField:      'lastActivity',
  sortDir:        'desc',

  // ── UI state ───────────────────────────────────────────────────────────────
  viewMode:      'table',   // 'table' | 'kanban'
  selectedLeadId: null,
  detailPanelOpen: false,
  addModalOpen:    false,
  editModalOpen:   false,

  // ── Initialize — fetch all leads from Supabase ─────────────────────────────
  // Called once from LeadsPage on mount (after auth is confirmed).
  initialize: async () => {
    const { isAuthenticated } = useAuthStore.getState()
    if (!isAuthenticated) return

    const ticket = ++loadSeq
    set({ isLoading: true, error: null })
    try {
      const leads = await getLeads()
      if (ticket !== loadSeq) return          // superseded or voided by a company switch
      set({ leads, isLoading: false })
    } catch (err) {
      if (ticket !== loadSeq) return
      console.error('[leadsStore] initialize failed:', err)
      set({ isLoading: false, error: err.message ?? 'Failed to load leads.' })
    }
  },

  // step101: re-fetch after an import WITHOUT blanking the list: no loading flag, and a failed
  // fetch leaves the rows and the page exactly as they were. Resolves true when it reloaded.
  reloadQuiet: async () => {
    if (!useAuthStore.getState().isAuthenticated) return false
    const ticket = ++loadSeq
    try {
      const leads = await getLeads()
      if (ticket !== loadSeq) return false
      set({ leads })
      return true
    } catch { return false }
  },

  // ── Filter actions ─────────────────────────────────────────────────────────
  setSearchQuery:    (q) => set({ searchQuery: q }),
  setStageFilter:    (s) => set({ stageFilter: s }),
  setPriorityFilter: (p) => set({ priorityFilter: p }),
  setSourceFilter:   (s) => set({ sourceFilter: s }),
  setAssigneeFilter: (a) => set({ assigneeFilter: a }),
  setStatusFilter:   (s) => set({ statusFilter: s, statusChosen: true }),
  // step105: back to the untouched default (Active), e.g. the All / Mine tabs
  resetStatusFilter: () => set({ statusFilter: DEFAULT_STATUS_FILTER, statusChosen: false }),
  setViewMode:       (m) => set({ viewMode: m }),

  setSort: (field) =>
    set((s) => ({
      sortField: field,
      sortDir: s.sortField === field && s.sortDir === 'asc' ? 'desc' : 'asc',
    })),

  // ── Panel / modal actions ──────────────────────────────────────────────────
  openDetail:     (id) => set({ selectedLeadId: id, detailPanelOpen: true }),
  closeDetail:    ()   => set({ detailPanelOpen: false, selectedLeadId: null }),
  openAddModal:   ()   => set({ addModalOpen: true }),
  closeAddModal:  ()   => set({ addModalOpen: false }),
  openEditModal:  (id) => set({ editModalOpen: true, selectedLeadId: id }),
  closeEditModal: ()   => set({ editModalOpen: false }),

  clearFilters: () =>
    set({
      searchQuery:    '',
      stageFilter:    'All',
      priorityFilter: 'All',
      sourceFilter:   'All',
      assigneeFilter: 'All',
      statusFilter:   'All',   // "Clear filters" really clears: every status, chosen on purpose
      statusChosen:   true,
    }),

  // ── addLead ────────────────────────────────────────────────────────────────
  // Optimistic: close modal and prepend a placeholder immediately.
  // On Supabase success: replace the placeholder with the real row (with UUID).
  addLead: async (data) => {
    set({ addModalOpen: false })

    try {
      const authUser = useAuthStore.getState().user
      const { createdBy, ownerId } = ownershipStamp(authUser)

      const created = await insertLead({
        ...data,
        tags:      data.tags  || [],
        notes:     data.notes || '',
        createdBy,
        ownerId,
      })
      // Prepend the real row returned by Supabase (has the real UUID)
      set((s) => ({ leads: [created, ...s.leads] }))
      invalidateLeadQueries()

      // Fire-and-forget activity log — never blocks or rolls back on failure
      const actor = useAuthStore.getState().user?.name ?? 'Unknown'
      const actorId = useAuthStore.getState().user?.id ?? null
      logActivity({
        type:        ACTIVITY_TYPES.LEAD_CREATED,
        actor,
        actorId,
        action:      'created lead',
        subject:     created.company || created.name,
        detail:      `${created.name} · ${created.stage}`,
        entityType:  'lead',
        entityId:    created.id,
        entityLabel: created.name,
      })

      // Notify the assignee. Runs only after the Supabase insert resolved, so a
      // failed create can never produce a notification. Fire-and-forget: a
      // notification failure must not surface as a lead-creation failure.
      resolveNotificationRecipient(created.assignee, actorId)
        .then((recipientId) => {
          if (!recipientId) return          // unassigned, unknown, or self
          return notifyLeadAssignment({
            recipientId,
            actorName: actor,
            actorId,
            leadName:  created.company || created.name,
            leadId:    created.id,
          })
        })
        .catch((err) => console.warn('[leadsStore] lead assignment notify failed:', err?.message))
    } catch (err) {
      console.error('[leadsStore] addLead failed:', err)
      // Re-open the modal so the user can retry
      set({ addModalOpen: true, error: err.message ?? 'Failed to create lead.' })
    }
  },

  // ── updateLead ────────────────────────────────────────────────────────────
  // Optimistic: update in-place immediately, then persist to Supabase.
  updateLead: async (id, data) => {
    const today = todayLocal()

    // Captured BEFORE the optimistic write so the post-save comparison sees the
    // true previous assignee, not the one we just painted into local state.
    const previousAssignee = get().leads.find((l) => l.id === id)?.assignee ?? ''

    // Optimistic update — UI reflects change immediately
    set((s) => ({
      leads: s.leads.map((l) =>
        l.id === id ? { ...l, ...data, lastActivity: today } : l
      ),
      editModalOpen: false,
    }))

    try {
      const updated = await patchLead(id, data)
      // Replace the optimistic record with the Supabase-confirmed version
      set((s) => ({
        leads: s.leads.map((l) => (l.id === id ? updated : l)),
      }))
      invalidateLeadQueries()

      // Reassignment is the notifiable event. An edit that leaves the assignee
      // untouched (renaming the company, changing priority) notifies nobody.
      if (updated.assignee && updated.assignee !== previousAssignee) {
        const authUser = useAuthStore.getState().user
        const actorId  = authUser?.id   ?? null
        const actor    = authUser?.name ?? 'Unknown'

        resolveNotificationRecipient(updated.assignee, actorId)
          .then((recipientId) => {
            if (!recipientId) return
            return notifyLeadAssignment({
              recipientId,
              actorName: actor,
              actorId,
              leadName:  updated.company || updated.name,
              leadId:    updated.id,
            })
          })
          .catch((err) => console.warn('[leadsStore] lead reassignment notify failed:', err?.message))
      }
    } catch (err) {
      console.error('[leadsStore] updateLead failed:', err)
      // Reload to restore accurate state
      try {
        const leads = await getLeads()
        set({ leads, editModalOpen: true, error: err.message ?? 'Failed to update lead.' })
      } catch { /* ignore secondary failure */ }
    }
  },

  // ── updateStage ───────────────────────────────────────────────────────────
  // Called from the inline stage dropdown and kanban drag-drop.
  // Optimistic: update in-place, then persist.
  updateStage: async (id, stage) => {
    const today = todayLocal()

    // Optimistic
    set((s) => ({
      leads: s.leads.map((l) =>
        l.id === id ? { ...l, stage, lastActivity: today } : l
      ),
    }))

    try {
      const updated = await patchLeadStage(id, stage)
      set((s) => ({
        leads: s.leads.map((l) => (l.id === id ? updated : l)),
      }))
      // Stage IS the facet the Lead Overview counts by, so this is the mutation
      // whose staleness was most visible.
      invalidateLeadQueries()

      // Fire-and-forget activity log
      const actor = useAuthStore.getState().user?.name ?? 'Unknown'
      const actorId = useAuthStore.getState().user?.id ?? null
      logActivity({
        type:        ACTIVITY_TYPES.LEAD_STAGE_CHANGED,
        actor,
        actorId,
        action:      `moved to ${stage}`,
        subject:     updated.company || updated.name,
        detail:      `${updated.name} · stage: ${stage}`,
        entityType:  'lead',
        entityId:    id,
        entityLabel: updated.name,
      })
    } catch (err) {
      console.error('[leadsStore] updateStage failed:', err)
      // Reload to restore the actual stage from DB
      try {
        const leads = await getLeads()
        set({ leads })
      } catch { /* ignore */ }
    }
  },

  // ── setLeadStatus (step099) ──────────────────────────────────────────────
  // One-click status change from the lead page. Goes through patchLead (the same
  // update path as the edit form) and logs "Status changed from X to Y" to the
  // activity history. Optimistic; reloads on failure.
  setLeadStatus: async (id, status, extra = {}) => {
    const prev = get().leads.find((l) => l.id === id)
    if (!prev || statusOf(prev) === status) return
    const from = statusOf(prev)
    set((s) => ({ leads: s.leads.map((l) => (l.id === id ? { ...l, status } : l)) }))
    try {
      const updated = await patchLead(id, { status, ...extra })   // extra: lostReason / lostReasonNote
      set((s) => ({ leads: s.leads.map((l) => (l.id === id ? updated : l)) }))
      invalidateLeadQueries()
      const u = useAuthStore.getState().user
      logActivity({
        type:        ACTIVITY_TYPES.LEAD_UPDATED,
        actor:       u?.name ?? 'Unknown',
        actorId:     u?.id ?? null,
        action:      statusChangeText(from, status),
        subject:     updated.company || updated.name,
        detail:      '',
        entityType:  'lead',
        entityId:    id,
        entityLabel: updated.name,
      }).then(() => queryClient.invalidateQueries({ queryKey: ['timeline'] }))   // History shows the new line
    } catch (err) {
      console.error('[leadsStore] setLeadStatus failed:', err)
      try { set({ leads: await getLeads(), error: err.message ?? 'Failed to change status.' }) } catch { /* ignore */ }
    }
  },

  // ── deleteLead ────────────────────────────────────────────────────────────
  // Optimistic: remove immediately, then delete from Supabase.
  deleteLead: async (id) => {
    // Snapshot for rollback
    const previous = get().leads

    // Optimistic removal + close detail panel if it was open for this lead
    set((s) => ({
      leads: s.leads.filter((l) => l.id !== id),
      detailPanelOpen: s.selectedLeadId === id ? false : s.detailPanelOpen,
      selectedLeadId:  s.selectedLeadId === id ? null  : s.selectedLeadId,
    }))

    try {
      await removeLead(id)
      invalidateLeadQueries()
      return { ok: true }
    } catch (err) {
      console.error('[leadsStore] deleteLead failed:', err)
      // Roll back — restore the snapshot. step100: and SAY why (it used to fail silently).
      set({ leads: previous })
      return { ok: false, message: err?.message || 'The lead could not be deleted.' }
    }
  },

  // ── Derived: filtered + sorted leads ──────────────────────────────────────
  // Pure selector — reads from the store, returns a derived array.
  getFilteredLeads: () => {
    const {
      leads, searchQuery, stageFilter, priorityFilter,
      sourceFilter, assigneeFilter, statusFilter, statusChosen, sortField, sortDir,
    } = get()
    const statusNow = effectiveStatusFilter(statusFilter, statusChosen, searchQuery)

    let result = leads.filter((l) => {
      const q = searchQuery.toLowerCase()
      if (q && !l.name.toLowerCase().includes(q) &&
          !l.company.toLowerCase().includes(q) &&
          !(l.email || '').toLowerCase().includes(q)) return false
      if (stageFilter    !== 'All' && l.stage    !== stageFilter)    return false
      if (priorityFilter !== 'All' && l.priority !== priorityFilter) return false
      if (sourceFilter   !== 'All' && l.source   !== sourceFilter)   return false
      if (assigneeFilter !== 'All' && l.assignee !== assigneeFilter) return false
      if (!matchesStatusFilter(l, statusNow)) return false
      return true
    })

    result.sort((a, b) => {
      let av = a[sortField] ?? ''
      let bv = b[sortField] ?? ''
      // step099: sort statuses in their defined order, not alphabetically.
      if (sortField === 'status') { av = LEAD_STATUS_KEYS.indexOf(statusOf(a)); bv = LEAD_STATUS_KEYS.indexOf(statusOf(b)) }
      if (sortField === 'value' || sortField === 'otc' || sortField === 'headcount') { av = Number(av) || 0; bv = Number(bv) || 0 }
      // step075: 'recurring' is not a field. Sort on the annualised recurring fee
      // (AMC as is, MMC × 12) so monthly and annual leads are comparable.
      if (sortField === 'recurring') {
        const ann = (l) => (l.recurringType === 'amc' ? Number(l.amc) || 0 : 12 * (Number(l.mmc) || 0))
        av = ann(a); bv = ann(b)
      }
      if (av < bv) return sortDir === 'asc' ? -1 : 1
      if (av > bv) return sortDir === 'asc' ? 1  : -1
      return 0
    })

    return result
  },

  getSelectedLead: () => {
    const { leads, selectedLeadId } = get()
    return leads.find((l) => l.id === selectedLeadId) || null
  },
}))

// ─── Domain Constants ─────────────────────────────────────────────────────────
// Kept here so all components can import from a single location.

export const STAGES     = ['New', 'Contacted', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']
export const PRIORITIES = ['High', 'Medium', 'Low']
export const SOURCES    = LEAD_SOURCES   // step076: Web Search / Social Media / Outreach / Recommendation / Tender / Other
// Derived from the central team registry in lib/users.js
export const ASSIGNEES  = TEAM_MEMBER_NAMES

export const STAGE_COLORS = {
  New:         { badge: 'New',         bg: 'bg-blue-500',    light: 'bg-blue-50 text-blue-700'       },
  Contacted:   { badge: 'Contacted',   bg: 'bg-indigo-500',  light: 'bg-indigo-50 text-indigo-700'   },
  Qualified:   { badge: 'Qualified',   bg: 'bg-teal-500',    light: 'bg-teal-50 text-teal-700'       },
  Proposal:    { badge: 'Proposal',    bg: 'bg-amber-500',   light: 'bg-amber-50 text-amber-700'     },
  Negotiation: { badge: 'Negotiation', bg: 'bg-orange-500',  light: 'bg-orange-50 text-orange-700'   },
  Won:         { badge: 'Won',         bg: 'bg-emerald-500', light: 'bg-emerald-50 text-emerald-700' },
  Lost:        { badge: 'Lost',        bg: 'bg-red-500',     light: 'bg-red-50 text-red-700'         },
}

export const PRIORITY_COLORS = {
  High:   'bg-red-50 text-red-700',
  Medium: 'bg-amber-50 text-amber-700',
  Low:    'bg-gray-100 text-gray-600',
}

// step105: a sign-out forgets the status choice, so the next sign-in starts on Active again.
useAuthStore.subscribe((s, prev) => {
  if (prev.isAuthenticated && !s.isAuthenticated) useLeadsStore.getState().resetStatusFilter()
})
