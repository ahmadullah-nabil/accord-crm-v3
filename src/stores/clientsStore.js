// ─── Clients UI Store ─────────────────────────────────────────────────────────
// step071. UI-only state — all server data lives in React Query (useClients).
// Same split as opportunitiesStore.
import { create } from 'zustand'
import { matchesBilling } from '../lib/clientBilling.js'
import { monthlyAmount } from '../lib/clientPricing.js'
import { reviewDueWithin } from '../lib/commercialTerms.js'
import { todayLocal } from '../lib/dates.js'
import { isOffboarded, effectiveContractEnd, endingSoonRow } from '../lib/clientOffboarding.js'

const text = (v) => (typeof v === 'string' ? v.toLowerCase() : '')

/** Sort value per column. null = "no value": sorted LAST in both directions. */
function sortValue(c, field) {
  switch (field) {
    case 'monthly':      return c.termsMonthly ?? monthlyAmount(c).amount
    case 'contractEnd':  return effectiveContractEnd(c) || null
    case 'headcount':    return c.headcount
    case 'signingDate':  return c.signingDate || null
    case 'priceReview':  return c.priceReviewDate || null
    case 'name':         return c.name ? c.name.toLowerCase() : null
    default: {
      const v = c[field]
      return typeof v === 'string' && v.trim() ? v.toLowerCase() : null
    }
  }
}

export const useClientsStore = create((set, get) => ({
  // Filters
  searchQuery:   '',
  statusFilter:  'All',
  groupFilter:   'All',
  pricingFilter: 'All',      // 'All' | 'per_employee' | 'fixed' | 'none'
  moduleFilter:  'All',
  paymentFilter: 'All',
  assigneeFilter:'All',
  billingFilter: 'All',      // step115: 'All' | '1' | '3' | '6' | '12' (billing frequency in months)
  reviewFilter:  'All',      // step109: 'All' | 'due90' (price review within 90 days)
  viewFilter:    'active',   // step117b: 'active' | 'ending' | 'offboarded' | 'all'  (design: clients-ending-soon)
  endingChip:    90,         // 30 | 60 | 90 days, used by the 'ending' view
  sortField:     'name',
  sortDir:       'asc',

  // UI state
  selectedClientId: null,
  detailPanelOpen:  false,
  addModalOpen:     false,
  editModalOpen:    false,

  setSearchQuery:    (q) => set({ searchQuery: q }),
  setStatusFilter:   (v) => set({ statusFilter: v }),
  setViewFilter:     (v) => set({ viewFilter: v }),
  setEndingChip:     (v) => set({ endingChip: v }),
  setGroupFilter:    (v) => set({ groupFilter: v }),
  setPricingFilter:  (v) => set({ pricingFilter: v }),
  setModuleFilter:   (v) => set({ moduleFilter: v }),
  setPaymentFilter:  (v) => set({ paymentFilter: v }),
  setAssigneeFilter: (v) => set({ assigneeFilter: v }),
  setReviewFilter:   (v) => set({ reviewFilter: v }),
  setBillingFilter:  (v) => set({ billingFilter: v }),
  setSort: (field) =>
    set((s) => ({
      sortField: field,
      sortDir: s.sortField === field && s.sortDir === 'asc' ? 'desc' : 'asc',
    })),
  clearFilters: () => set({
    searchQuery: '', statusFilter: 'All', groupFilter: 'All', pricingFilter: 'All',
    moduleFilter: 'All', paymentFilter: 'All', assigneeFilter: 'All', reviewFilter: 'All', billingFilter: 'All',
    viewFilter: 'active', endingChip: 90,
  }),

  openDetail:     (id) => set({ selectedClientId: id, detailPanelOpen: true }),
  closeDetail:    ()   => set({ detailPanelOpen: false, selectedClientId: null }),
  openAddModal:   ()   => set({ addModalOpen: true }),
  closeAddModal:  ()   => set({ addModalOpen: false }),
  openEditModal:  (id) => set({ editModalOpen: true, selectedClientId: id }),
  closeEditModal: ()   => set({ editModalOpen: false }),

  /** Filter + sort. Safe on any null field. */
  applyFilters: (clients = []) => {
    const {
      searchQuery, statusFilter, groupFilter, pricingFilter, moduleFilter,
      paymentFilter, assigneeFilter, reviewFilter, billingFilter, sortField, sortDir, viewFilter, endingChip,
    } = get()
    const today = todayLocal()
    const q = searchQuery.trim().toLowerCase()

    const rows = clients.filter((c) => {
      if (viewFilter === 'active' && isOffboarded(c)) return false
      if (viewFilter === 'offboarded' && !isOffboarded(c)) return false
      if (viewFilter === 'ending' && !endingSoonRow(c, endingChip, today)) return false
      if (q) {
        const hay = [c.name, c.clientGroup, c.status, c.managerName, c.notes,
                     c.paymentStatus, ...(c.modules ?? [])].map(text).join(' ')
        if (!hay.includes(q)) return false
      }
      if (statusFilter   !== 'All' && c.status        !== statusFilter)   return false
      if (groupFilter    !== 'All' && c.clientGroup   !== groupFilter)    return false
      if (paymentFilter  !== 'All' && c.paymentStatus !== paymentFilter)  return false
      if (assigneeFilter !== 'All' && c.managerName   !== assigneeFilter) return false
      if (moduleFilter   !== 'All' && !(c.modules ?? []).some((m) => String(m).trim().toLowerCase() === moduleFilter.trim().toLowerCase())) return false
      if (!matchesBilling(c, billingFilter)) return false
      if (reviewFilter === 'noTerms' && c.hasTerms !== false) return false
      if (reviewFilter === 'due90' && !reviewDueWithin({ priceReviewDate: c.priceReviewDate }, today)) return false
      if (pricingFilter  !== 'All') {
        if (pricingFilter === 'none' ? c.pricingModel : c.pricingModel !== pricingFilter) return false
      }
      return true
    })

    if (viewFilter === 'ending') {                      // soonest end first; the ones that already ended come first
      return rows.sort((a, b) => String(effectiveContractEnd(a)).localeCompare(String(effectiveContractEnd(b))) || String(a.name ?? '').localeCompare(String(b.name ?? '')))
    }
    const dir = sortDir === 'asc' ? 1 : -1
    rows.sort((a, b) => {
      const av = sortValue(a, sortField)
      const bv = sortValue(b, sortField)
      if (av === null && bv === null) return 0
      if (av === null) return 1            // nulls last, whichever direction
      if (bv === null) return -1
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir
      return String(av).localeCompare(String(bv)) * dir
    })
    return rows
  },
}))
