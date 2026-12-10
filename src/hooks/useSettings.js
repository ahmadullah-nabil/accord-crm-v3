// ─── Settings React Query hooks ───────────────────────────────────────────────
// step118. Profile (profiles row + job title/bio + photo), Company (company_settings + logo), password. Per-person choices
// are in hooks/useUserPrefs.js; display choices are per device (lib/display.js). Query keys carry the user id so a sign-out and
// sign-in as someone else never serves the previous person's data.
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { useActiveOrg } from './useOrganizations.js'
import { useMyProfileData, useUpdateProfile as useUpdateTeamProfile, teamKeys } from './useTeam.js'
import {
  getCompanySettings, saveCompanySettings, uploadCompanyLogo, removeCompanyLogo,
  getProfileExtras, saveProfileExtras, uploadAvatar, removeAvatar, changePasswordService,
} from '../services/settingsService.js'

export const settingsKeys = {
  all:           ()       => ['settings'],
  profileExtras: (userId) => ['settings', 'profile-extras', userId ?? 'anon'],
  company:       (orgId)  => ['settings', 'company', orgId ?? 'none'],
}
const STALE = 1000 * 60 * 5

function useSettingsAuth() {
  const userId = useAuthStore((s) => s.user?.id ?? null)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return { userId, enabled: isAuthenticated && Boolean(userId) }
}

// ── Profile ───────────────────────────────────────────────────────────────────
export function useProfileSettings() {
  const { userId, enabled } = useSettingsAuth()
  const base = useMyProfileData()
  const extras = useQuery({ queryKey: settingsKeys.profileExtras(userId), queryFn: () => getProfileExtras(userId), enabled, staleTime: STALE })
  return {
    ...base,
    data: base.data ? { ...base.data, ...(extras.data ?? { jobTitle: '', bio: '' }) } : base.data,
    isLoading: base.isLoading || extras.isLoading,
    isError: base.isError || extras.isError,
  }
}

/** Full name, phone, department → profiles (as before); job title and bio → profiles (059). Email and role are never written. */
export function useUpdateProfile() {
  const { userId } = useSettingsAuth()
  const teamMutation = useUpdateTeamProfile()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (data) => {
      if (!userId) throw new Error('Not authenticated')
      await teamMutation.mutateAsync({ id: userId, data: { name: data.name, department: data.department, phone: data.phone } })
      return saveProfileExtras(userId, { jobTitle: data.jobTitle, bio: data.bio })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: teamKeys.myProfile(userId) })
      qc.invalidateQueries({ queryKey: teamKeys.members() })
      qc.invalidateQueries({ queryKey: settingsKeys.profileExtras(userId) })
    },
  })
}

/** Upload (blob) or remove (blob = null) the profile photo; every place that shows a photo reads profiles.avatar_url. */
export function useSaveAvatar() {
  const { userId } = useSettingsAuth()
  const qc = useQueryClient()
  const updateUser = useAuthStore((s) => s.updateUser)
  return useMutation({
    mutationFn: ({ blob, onProgress, signal }) => (blob ? uploadAvatar(userId, blob, { onProgress, signal }) : removeAvatar(userId)),
    onSuccess: (url) => {
      updateUser?.({ avatar: url })
      qc.invalidateQueries({ queryKey: teamKeys.myProfile(userId) })
      qc.invalidateQueries({ queryKey: teamKeys.members() })
    },
  })
}

// ── Company ───────────────────────────────────────────────────────────────────
export function useCompanySettings() {
  const { enabled } = useSettingsAuth()
  const { orgId } = useActiveOrg()
  return useQuery({ queryKey: settingsKeys.company(orgId), queryFn: getCompanySettings, enabled, staleTime: STALE })
}

export function useUpdateCompany() {
  const qc = useQueryClient()
  const { orgId } = useActiveOrg()
  return useMutation({
    mutationFn: saveCompanySettings,
    onSuccess: (updated) => { qc.setQueryData(settingsKeys.company(orgId), updated) },
  })
}

/** Upload a logo ({file, onProgress, signal}) or remove it ({remove: currentPath}). */
export function useSaveLogo() {
  const qc = useQueryClient()
  const { orgId } = useActiveOrg()
  return useMutation({
    mutationFn: ({ file, remove, onProgress, signal }) => (remove ? removeCompanyLogo(remove) : uploadCompanyLogo(file, { onProgress, signal })),
    onSuccess: (updated) => { qc.setQueryData(settingsKeys.company(orgId), updated) },
  })
}

// ── Password ──────────────────────────────────────────────────────────────────
export function useChangePassword() {
  return useMutation({ mutationFn: ({ currentPassword, newPassword }) => changePasswordService(currentPassword, newPassword) })
}
