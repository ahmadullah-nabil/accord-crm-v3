// ─── useOrganizations ─────────────────────────────────────────────────────────
//
// step066. Everything the org switcher and the pending-invitation surface need,
// over the four RPCs 030 added: my_organizations, set_current_org,
// my_pending_invitations, accept_invitation.
//
// ┌─────────────────────────────────────────────────────────────────────────┐
// │ SWITCHING IS TWO STEPS AND BOTH ARE REQUIRED                            │
// ├─────────────────────────────────────────────────────────────────────────┤
// │   1. set_current_org(id)          writes the selection row               │
// │   2. supabase.auth.refreshSession() mints a token carrying the new claim │
// │                                                                          │
// │ Skip step 2 and the row changes while every query keeps filtering by the │
// │ OLD org, because current_org_id() reads the JWT claim first and the old  │
// │ token is still in hand. Nothing errors. The UI shows the new org name    │
// │ over the old org's data, which is the worst possible outcome for a       │
// │ control whose entire job is telling you whose data you are looking at.   │
// │                                                                          │
// │ Then the whole React Query cache is dropped. Not invalidated — REMOVED.  │
// │ Invalidation refetches in the background and leaves the previous org's   │
// │ rows on screen until each query resolves; for a tenant boundary that is  │
// │ a cross-tenant flash, however brief. clear() means the new workspace     │
// │ renders from empty.                                                      │
// └─────────────────────────────────────────────────────────────────────────┘

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabaseClient.js'
import { resetWorkspace } from '../stores/workspaceStore.js'
import { useAuthStore } from '../stores/authStore.js'
import { useEffect } from 'react'
import { fetchActiveOrgRole } from '../services/authService.js'
import { switchCompanySteps, orgClaimOf } from '../lib/sessionOrg.js'

async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(error.message)
  return data
}

/** Every organisation the signed-in user can act in, with `is_current`. */
export function useMyOrganizations() {
  return useQuery({
    queryKey: ['my-organizations'],
    queryFn:  () => rpc('my_organizations'),
    staleTime: 60_000,
  })
}

/** Pending invitations addressed to this account's email, excluding orgs they
 *  are already a member of. */
export function useMyPendingInvitations() {
  return useQuery({
    queryKey: ['my-pending-invitations'],
    queryFn:  () => rpc('my_pending_invitations'),
    staleTime: 60_000,
  })
}

/** The company the user is acting in right now (or null while loading / none).
 *  { orgId, name, slug, role } — from my_organizations(), which reads the stored
 *  selection, so it is correct whether or not the access-token hook is on. */
export function useActiveOrg() {
  const q = useMyOrganizations()
  const cur = q.data?.find((o) => o.is_current) ?? null
  return {
    orgId: cur?.org_id ?? null,
    name:  cur?.org_name ?? '',
    slug:  cur?.org_slug ?? '',
    role:  cur?.org_role ?? '',
    organizations: q.data ?? [],
    isLoading: q.isLoading,
    isError: q.isError,
  }
}

/**
 * step086 — THE frontend permission source. Every permission helper
 * (lib/permissions.js, usePermissions, ProtectedRoute, Sidebar, Navbar) reads
 * authStore.user.role; this hook keeps that value equal to the user's
 * memberships.role in the company they are acting in. Mounted once in AppLayout.
 * It follows company switches, role changes and accepted invitations because it
 * watches my_organizations(). It never reads profiles.role.
 */
export function useActiveRoleSync() {
  const { role, isLoading } = useActiveOrg()
  const userRole = useAuthStore((s) => s.user?.role)
  const hasUser = useAuthStore((s) => !!s.user)
  useEffect(() => {
    if (!hasUser || isLoading || !role) return
    if (role !== userRole) useAuthStore.getState().updateUser({ role })
  }, [hasUser, isLoading, role, userRole])
}

export function useSwitchOrg() {
  const qc = useQueryClient()
  const { orgId: previousOrgId } = useActiveOrg()

  // Drop every trace of the previous company: query cache, org-scoped zustand
  // stores, and (via the epoch bump) the local state of whatever page is open.
  const forgetPreviousCompany = () => {
    qc.clear()
    resetWorkspace()
  }

  return useMutation({
    mutationFn: async (orgId) => {
      // step102: set_current_org → forced refresh → check the new token carries the new
      // company. On any failure the previous company is put back and the UI does not change.
      let result = null
      await switchCompanySteps({
        previous: previousOrgId,
        target: orgId,
        setCurrent: async (id) => { const r = await rpc('set_current_org', { p_org_id: id }); if (id === orgId) result = r },
        refresh: async () => { const { error } = await supabase.auth.refreshSession(); if (error) throw error },
        readClaim: async () => orgClaimOf((await supabase.auth.getSession()).data?.session?.access_token),
      })
      // step086: the new company may give this person a different role. Apply it
      // BEFORE the caches are dropped so no page ever renders the new company's
      // data with the old company's permissions.
      const newRole = await fetchActiveOrgRole()
      useAuthStore.getState().updateUser({ role: newRole ?? 'Employee' })
      return result?.[0] ?? null
    },
    onSuccess: () => {
      // Drop everything. See the header for why this is clear() and not
      // invalidateQueries().
      forgetPreviousCompany()
    },
    onError: (err) => {
      // set_current_org succeeded but the token refresh did not: the server now
      // thinks we are in the new company while the screen still shows the old
      // one. Never leave that on screen — forget it and reload from the truth.
      if (err?.committed) forgetPreviousCompany()
    },
  })
}

export function useAcceptInvitation() {
  const qc = useQueryClient()

  return useMutation({
    mutationFn: (invitationId) => rpc('accept_invitation', { p_invitation_id: invitationId }),
    onSuccess: () => {
      // Accepting adds a membership; it deliberately does NOT switch you into
      // the new org (030 section 4). So only the two lists that changed are
      // refetched — the CRM data on screen still belongs to the org you are
      // still in, and dropping it would be wrong here.
      qc.invalidateQueries({ queryKey: ['my-organizations'] })
      qc.invalidateQueries({ queryKey: ['my-pending-invitations'] })
    },
  })
}
