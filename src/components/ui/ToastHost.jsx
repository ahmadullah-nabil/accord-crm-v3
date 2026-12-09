import React from 'react'
import { useToastStore } from '../../stores/toastStore.js'
import { ToastView } from './StateCards.jsx'

// Mounted once in AppLayout. Bottom-left, above everything except dialogs' scrim.
export function ToastHost() {
  const toasts = useToastStore((s) => s.toasts)
  return (
    <div className="fixed left-6 bottom-6 z-[110] flex flex-col gap-2.5 pointer-events-none" aria-live="polite">
      {toasts.map((t) => <div key={t.id} className="pointer-events-auto"><ToastView kind={t.kind}>{t.text}</ToastView></div>)}
    </div>
  )
}
export default ToastHost
