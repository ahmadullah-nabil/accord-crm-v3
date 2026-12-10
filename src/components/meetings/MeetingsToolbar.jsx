// ─── MeetingsToolbar ──────────────────────────────────────────────────────────
//
// step048. The three-row card becomes one ViewHeader row.
//
// EVERY FUNCTIONAL DETAIL IS CARRIED OVER: search and its clear button, the
// Organizer select (step116b: the Type select is gone with the Type field), the organizer list from useAssignableMembers,
// Add Meeting, clearFilters, and the All / Mine toggle.
//
// THE "MINE" HIGHLIGHT IS SIMPLER AND MORE HONEST NOW. It read
//
//     organizerFilter === user.name && statusFilter === 'All'
//       && typeFilter === 'All' && searchQuery === ''
//
// so filtering to your own meetings AND then picking a type turned Mine OFF
// while the organizer filter was still applied — the same lie the Notifications
// Unread pill told in step046. A segment that changes WHICH ROWS should read
// only the filter it sets; the other three are independent axes that compose
// with it rather than cancelling it.
//
// The Status select is gone from here because the chip row above IS the status
// filter now — two controls for one filter is one more than can be right.

import React from 'react'
import { RELATED_TYPES } from '../../lib/meetingsData.js'
import { relatedTypeOptions } from '../../config/modules.js'
import { useMeetingsStore }        from '../../stores/meetingsStore.js'
import { useAuthStore }            from '../../stores/authStore.js'
import { useAssignableMembers }    from '../../hooks/useTeam.js'
import { ViewHeader }              from '../ui/ViewHeader.jsx'
import { Segmented, SegButton }    from '../ui/Segmented.jsx'
import { MeetingsSummaryBar }      from './MeetingsSummaryBar.jsx'
import { ColumnsControl }          from '../ui/ColumnsControl.jsx'
import { useMeetingColumnsStore }  from '../../stores/listColumnsStore.js'
import { MEETING_COLUMNS }         from '../../lib/listColumns.js'
import { meetingTabCounts } from '../../lib/meetingGroups.js'
import { localISODate } from '../../lib/calendarView.js'

export function MeetingsToolbar({ meetings = [] }) {
  const {
    searchQuery,     setSearchQuery,
    statusFilter,
    organizerFilter, setOrganizerFilter,
    relatedFilter,   setRelatedFilter,
    openAddModal,    clearFilters,
  } = useMeetingsStore()

  const { columns, toggleColumn, resetColumns } = useMeetingColumnsStore()
  const user = useAuthStore((s) => s.user)
  const { names: assigneeNames } = useAssignableMembers()

  const myName = user?.name ?? ''
  const isMine = Boolean(myName) && organizerFilter === myName

  const hasFilters =
    Boolean(searchQuery) || statusFilter !== 'All' ||
    organizerFilter !== 'All' || relatedFilter !== 'All'

  return (
    <ViewHeader
      title="Meetings"
      subtitle={`${meetingTabCounts(meetings, localISODate(new Date())).upcoming} upcoming`}
      tabs={<MeetingsSummaryBar meetings={meetings} />}
      leading={
        <Segmented>
          <SegButton active={!isMine} onClick={() => clearFilters()}>
            All
          </SegButton>
          <SegButton
            active={isMine}
            onClick={() => { clearFilters(); setOrganizerFilter(myName || 'All') }}
          >
            Mine
          </SegButton>
        </Segmented>
      }
      search={{
        value: searchQuery,
        onChange: setSearchQuery,
        placeholder: 'Search meetings',
      }}
      filters={[
        { label: 'Organizer', value: organizerFilter, onChange: setOrganizerFilter, options: assigneeNames },
        { label: 'Related to', value: relatedFilter, onChange: setRelatedFilter, options: relatedTypeOptions(RELATED_TYPES, '') },
      ]}
      optionsSlot={<ColumnsControl defs={MEETING_COLUMNS} columns={columns} onToggle={toggleColumn} onReset={resetColumns} />}
      hasFilters={hasFilters}
      onClearFilters={clearFilters}
      actions={
        <button onClick={openAddModal} className="btn-primary">
          Add meeting
        </button>
      }
    />
  )
}

export default MeetingsToolbar
