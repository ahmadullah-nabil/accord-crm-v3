// ─── useConfirm ───────────────────────────────────────────────────────────────
// step116b. `const ask = useConfirm()` then `if (!(await ask({ title, body, confirmLabel }))) return`.
// The dialog itself is ConfirmProvider (mounted once in main.jsx). See lib/confirmCore.js for the options and what is resolved.
// The returned function is called `ask`, not `confirm`, so a grep for the browser's confirm() stays meaningful.
import { createContext, useContext } from 'react'

export const ConfirmContext = createContext(null)

export function useConfirm() {
  const ask = useContext(ConfirmContext)
  if (!ask) throw new Error('useConfirm needs <ConfirmProvider> above it.')
  return ask
}
