// ─── NotificationsSummaryBar ──────────────────────────────────────────────────
// step115b: the category chips of design-reference/notifications.html: All, Tasks, Meetings, Clients, Leads, System (Deals is
// gone, Opportunities is off). Counts are of the notifications the page shows (overdue de-duplicated).
import React from 'react'
import { useNotificationsStore } from '../../stores/notificationsStore.js'
import { FacetChips } from '../ui/FacetChips.jsx'
import { NOTIFICATION_CATEGORIES, categoryOf } from '../../lib/notificationsView.js'

export function NotificationsSummaryBar({ notifications = [] }) {
  const { categoryFilter, setCategoryFilter } = useNotificationsStore()
  const items = [
    { key: 'All', label: 'All', count: notifications.length },
    ...NOTIFICATION_CATEGORIES.map((cat) => ({
      key: cat, label: cat, count: notifications.filter((n) => categoryOf(n) === cat).length,
    })),
  ]
  return <FacetChips items={items} value={categoryFilter} onChange={setCategoryFilter} label="Category" />
}

export default NotificationsSummaryBar
