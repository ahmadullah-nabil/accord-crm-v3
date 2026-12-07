// ─── useLeadPageKeys ──────────────────────────────────────────────────────────
//
// step079. Keyboard for the lead page: ArrowUp / K → previous lead, ArrowDown /
// J → next lead, Esc → back to the table. Ignored while typing in a field, while
// a dialog is open, and with Ctrl/Meta/Alt held.

import { useEffect } from 'react'

export function useLeadPageKeys({ onBack, onPrev, onNext, active = true }) {
  useEffect(() => {
    if (!active) return undefined
    const handler = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return
      if (document.querySelector('[role="dialog"]')) return
      if (e.key === 'Escape') { onBack?.() }
      else if (e.key === 'ArrowDown' || e.key === 'j' || e.key === 'J') { e.preventDefault(); onNext?.() }
      else if (e.key === 'ArrowUp'   || e.key === 'k' || e.key === 'K') { e.preventDefault(); onPrev?.() }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [active, onBack, onPrev, onNext])
}
