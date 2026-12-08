// step102. Result of the last company check (token claim vs stored selection). Only ids are
// kept, never the token. `mismatch` is null while the two agree. Read by the app-wide banner.
import { create } from 'zustand'

export const useCompanySessionStore = create((set) => ({
  mismatch: null,                       // null | { claim: orgId|null, selected: orgId|null }
  setMismatch: (m) => set({ mismatch: m }),
  clear: () => set({ mismatch: null }),
}))
