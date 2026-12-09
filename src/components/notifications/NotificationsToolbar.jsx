// ─── NotificationsToolbar ─────────────────────────────────────────────────────
// step115b: the header of design-reference/notifications.html. Title with "N unread", Mark all read and Clear read (both still
// work through the same hooks: Mark all read only shows when something is unread, Clear read still asks first), the category
// chips (`tabs`), then search with the All / Unread / Read toggle beside it.
import React from 'react'
import { useConfirm } from '../../hooks/useConfirm.js'
import { useNotificationsStore }             from '../../stores/notificationsStore.js'
import { useMarkAllAsRead, useClearAllRead } from '../../hooks/useNotifications.js'
import { ViewHeader }                        from '../ui/ViewHeader.jsx'
import { Segmented, SegButton }              from '../ui/Segmented.jsx'

const READ_FILTERS = ['All', 'Unread', 'Read']

export function NotificationsToolbar({ unreadCount, tabs }) {
  const { searchQuery, setSearchQuery, categoryFilter, readFilter, setReadFilter, clearFilters } = useNotificationsStore()
  const ask = useConfirm()
  const markAllMutation   = useMarkAllAsRead()
  const clearReadMutation = useClearAllRead()
  const hasFilters = Boolean(searchQuery) || categoryFilter !== 'All' || readFilter !== 'All'

  return (
    <ViewHeader
      title="Notifications"
      subtitle={`${unreadCount} unread`}
      tabs={tabs}
      search={{ value: searchQuery, onChange: setSearchQuery, placeholder: 'Search notifications' }}
      optionsSlot={(
        <Segmented>
          {READ_FILTERS.map((f) => (
            <SegButton key={f} active={readFilter === f} onClick={() => setReadFilter(f)}>{f}</SegButton>
          ))}
        </Segmented>
      )}
      hasFilters={hasFilters}
      onClearFilters={clearFilters}
      actions={(
        <>
          {unreadCount > 0 && (
            <button type="button" className="btn-secondary" onClick={() => markAllMutation.mutate()} disabled={markAllMutation.isPending}>
              Mark all read
            </button>
          )}
          <button type="button" className="btn-secondary" disabled={clearReadMutation.isPending}
                  onClick={async () => { if (await ask({ title: 'Remove all read notifications?', body: 'Notifications you have already read are removed. Unread ones stay.', confirmLabel: 'Remove read', cancelLabel: 'Keep them' })) clearReadMutation.mutate() }}>
            Clear read
          </button>
        </>
      )}
    />
  )
}

export default NotificationsToolbar
