// ─── useFocusTrap ─────────────────────────────────────────────────────────────
//
// step079. While `active`: Tab / Shift+Tab cycle inside the open dialog
// (`[role="dialog"]`), and when it closes focus returns to whatever had it
// before. Added as a hook rather than in ui/Modal.jsx so the other dialogs are
// not changed by this step.

import { useEffect } from 'react'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

export function useFocusTrap(active) {
  useEffect(() => {
    if (!active) return undefined
    const previous = document.activeElement
    const onKey = (e) => {
      if (e.key !== 'Tab') return
      const dialogs = document.querySelectorAll('[role="dialog"]')
      const dlg = dialogs[dialogs.length - 1]
      if (!dlg) return
      const items = Array.from(dlg.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null)
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (!dlg.contains(document.activeElement)) { e.preventDefault(); first.focus(); return }
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (previous && typeof previous.focus === 'function') previous.focus()
    }
  }, [active])
}
