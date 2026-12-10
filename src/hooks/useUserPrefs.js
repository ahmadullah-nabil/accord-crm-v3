// step118. Loads the person's notification switches and preferences into stores/userPrefsStore.js once per sign-in
// (mounted once in AppLayout), and gives the Settings pages their save functions.
import { useEffect } from 'react'
import { useAuthStore } from '../stores/authStore.js'
import { useUserPrefsStore } from '../stores/userPrefsStore.js'
import { loadUserPrefs, saveNotifications, savePreferences } from '../services/userPrefsService.js'
import { rowsPerPage } from '../lib/userPrefs.js'

export function useUserPrefsLoader() {
  const userId = useAuthStore((s) => s.user?.id ?? null)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  useEffect(() => {
    if (!isAuthenticated || !userId) { useUserPrefsStore.getState().reset(); return undefined }
    let live = true
    loadUserPrefs(userId)
      .then((p) => { if (live) useUserPrefsStore.getState().setLoaded(p) })
      .catch(() => { if (live) useUserPrefsStore.getState().setLoaded({}) })   // defaults; the Settings pages show their own error when saving fails
    return () => { live = false }
  }, [isAuthenticated, userId])
}

export function useSaveUserPrefs() {
  const userId = useAuthStore((s) => s.user?.id ?? null)
  return {
    saveNotifications: async (patch) => { const n = await saveNotifications(userId, { ...useUserPrefsStore.getState().notifications, ...patch }); useUserPrefsStore.getState().setNotifications(n); return n },
    savePreferences:   async (patch) => { const p = await savePreferences(userId, { ...useUserPrefsStore.getState().preferences, ...patch });   useUserPrefsStore.getState().setPreferences(p);   return p },
  }
}

/** Rows per page for a list, from Settings → Preferences. Changing it in a list's footer changes the setting (one setting for every list). */
export function useRowsPerPage() {
  const prefs = useUserPrefsStore((s) => s.preferences)
  const { savePreferences: save } = useSaveUserPrefs()
  return { pageSize: rowsPerPage(prefs), onPageSize: (n) => { useUserPrefsStore.getState().setPreferences({ ...prefs, itemsPerPage: n }); save({ itemsPerPage: n }).catch(() => {}) } }
}
