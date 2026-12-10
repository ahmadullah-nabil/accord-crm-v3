// ─── NotificationsPage ────────────────────────────────────────────────────────
// step115b (Batch 5): design-reference/notifications.html. Title with the unread count, category chips, search + All / Unread /
// Read, then ONE card grouped Today / Yesterday / Earlier. Overdue-task notifications are shown once per task (the newest),
// with the day count worked out from the task's current due date: see lib/notificationsView.js. The duplicates themselves are
// written by the browser scan in hooks/useIntelligence.js (one per overdue task per day); that is not changed here.
// Rows that exist today: task overdue / assigned / price review, meeting scheduled, lead assigned / inactive. Meeting answers and
// "invoice due" notifications are not produced by any function yet, so nothing special is built for them; if such a row exists
// it renders like any other (letter tile + title + Open button).
import React, { useMemo } from 'react'
import { useNotifications }        from '../hooks/useNotifications.js'
import { useTasks }                from '../hooks/useTasks.js'
import { useContractReminders }    from '../hooks/useContractReminders.js'
import { useNotificationsStore }   from '../stores/notificationsStore.js'
import { NotificationsSummaryBar } from '../components/notifications/NotificationsSummaryBar.jsx'
import { NotificationsToolbar }    from '../components/notifications/NotificationsToolbar.jsx'
import { NotificationsList }       from '../components/notifications/NotificationsList.jsx'
import { TaskFormModal }           from '../components/tasks/TaskFormModal.jsx'
import { ErrorCard }               from '../components/ui/StateCards.jsx'
import { todayLocal }              from '../lib/dates.js'
import { visibleNotifications, filterNotifications } from '../lib/notificationsView.js'
import { useUserPrefsStore } from '../stores/userPrefsStore.js'
import { filterByBell } from '../lib/userPrefs.js'

export function NotificationsPage() {
  const { data: raw = [], isLoading, isError, refetch } = useNotifications()
  const { data: tasks } = useTasks()
  const { searchQuery, categoryFilter, readFilter } = useNotificationsStore()
  const today = todayLocal()

  const { items: contractItems } = useContractReminders()   // step117b: derived, nothing stored
  const bellPrefs = useUserPrefsStore((s) => s.notifications)   // step118: Settings → Notifications
  const visible = useMemo(
    () => filterByBell([...contractItems, ...visibleNotifications(raw, { tasks: Array.isArray(tasks) ? tasks : null, today })], bellPrefs),
    [raw, tasks, today, contractItems, bellPrefs],
  )
  const filtered = useMemo(
    () => filterNotifications(visible, { searchQuery, categoryFilter, readFilter }, today),
    [visible, searchQuery, categoryFilter, readFilter, today],
  )
  const unreadCount = visible.filter((n) => !n.isRead).length

  if (isError) return <ErrorCard title="We could not load notifications" onRetry={() => refetch()} />

  return (
    <>
      <div className="flex flex-col gap-4">
        <NotificationsToolbar unreadCount={unreadCount} tabs={<NotificationsSummaryBar notifications={visible} />} />
        <NotificationsList notifications={filtered} isLoading={isLoading} today={today} />
      </div>
      <TaskFormModal />
    </>
  )
}

export default NotificationsPage
