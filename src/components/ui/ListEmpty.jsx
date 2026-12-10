// ─── ListEmpty ────────────────────────────────────────────────────────────────
// step091 (B2). The ONE empty state for every list page. The decision (filtered vs
// truly empty) is lib/emptyState.js; this renders it with the module's own store,
// so a table only says `empty={{ node: <ListEmpty module="leads" /> }}`.
//   filters / search active → "Nothing matches these filters" + [Clear filters]
//   truly empty             → "No leads yet." + [Add lead] (+ [Import] where one exists)
// The Import button asks the page's toolbar to open its own import dialog (the
// dialog lives in the toolbar) through a window event — see requestImport().
import React, { useEffect } from 'react'
import { Target, BadgeCheck, Users, Calendar, CheckSquare, Briefcase, Upload, Plus } from 'lucide-react'
import { EmptyState } from './EmptyState.jsx'
import { emptyDecision } from '../../lib/emptyState.js'
import { useAuthStore } from '../../stores/authStore.js'
import { isManager } from '../../lib/permissions.js'
import { useLeadsStore } from '../../stores/leadsStore.js'
import { useClientsStore } from '../../stores/clientsStore.js'
import { useContactsStore } from '../../stores/contactsStore.js'
import { useMeetingsStore } from '../../stores/meetingsStore.js'
import { useTasksStore } from '../../stores/tasksStore.js'
import { useOpportunitiesStore } from '../../stores/opportunitiesStore.js'

const on = (v) => v !== undefined && v !== null && v !== 'All' && v !== ''

const MODULES = {
  leads:         { noun: 'leads',         add: 'Add lead',        icon: Target,      useStore: useLeadsStore,         import: true,
                   active: (s) => on(s.searchQuery) || on(s.stageFilter) || on(s.priorityFilter) || on(s.sourceFilter) || on(s.assigneeFilter) || on(s.statusFilter) },
  clients:       { noun: 'clients',       add: 'Add client',      icon: BadgeCheck,  useStore: useClientsStore,       import: true,
                   active: (s) => on(s.searchQuery) || on(s.statusFilter) || on(s.groupFilter) || on(s.pricingFilter) || on(s.moduleFilter) || on(s.paymentFilter) || on(s.assigneeFilter) || on(s.reviewFilter) || s.viewFilter === 'ending' || s.viewFilter === 'offboarded' },
  contacts:      { noun: 'contacts',      add: 'Add contact',     icon: Users,       useStore: useContactsStore,      import: true,
                   active: (s) => on(s.searchQuery) || on(s.typeFilter) || on(s.statusFilter) || on(s.assigneeFilter) },
  meetings:      { noun: 'meetings',      add: 'Schedule meeting', icon: Calendar,   useStore: useMeetingsStore,      import: false,
                   active: (s) => on(s.searchQuery) || on(s.statusFilter) || on(s.organizerFilter) },
  tasks:         { noun: 'tasks',         add: 'Add task',        icon: CheckSquare, useStore: useTasksStore,         import: false,
                   active: (s) => on(s.searchQuery) || on(s.statusFilter) || on(s.priorityFilter) || on(s.assigneeFilter) },
  opportunities: { noun: 'opportunities', add: 'Add opportunity', icon: Briefcase,   useStore: useOpportunitiesStore, import: false,
                   active: (s) => on(s.searchQuery) || on(s.stageFilter) || on(s.assigneeFilter) },
}

export const IMPORT_EVENT = 'accord:open-import'
export const requestImport = (module) => window.dispatchEvent(new CustomEvent(IMPORT_EVENT, { detail: { module } }))

/** Toolbars call this with their module key and their "open import dialog" setter. */
export function useImportRequest(module, open) {
  useEffect(() => {
    const h = (e) => { if (e.detail?.module === module) open() }
    window.addEventListener(IMPORT_EVENT, h)
    return () => window.removeEventListener(IMPORT_EVENT, h)
  }, [module, open])
}

export function ListEmpty({ module }) {
  const cfg = MODULES[module]
  const store = cfg.useStore()
  const user = useAuthStore((s) => s.user)
  const d = emptyDecision({
    noun: cfg.noun,
    hasFilters: Boolean(cfg.active(store)),
    canAdd: typeof store.openAddModal === 'function',
    canImport: cfg.import && isManager(user),
  })

  if (d.kind === 'filtered') {
    return (
      <EmptyState icon={cfg.icon} title={d.title}
        action={<button type="button" className="btn-secondary" onClick={() => store.clearFilters?.()}>Clear filters</button>} />
    )
  }
  return (
    <EmptyState icon={cfg.icon} title={d.title}
      action={(d.add || d.import) && (
        <div className="flex gap-2">
          {d.import && <button type="button" className="btn-secondary" onClick={() => requestImport(module)}><Upload size={14} /> Import</button>}
          {d.add && <button type="button" className="btn-primary" onClick={() => store.openAddModal()}><Plus size={14} /> {cfg.add}</button>}
        </div>
      )} />
  )
}

export default ListEmpty
