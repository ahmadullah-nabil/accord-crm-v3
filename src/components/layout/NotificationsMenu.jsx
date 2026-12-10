// ─── NotificationsMenu ────────────────────────────────────────────────────────
// step115b. The bell menu from design-reference/menus-search-bell-company.html. Opened by the
// "Notifications" link in the top bar. Unread rows are tinted soft teal; "See all notifications" goes to /notifications.
import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { visibleNotifications, rowText } from '../../lib/notificationsView.js'
import { useTasks } from '../../hooks/useTasks.js'
import { useContractReminders } from '../../hooks/useContractReminders.js'
import { localISODate } from '../../lib/calendarView.js'
import { useNotifications, useMarkAllRead, useMarkRead } from '../../hooks/useNotifications.js'
import { useUserPrefsStore } from '../../stores/userPrefsStore.js'
import { filterByBell } from '../../lib/userPrefs.js'

const RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600'

export function NotificationsMenu({ forceOpen = false }) {
  const [open, setOpen] = useState(forceOpen)
  const wrap = useRef(null)
  const navigate = useNavigate()
  const { data: raw = [], isError } = useNotifications()
  const { data: tasks } = useTasks()
  const bellPrefs = useUserPrefsStore((s) => s.notifications)   // step118: Settings → Notifications
  const markAll = useMarkAllRead()
  const markOne = useMarkRead()
  const { items: contractItems, markSeen } = useContractReminders()   // step117b: derived 90 / 60 / 30 day reminders

  useEffect(() => {
    if (!open || forceOpen) return undefined
    const down = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false) }
    const key = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [open, forceOpen])

  const today = localISODate(new Date())
  // Same rule as the Notifications page: one overdue line per task (the newest), day count from the task's due date.
  const shownAll = filterByBell([...contractItems, ...visibleNotifications(raw, { tasks: Array.isArray(tasks) ? tasks : null, today })], bellPrefs)
  const recent = shownAll.slice(0, 3)
  const unreadAll = shownAll.filter((n) => !n.isRead).length
  const openRow = (n) => { if (!n.isRead) { if (n.derived) markSeen([n.id]); else markOne.mutate(n.id) } setOpen(false); navigate('/notifications') }

  return (
    <div ref={wrap} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
              className={`relative text-ds-13 text-gray-500 hover:text-gray-900 rounded-lg px-2 py-1.5 ${RING}`}>
        Notifications
        {unreadAll > 0 && <span className="sr-only"> ({unreadAll} unread)</span>}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-2 z-50 w-[420px] bg-white rounded-[14px] shadow-overlay overflow-hidden text-left">
          <div className="px-[18px] py-3.5 flex justify-between items-center border-b border-gray-200">
            <b>Notifications</b>
            {unreadAll > 0 && (
              <button type="button" onClick={() => { markAll.mutate(); markSeen(contractItems.map((n) => n.id)) }} className={`text-ds-13 font-semibold text-teal-600 hover:text-teal-700 underline ${RING}`}>
                Mark all read
              </button>
            )}
          </div>
          {isError && <div className="px-[18px] py-3 text-ds-13 text-gray-500 border-b border-gray-200">We could not load notifications. Try again later.</div>}
          {!isError && recent.length === 0 && <div className="px-[18px] py-6 text-ds-13 text-gray-500 text-center border-b border-gray-200">You are all caught up.</div>}
          {recent.map((n) => (
            <button key={n.id} type="button" role="menuitem" onClick={() => openRow(n)}
                    className={`w-full text-left px-[18px] py-3 border-b border-gray-200 ${n.isRead ? 'bg-white' : 'bg-[#F2FAF8]'} hover:bg-gray-50 ${RING}`}>
              <div className="font-semibold text-ds-13.5 text-gray-900">{rowText(n, today, { short: true }).title}</div>
              {rowText(n, today, { short: true }).sub && <div className="text-ds-12.5 text-gray-500">{rowText(n, today, { short: true }).sub}</div>}
            </button>
          ))}
          <div className="px-[18px] py-3 text-center">
            <button type="button" onClick={() => { setOpen(false); navigate('/notifications') }}
                    className={`font-semibold text-ds-13.5 text-teal-600 hover:text-teal-700 underline ${RING}`}>See all notifications</button>
          </div>
        </div>
      )}
    </div>
  )
}

export default NotificationsMenu
