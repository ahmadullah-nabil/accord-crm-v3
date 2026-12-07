// ─── workspaceStore ───────────────────────────────────────────────────────────
//
// step073. State that exists only to make a company switch clean.
//
//   epoch            bumped once per completed switch. AppLayout uses it as a
//                    React `key` on the routed page and the command menu, so
//                    every page remounts with fresh local state and re-fetches.
//   resetWorkspace() puts every ORG-SCOPED zustand store back to its initial
//                    state, then bumps the epoch.
//
// NOT reset: authStore (the person is the same), uiStore (sidebar/theme are the
// person's, not the company's), this store itself.
//
// To make a new org-scoped store switch-safe, add it to WORKSPACE_STORES.

import { create } from 'zustand'
import { resetStores } from '../lib/workspaceReset.js'
import { resetNotificationCaches } from '../services/notificationsService.js'
import { useLeadsStore, invalidatePendingLeadsLoad } from './leadsStore.js'
import { useClientsStore }       from './clientsStore.js'
import { useContactsStore }      from './contactsStore.js'
import { useOpportunitiesStore } from './opportunitiesStore.js'
import { useTasksStore }         from './tasksStore.js'
import { useMeetingsStore }      from './meetingsStore.js'
import { useNotificationsStore } from './notificationsStore.js'
import { useAnalyticsStore }     from './analyticsStore.js'
import { useProspectsStore }     from './prospectsStore.js'

export const WORKSPACE_STORES = [
  useLeadsStore,          // holds the lead ROWS themselves, not just UI state
  useClientsStore, useContactsStore, useOpportunitiesStore,
  useTasksStore, useMeetingsStore, useNotificationsStore, useAnalyticsStore,
  useProspectsStore,
]

export const useWorkspaceStore = create((set) => ({
  epoch: 0,
  bump: () => set((s) => ({ epoch: s.epoch + 1 })),
}))

/** Reset every org-scoped store, then force a remount of the routed page. */
export function resetWorkspace() {
  resetNotificationCaches()
  invalidatePendingLeadsLoad()          // a half-finished load of the old company's leads
  resetStores(WORKSPACE_STORES)
  useWorkspaceStore.getState().bump()
}
