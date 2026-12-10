// ─── NotificationsList ────────────────────────────────────────────────────────
// step115b: the grouped card of design-reference/notifications.html. Group header (13px / 700 on #F7F8FA), then rows: 8px unread
// dot, 40px letter tile (T / M / C / L / S: the letter says what it is), title (700 unread, 600 read) + second line, inline buttons,
// time. The row also keeps the small menu the old list had (Mark as unread / Pin / Dismiss): it shows on hover and is not drawn.
import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MoreHorizontal } from 'lucide-react'
import { useNotificationsStore } from '../../stores/notificationsStore.js'
import { useTasksStore } from '../../stores/tasksStore.js'
import { useMarkAsRead, useMarkAsUnread, useClearNotification, useTogglePin } from '../../hooks/useNotifications.js'
import { useToggleTaskComplete } from '../../hooks/useTasks.js'
import { useContractReminders } from '../../hooks/useContractReminders.js'
import { groupByDay, rowText, tileFor, actionsFor, timeLabel } from '../../lib/notificationsView.js'
import { EmptyCard, LoadingCard } from '../ui/StateCards.jsx'

export function NotificationsList({ notifications, isLoading, today }) {
  if (isLoading) return <LoadingCard rows={5} />
  if (!notifications.length) {
    return <EmptyCard title="No notifications" description="You are all caught up. New activity shows up here." />
  }
  const groups = groupByDay(notifications, today)
  const nowMs = Date.now()
  return (
    <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden">
      {groups.map((g) => (
        <section key={g.label} aria-label={g.label}>
          <div className="px-5 py-2.5 bg-gray-50 border-t border-gray-200 first:border-t-0 font-bold text-[13px]">{g.label}</div>
          {g.items.map((n) => <Row key={n.id} n={n} today={today} nowMs={nowMs} />)}
        </section>
      ))}
    </div>
  )
}

function Row({ n, today, nowMs }) {
  const navigate = useNavigate()
  const [menu, setMenu] = useState(false)
  const read = useMarkAsRead()
  const unread = useMarkAsUnread()
  const clear = useClearNotification()
  const pin = useTogglePin()
  const toggleDone = useToggleTaskComplete()
  const openEdit = useTasksStore((s) => s.openEditModal)
  const { markSeen } = useContractReminders()

  const ids = n.dupeIds || [n.id]
  const tile = tileFor(n)
  const text = rowText(n, today)
  const actions = actionsFor(n)
  const markRead = () => { if (n.isRead) return; if (n.derived) markSeen(ids); else ids.forEach((id) => read.mutate(id)) }

  const run = (a) => {
    markRead()
    if (a.kind === 'open') navigate(a.to)
    else if (a.kind === 'reschedule') openEdit(n.entityId)
    else if (a.kind === 'done') toggleDone.mutate({ id: n.task.id, currentStatus: n.task.status })
  }
  const openRow = (e) => {
    if (e.target.closest('button, a')) return
    markRead()
    if (actions[0]?.kind === 'open') navigate(actions[0].to)
  }

  return (
    <div onClick={openRow}
         className={`group relative flex gap-3.5 items-center px-5 py-4 border-t border-gray-200 ${n.isRead ? 'bg-white' : 'bg-[#FAFEFD]'} ${actions[0] ? 'cursor-pointer' : ''}`}>
      {n.isRead ? <div className="w-2 flex-none" /> : <div className="w-2 h-2 rounded-full bg-teal-600 flex-none" aria-label="Unread" role="img" />}
      <div className={`w-10 h-10 rounded-[10px] flex items-center justify-center font-bold text-xs flex-none ${tile.cls}`} title={tile.word} aria-label={tile.word}>
        {tile.letter}
      </div>
      <div className="flex-1 min-w-0">
        <div className={`${n.isRead ? 'font-semibold' : 'font-bold'} text-[14.5px] truncate`}>{text.title}</div>
        {text.sub && <div className="text-[13px] text-gray-500 truncate">{text.sub}</div>}
      </div>
      {actions.length > 0 && (
        <div className="flex gap-2 flex-none">
          {actions.map((a) => (
            <button key={a.kind} type="button" onClick={() => run(a)}
                    className="min-h-9 px-3 rounded-xl border border-gray-300 bg-white text-gray-900 font-semibold text-[13px] hover:bg-gray-50">
              {a.label}
            </button>
          ))}
        </div>
      )}
      <div className="w-[70px] text-right text-[12.5px] text-gray-500 flex-none">{timeLabel(n.createdAt, nowMs, today)}</div>

      <div className="absolute right-1 top-1" onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="More actions" title="More actions" onClick={() => setMenu((v) => !v)}
                className="p-1 rounded text-gray-500 hover:text-gray-900 hover:bg-gray-100 opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
          <MoreHorizontal size={14} />
        </button>
        {menu && <RowMenu n={n} ids={ids} onClose={() => setMenu(false)} unread={unread} read={read} pin={pin} clear={clear} markSeen={markSeen} />}
      </div>
    </div>
  )
}

function RowMenu({ n, ids, onClose, unread, read, pin, clear, markSeen }) {
  React.useEffect(() => {
    const h = () => onClose()
    document.addEventListener('click', h, true)
    return () => document.removeEventListener('click', h, true)
  }, [onClose])
  const item = 'w-full text-left px-3 py-1.5 text-[13px] hover:bg-gray-50'
  return (
    <div role="menu" className="absolute right-0 top-7 z-20 min-w-[150px] py-1 bg-white border border-gray-200 rounded-lg shadow-card-lg">
      <button type="button" role="menuitem" className={item} onClick={() => { if (n.derived) markSeen(ids, !n.isRead); else ids.forEach((id) => (n.isRead ? unread.mutate(id) : read.mutate(id))); onClose() }}>
        {n.isRead ? 'Mark as unread' : 'Mark as read'}
      </button>
      {/* step117b: a derived contract reminder has no row to pin or dismiss; it goes away when the contract is renewed or offboarded. */}
      {!n.derived && <button type="button" role="menuitem" className={item} onClick={() => { pin.mutate(n.id); onClose() }}>{n.isPinned ? 'Unpin' : 'Pin'}</button>}
      {!n.derived && <button type="button" role="menuitem" className={`${item} text-chip-red`} onClick={() => { ids.forEach((id) => clear.mutate(id)); onClose() }}>Dismiss</button>}
    </div>
  )
}

export default NotificationsList
