// step115b: one toast queue for the whole app (design-reference/states.html "Toasts").
// toast.success('Client created') / toast.error('Could not save. Try again.'). Auto-dismiss after 4s (errors 6s).
import { create } from 'zustand'

let seq = 0
export const useToastStore = create((set, get) => ({
  toasts: [],
  push: (kind, text) => {
    const id = ++seq
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text }] }))
    setTimeout(() => get().dismiss(id), kind === 'error' ? 6000 : 4000)
    return id
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

export const toast = {
  success: (text) => useToastStore.getState().push('success', text),
  error:   (text) => useToastStore.getState().push('error', text),
}
