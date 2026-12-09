// ─── MeetingRecordPage ────────────────────────────────────────────────────────
// /meetings/:id, the full page drawn in design-reference/meeting-detail.html (step115b Batch 3).
//
// COLD ARRIVAL IS READ, NOT INFERRED: useMeeting(id) fetches the one row, so a refresh or pasted link works, and
// "not found" comes from PGRST116 via error.isNotFound. The breadcrumb returns to /meetings (its filters live in the store).
//
// PERMISSIONS: unchanged. Reschedule (opens the edit form), Cancel meeting, Mark as completed and Edit-type changes
// need canEdit; Delete needs canDelete; Create follow-up task needs canFollowUp. All from useMeetingPermissions.
// MODALS ARE MOUNTED HERE: Reschedule opens MeetingFormModal; Create follow-up task opens TaskFormModal.
import React from 'react'
import { useParams, useNavigate } from 'react-router-dom'

import { useMeetingsStore } from '../stores/meetingsStore.js'
import { useTasksStore } from '../stores/tasksStore.js'
import { useMeeting, useMeetingAttendees, useDeleteMeeting, useUpdateMeeting, useResendInvite } from '../hooks/useMeetings.js'
import { useMeetingTasks } from '../hooks/useTasks.js'
import { useMeetingPermissions } from '../hooks/usePermissions.js'
import { useRoleByName } from '../hooks/useTeam.js'
import { DetailPage } from '../components/ui/DetailPage.jsx'
import { UnauthorizedState } from '../components/ui/UnauthorizedState.jsx'
import { NotFoundCard, ErrorCard, LoadingCard } from '../components/ui/StateCards.jsx'
import { MeetingDetailView } from '../components/meetings/MeetingDetailView.jsx'
import { MeetingFormModal } from '../components/meetings/MeetingFormModal.jsx'
import { TaskFormModal } from '../components/tasks/TaskFormModal.jsx'
import { localISODate, parseLocalDate } from '../lib/dates.js'

const CRUMB = { label: 'Meetings', to: '/meetings' }

export function MeetingRecordPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const { openEditModal } = useMeetingsStore()
  const { openAddModalWithPrefill: openTask } = useTasksStore()
  const { data: meeting, isLoading, isError, error, refetch } = useMeeting(id)
  const deleteMutation = useDeleteMeeting()
  const updateMutation = useUpdateMeeting()
  const { data: tasks = [] } = useMeetingTasks(meeting?.id ?? null)
  const { data: attendeeRows } = useMeetingAttendees(meeting?.id ?? null, { poll: true })
  const resend = useResendInvite(meeting?.id ?? null)
  const perms = useMeetingPermissions(meeting)
  const organizerRole = useRoleByName(meeting?.organizer)

  const setStatus = (status) => updateMutation.mutate({ id: meeting.id, data: { status } })

  // One week after the meeting (or after today when it has no date), as a local calendar date.
  const suggestDueDate = () => {
    const base = parseLocalDate(meeting.scheduledDate) ?? new Date()
    base.setDate(base.getDate() + 7)
    return localISODate(base)
  }

  if (isError && error?.isUnauthorized) return <UnauthorizedState message={error.message} onRetry={refetch} />

  let body
  if (isError && error?.isNotFound) {
    body = <NotFoundCard title="This meeting was not found" actionLabel="Back to meetings" onAction={() => navigate('/meetings')} />
  } else if (isError) {
    body = <ErrorCard title="We could not load this meeting" onRetry={() => refetch()} />
  } else if (isLoading || !meeting) {
    body = <LoadingCard />
  } else {
    body = (
      <MeetingDetailView
        meeting={meeting} attendeeRows={attendeeRows} onResend={(attendeeId) => resend.mutate(attendeeId)} resendingId={resend.isPending ? resend.variables : null} organizerRole={organizerRole} perms={perms} tasks={tasks} busy={updateMutation.isPending}
        onReschedule={() => openEditModal(meeting.id)}
        onCancel={() => { if (window.confirm(`Cancel meeting "${meeting.title}"?`)) setStatus('Cancelled') }}
        onComplete={() => setStatus('Completed')}
        onDelete={() => {
          if (window.confirm(`Delete meeting "${meeting.title}"?`)) deleteMutation.mutate(meeting.id, { onSuccess: () => navigate('/meetings') })
        }}
        onCreateFollowUp={() => openTask({
          relatedType: 'Meeting', relatedId: meeting.id, relatedLabel: meeting.title,
          title: `Follow-up: ${meeting.title}`, dueDate: suggestDueDate(), assignee: meeting.organizer || '', priority: 'Medium',
        })}
      />
    )
  }

  return (
    <>
      <DetailPage crumb={CRUMB} name={meeting?.title ?? 'Meeting'}>{body}</DetailPage>
      <MeetingFormModal />
      <TaskFormModal />
    </>
  )
}

export default MeetingRecordPage
