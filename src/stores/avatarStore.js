// step118. Who has a profile photo: lower-cased full name → public photo URL, filled from the team list (App.jsx, once).
// <Avatar name="..."> looks the name up here, so the top bar, sidebar, Members, comments, meeting guests and History lines show
// the photo without every caller passing a URL. A name with no photo (or a company name) keeps the initials.
import { create } from 'zustand'

export const nameKey = (n) => String(n ?? '').trim().toLowerCase()

export const useAvatarStore = create((set) => ({
  byName: {},
  setFromMembers: (members) => set({
    byName: Object.fromEntries((members ?? []).filter((m) => m?.name && m.avatarUrl).map((m) => [nameKey(m.name), m.avatarUrl])),
  }),
}))
