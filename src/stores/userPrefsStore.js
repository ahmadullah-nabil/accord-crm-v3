// step118. The signed-in person's notification switches and preferences, loaded once after sign-in (hooks/useUserPrefs.js).
// Components read from here; non-React code (export, list page sizes) uses getState().
import { create } from 'zustand'
import { normalizeNotifications, normalizePreferences } from '../lib/userPrefs.js'

export const useUserPrefsStore = create((set) => ({
  loaded: false,
  notifications: normalizeNotifications(),
  preferences: normalizePreferences(),
  setLoaded: ({ notifications, preferences }) => set({ loaded: true, notifications: normalizeNotifications(notifications), preferences: normalizePreferences(preferences) }),
  setNotifications: (n) => set({ notifications: normalizeNotifications(n) }),
  setPreferences: (p) => set({ preferences: normalizePreferences(p) }),
  reset: () => set({ loaded: false, notifications: normalizeNotifications(), preferences: normalizePreferences() }),
}))
