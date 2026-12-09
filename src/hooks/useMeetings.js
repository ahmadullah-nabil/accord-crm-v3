// ─── Meetings React Query Hooks ───────────────────────────────────────────────
//
// All data operations for the Meetings module go through these hooks.
// They delegate to meetingsService.js (Supabase) — UI components are unchanged.
//
// Auth guard
// ──────────
// Every query is gated on isAuthenticated. This prevents any request from
// firing before authStore.initialize() restores the Supabase session,
// which would cause RLS to reject it and show a spurious error state.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import {
  getMeetings,
  getMeetingById,
  insertMeeting,
  patchMeeting,
  removeMeeting,
} from '../services/meetingsService.js'
import { getMeetingAttendeeRows, syncMeetingAttendees } from '../services/meetingAttendeesService.js'
import { historyTarget } from '../lib/meetingAttendees.js'
import { syncInvites, resendInvite, cancelInvites, resendPending, retryReminder } from '../services/meetingInvitesService.js'
import { toast } from '../stores/toastStore.js'
import { logActivity, ACTIVITY_TYPES } from '../services/activityService.js'
import {
  notifyMeetingScheduled,
  resolveNotificationRecipient,
} from '../services/notificationsService.js'
import { useInvalidateActivities }      from './useActivities.js'
import { ownershipStamp }               from '../lib/users.js'

// ── Stable query keys ─────────────────────────────────────────────────────────
export const meetingKeys = {
  all:    () => ['meetings'],
  detail: (id) => ['meetings', id],
  attendees: (id) => ['meetings', id, 'attendees'],
}

// ── useMeetings — fetch list ──────────────────────────────────────────────────
export function useMeetings() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  return useQuery({
    queryKey: meetingKeys.all(),
    queryFn:  getMeetings,
    staleTime: 1000 * 60 * 2,
    enabled:   isAuthenticated,
  })
}

// ── useMeeting — fetch one ────────────────────────────────────────────────────
export function useMeeting(id) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  return useQuery({
    queryKey: meetingKeys.detail(id),
    queryFn:  () => getMeetingById(id),
    enabled:  isAuthenticated && Boolean(id),
    staleTime: 1000 * 60 * 2,
  })
}

// ── useMeetingAttendees — the people on one meeting (rows of meeting_attendees) ──
export function useMeetingAttendees(id, { poll = false } = {}) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return useQuery({
    queryKey: meetingKeys.attendees(id),
    queryFn:  () => getMeetingAttendeeRows(id),
    enabled:  isAuthenticated && Boolean(id),
    staleTime: 1000 * 30,
    // step116 Batch 3: while the meeting page is open, look again every 30 seconds so an answer that just arrived appears
    // (no realtime). The default refetchIntervalInBackground=false means a hidden tab does not poll.
    refetchInterval: poll ? 30 * 1000 : false,
  })
}

// What the last save did about invitations, keyed by the meeting object the mutation returned (so the object itself
// stays a plain meeting). Read by onSuccess to write the History line.
const inviteOutcomes = new WeakMap()

const names = (rs) => rs.map((r) => r.name || r.email).filter(Boolean)
const plural = (n, one, many) => (n === 1 ? one : many)

/** Say what happened, in plain words. A failure is never silent: every failed person is named. */
function announceInvites(res) {
  const failed = res.results.filter((r) => r.status === 'failed')
  const sent = res.results.filter((r) => r.status === 'sent')
  const cancelFailed = res.removed.filter((r) => r.error)
  if (failed.length) {
    toast.error(`Saved. Not sent to ${names(failed).join(', ')}: ${failed[0].error} Open the meeting and press Retry.`)
  } else if (cancelFailed.length) {
    toast.error(`Removed ${names(cancelFailed).join(', ')}, but their cancellation email was not sent: ${cancelFailed[0].error}`)
  } else if (sent.length) {
    const cancels = sent.every((r) => r.action === 'cancel')
    toast.success(cancels ? `Cancellation sent to ${sent.length} ${plural(sent.length, 'person', 'people')}.` : `Invitation ${sent.some((r) => r.action === 'update') ? 'update ' : ''}sent to ${sent.length} ${plural(sent.length, 'person', 'people')}.`)
  }
}

/**
 * After the meeting row is saved: store the attendees, then hand the rest to the invitation function.
 * The meeting is ALREADY saved when this runs, so nothing here may fail the save over an EMAIL:
 *   - attendees not stored            -> partial error (the dialog says so and offers Close, not a second Save)
 *   - invitation function unreachable -> a toast; each person shows "Not sent - Retry" on the meeting page
 *   - one person's email failed       -> that person is named in a toast and marked "Not sent"
 */
async function afterMeetingSaved(meeting, attendeeList, { skipInvites = false } = {}) {
  let removeIds = []
  if (Array.isArray(attendeeList)) {
    try {
      removeIds = (await syncMeetingAttendees(meeting.id, attendeeList)).removeIds
    } catch (err) {
      const e = new Error(`The meeting was saved, but its attendees were not: ${err?.message || 'unknown error'} Open the meeting and edit it to add them again.`)
      e.partial = true
      e.originalError = err?.originalError ?? err
      throw e
    }
  }
  if (skipInvites) {
    // Cancel dialog, "Email the attendees" unticked: no email goes out now, and the function records everyone as already told,
    // so saving this cancelled meeting again later cannot email them a cancellation either.
    try { await cancelInvites(meeting.id, { notify: false }) }
    catch (err) { toast.error(`The meeting is cancelled and nobody was emailed, but this could not be recorded: ${err?.message || 'unknown error'} Saving it again could still email the cancellation.`) }
    return
  }
  const cancelling = meeting.status === 'Cancelled'
  const hasPeople = Array.isArray(attendeeList) ? attendeeList.length > 0 || removeIds.length > 0 : cancelling
  if (!hasPeople) return
  try {
    const res = await syncInvites(meeting.id, removeIds)
    announceInvites(res)
    inviteOutcomes.set(meeting, res)
  } catch (err) {
    toast.error(`Saved, but invitations were not sent: ${err?.message || 'unknown error'} ${removeIds.length ? 'People you removed are still on the meeting. ' : ''}Open the meeting and press Retry.`)
  }
}

/** One History line for what the invitations did: sent / updated / cancelled. Same pattern as the create path. */
function logInviteHistory(meeting, invalidateAct) {
  const res = inviteOutcomes.get(meeting)
  const sent = res?.results?.filter((r) => r.status === 'sent') ?? []
  if (!sent.length) return
  const cancelled = sent.every((r) => r.action === 'cancel')
  const updated = sent.some((r) => r.action === 'update')
  const authUser = useAuthStore.getState().user
  // On the related lead / client's History when there is one (Batch 3 fix), otherwise on the meeting. metadata.engine marks it
  // so the History table shows it as a system line.
  const target = historyTarget(meeting)
  logActivity({
    type:        ACTIVITY_TYPES.MEETING_UPDATED,
    actor:       authUser?.name ?? 'Unknown',
    actorId:     authUser?.id   ?? null,
    action:      cancelled ? 'cancelled meeting' : updated ? 'rescheduled meeting' : 'sent invitations for meeting',
    subject:     meeting.title,
    detail:      `${sent.length} ${plural(sent.length, 'person', 'people')}`,
    entityType:  target.type,
    entityId:    target.id,
    entityLabel: target.label,
    metadata:    { engine: true, meetingId: meeting.id },
  }).then(() => {
    invalidateAct(target.type, target.id)
  })
}

/** Throws (so the delete is refused) if someone was invited and their cancellation could not be sent. */
async function cancelInvitedPeopleBeforeDelete(id) {
  const rows = await getMeetingAttendeeRows(id)
  const invited = rows.filter((r) => r.last_invited_at && r.last_invite_method !== 'CANCEL')
  if (!invited.length) return
  let res
  try {
    res = await cancelInvites(id)
  } catch (err) {
    throw new Error(`The meeting was not deleted: its attendees could not be told it is cancelled (${err?.message || 'unknown error'}). Try again.`)
  }
  const failed = res.results.filter((r) => r.status === 'failed')
  if (failed.length) throw new Error(`The meeting was not deleted: the cancellation was not sent to ${names(failed).join(', ')} (${failed[0].error}). It is now marked Cancelled; fix the email setup and delete it again.`)
}

// ── useResendInvite — one person again ("Resend", or "Retry" after a failed send) ──
export function useResendInvite(meetingId) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (attendeeId) => resendInvite(meetingId, attendeeId),
    onSuccess: (res) => {
      const r = res?.results?.[0]
      if (r?.status === 'failed') toast.error(`Not sent to ${r.name || r.email}: ${r.error}`)
      else toast.success(`Invitation sent to ${r?.name || r?.email || 'the attendee'}.`)
    },
    onError: (err) => toast.error(err?.message || 'Could not send. Please try again.'),
    onSettled: () => qc.invalidateQueries({ queryKey: meetingKeys.attendees(meetingId) }),
  })
}

// ── useResendPending — the header Resend: everyone who has not answered ──────────
export function useResendPending(meetingId) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => resendPending(meetingId),
    onSuccess: (res) => {
      const failed = (res?.results ?? []).filter((r) => r.status === 'failed')
      const skipped = res?.skipped ?? []
      const sent = res?.sent ?? 0
      if (failed.length) toast.error(`Not sent to ${names(failed).join(', ')}: ${failed[0].error}`)
      if (sent) toast.success(`Invitation sent again to ${sent} ${plural(sent, 'person', 'people')}.`)
      if (skipped.length) toast.success(`${names(skipped).join(', ')} ${skipped.length === 1 ? 'was' : 'were'} sent an invitation less than a minute ago, so ${skipped.length === 1 ? 'was' : 'were'} skipped.`)
      if (!sent && !failed.length && !skipped.length) toast.success('Everyone has already answered.')
    },
    onError: (err) => toast.error(err?.message || 'Could not send. Please try again.'),
    onSettled: () => qc.invalidateQueries({ queryKey: meetingKeys.attendees(meetingId) }),
  })
}

// ── useRetryReminder — Retry on a reminder that failed ────────────────────────
export function useRetryReminder(meetingId) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (attendeeId) => retryReminder(meetingId, attendeeId),
    onSuccess: (res) => {
      const r = res?.results?.[0]
      if (r?.status === 'failed') toast.error(`Reminder not sent to ${r.name || r.email}: ${r.error}`)
      else toast.success(`Reminder sent to ${r?.name || r?.email || 'the attendee'}.`)
    },
    onError: (err) => toast.error(err?.message || 'Could not send. Please try again.'),
    onSettled: () => qc.invalidateQueries({ queryKey: meetingKeys.attendees(meetingId) }),
  })
}

// ── useCreateMeeting ──────────────────────────────────────────────────────────
export function useCreateMeeting() {
  const qc            = useQueryClient()
  const invalidateAct = useInvalidateActivities()

  return useMutation({
    // Wrap insertMeeting to stamp createdBy from the current auth user
    mutationFn: async ({ attendeeList, ...payload }) => {
      const authUser = useAuthStore.getState().user
      const { createdBy } = ownershipStamp(authUser)
      const created = await insertMeeting({ ...payload, createdBy })
      await afterMeetingSaved(created, attendeeList)
      return created
    },
    onSuccess: (newMeeting) => {
      // Prepend to list cache — no extra round-trip
      qc.setQueryData(meetingKeys.all(), (old = []) => [newMeeting, ...old])
      qc.invalidateQueries({ queryKey: meetingKeys.attendees(newMeeting.id) })
      logInviteHistory(newMeeting, invalidateAct)

      const authUser = useAuthStore.getState().user
      const actor    = authUser?.name ?? 'Unknown'
      const actorId  = authUser?.id   ?? null
      logActivity({
        type:        ACTIVITY_TYPES.MEETING_SCHEDULED,
        actor,
        actorId,
        action:      'scheduled meeting',
        subject:     newMeeting.title,
        detail:      newMeeting.relatedLabel
                       ? `Re: ${newMeeting.relatedLabel}`
                       : newMeeting.scheduledDate ?? '',
        entityType:  'meeting',
        entityId:    newMeeting.id,
        entityLabel: newMeeting.title,
      }).then(() => {
        invalidateAct('meeting', newMeeting.id)
        if (newMeeting.relatedType === 'Lead' && newMeeting.relatedId) {
          invalidateAct('lead', newMeeting.relatedId)
        }
        // step045. Without this the deal's Timeline tab keeps its cached copy
        // and the meeting you just scheduled is absent until a hard reload —
        // which reads as the write having failed.
        if (newMeeting.relatedType === 'Opportunity' && newMeeting.relatedId) {
          invalidateAct('opportunity', newMeeting.relatedId)
        }
      })

      // Notify the organizer. Only the organizer is notified: notifyMeetingScheduled
      // takes a single recipientId, and fanning out to the participants[] array
      // would be a new feature rather than wiring an existing helper.
      resolveNotificationRecipient(newMeeting.organizer, actorId)
        .then((recipientId) => {
          if (!recipientId) return          // no organizer, unknown, or self
          return notifyMeetingScheduled({
            recipientId,
            actorName:     actor,
            actorId,
            meetingTitle:  newMeeting.title,
            meetingId:     newMeeting.id,
            scheduledDate: newMeeting.scheduledDate ?? null,
          })
        })
        .catch((err) => console.warn('[useMeetings] meeting notify failed:', err?.message))
    },
    onError: () => {
      // Re-sync on failure
      qc.invalidateQueries({ queryKey: meetingKeys.all() })
    },
  })
}

// ── useUpdateMeeting ──────────────────────────────────────────────────────────
export function useUpdateMeeting() {
  const qc            = useQueryClient()
  const invalidateAct = useInvalidateActivities()

  return useMutation({
    mutationFn: async ({ id, skipInvites = false, data: { attendeeList, ...data } }) => {
      const updated = await patchMeeting(id, data)
      await afterMeetingSaved(updated, attendeeList, { skipInvites })
      return updated
    },
    onSuccess: (updated) => {
      // Captured before the cache overwrite so the comparison below is honest.
      const previousOrganizer =
        (qc.getQueryData(meetingKeys.all()) ?? []).find((m) => m.id === updated.id)?.organizer ?? ''

      qc.setQueryData(meetingKeys.all(), (old = []) =>
        old.map((m) => (m.id === updated.id ? updated : m))
      )
      // Also refresh the detail cache so the drawer shows fresh data
      qc.setQueryData(meetingKeys.detail(updated.id), updated)
      qc.invalidateQueries({ queryKey: meetingKeys.attendees(updated.id) })
      logInviteHistory(updated, invalidateAct)

      // Handing the meeting to a different organizer is the same business event
      // from the new organizer's point of view, so it reuses the same helper.
      // A reschedule or a note edit that leaves the organizer alone notifies nobody.
      if (updated.organizer && updated.organizer !== previousOrganizer) {
        const authUser = useAuthStore.getState().user
        const actorId  = authUser?.id   ?? null
        const actor    = authUser?.name ?? 'Unknown'

        resolveNotificationRecipient(updated.organizer, actorId)
          .then((recipientId) => {
            if (!recipientId) return
            return notifyMeetingScheduled({
              recipientId,
              actorName:     actor,
              actorId,
              meetingTitle:  updated.title,
              meetingId:     updated.id,
              scheduledDate: updated.scheduledDate ?? null,
            })
          })
          .catch((err) => console.warn('[useMeetings] organizer change notify failed:', err?.message))
      }

      // Log activity if status changed to Completed
      if (updated.status === 'Completed') {
        const authUser = useAuthStore.getState().user
        const actor   = authUser?.name ?? 'Unknown'
        const actorId = authUser?.id   ?? null
        // Batch 4: on the related lead / client's History (the design says so), as a quiet system line; otherwise on the meeting.
        const target = historyTarget(updated)
        const excerpt = (updated.outcomeNotes || '').trim().replace(/\s+/g, ' ').slice(0, 140)
        logActivity({
          type:        ACTIVITY_TYPES.MEETING_COMPLETED,
          actor,
          actorId,
          action:      'completed meeting',
          subject:     updated.title,
          detail:      excerpt,
          entityType:  target.type,
          entityId:    target.id,
          entityLabel: target.label,
          metadata:    { engine: true, meetingId: updated.id },
        }).then(() => { invalidateAct(target.type, target.id); if (target.type !== 'meeting') invalidateAct('meeting', updated.id) })
      }
    },
    onError: () => {
      qc.invalidateQueries({ queryKey: meetingKeys.all() })
    },
  })
}

// ── useLeadMeetings — meetings linked to a specific lead ──────────────────────
// Uses the SAME queryKey as useMeetings() so it shares the React Query cache.
// When useCreateMeeting / useDeleteMeeting update ['meetings'], this hook's
// `select` re-runs automatically — no separate fetch, no stale data.
//
// relatedType is stored as 'Lead' (capital L) in the DB to match RELATED_TYPES.
export function useLeadMeetings(leadId) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  return useQuery({
    queryKey: meetingKeys.all(),           // same key = shared cache entry
    queryFn:  getMeetings,
    staleTime: 1000 * 60 * 2,
    enabled:   isAuthenticated && Boolean(leadId),
    select: (meetings) =>
      meetings
        .filter((m) => m.relatedId === String(leadId) && m.relatedType === 'Lead')
        .sort((a, b) => {
          // Newest first: combine date + time for accurate sort
          const at = `${a.scheduledDate || ''}T${a.scheduledTime || ''}`
          const bt = `${b.scheduledDate || ''}T${b.scheduledTime || ''}`
          return bt.localeCompare(at)
        }),
  })
}

// step085. Meetings linked to a client — matches useLeadMeetings on 'Client'
// (meetings.related_type is free text, same as tasks). Shares the same cache.
export function useClientMeetings(clientId) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  return useQuery({
    queryKey: meetingKeys.all(),
    queryFn:  getMeetings,
    staleTime: 1000 * 60 * 2,
    enabled:   isAuthenticated && Boolean(clientId),
    select: (meetings) =>
      meetings
        .filter((m) => m.relatedId === String(clientId) && m.relatedType === 'Client')
        .sort((a, b) => {
          const at = `${a.scheduledDate || ''}T${a.scheduledTime || ''}`
          const bt = `${b.scheduledDate || ''}T${b.scheduledTime || ''}`
          return bt.localeCompare(at)
        }),
  })
}

export function useContactMeetings(contactId) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  return useQuery({
    queryKey: meetingKeys.all(),
    queryFn:  getMeetings,
    staleTime: 1000 * 60 * 2,
    enabled:   isAuthenticated && Boolean(contactId),
    select: (meetings) =>
      meetings
        .filter((m) => m.relatedId === String(contactId) && m.relatedType === 'Contact')
        .sort((a, b) => {
          const at = `${a.scheduledDate || ''}T${a.scheduledTime || ''}`
          const bt = `${b.scheduledDate || ''}T${b.scheduledTime || ''}`
          return bt.localeCompare(at)
        }),
  })
}

// ── useOpportunityMeetings — meetings linked to a specific deal ───────────────
//
// step045. The third per-entity variant, identical in shape to the two above so
// the deal record reads its meetings the same way a lead does.
//
// This hook is why 'Opportunity' had to go into RELATED_TYPES first. A filter
// is only half a link: writing the correct relatedType is useless if nothing
// reads it back, and reading is useless if the form cannot produce the value.
export function useOpportunityMeetings(oppId) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  return useQuery({
    queryKey: meetingKeys.all(),
    queryFn:  getMeetings,
    staleTime: 1000 * 60 * 2,
    enabled:   isAuthenticated && Boolean(oppId),
    select: (meetings) =>
      meetings
        .filter((m) => m.relatedId === String(oppId) && m.relatedType === 'Opportunity')
        .sort((a, b) => {
          const at = `${a.scheduledDate || ''}T${a.scheduledTime || ''}`
          const bt = `${b.scheduledDate || ''}T${b.scheduledTime || ''}`
          return bt.localeCompare(at)
        }),
  })
}

// ── useDeleteMeeting ──────────────────────────────────────────────────────────
export function useDeleteMeeting() {
  const qc = useQueryClient()

  return useMutation({
    // step116: a meeting that people were invited to is cancelled first (they get the cancellation), THEN deleted. If a
    // cancellation cannot be sent, the meeting is NOT deleted: deleting it would leave the event in their calendars.
    mutationFn: async (id) => {
      await cancelInvitedPeopleBeforeDelete(id)
      return removeMeeting(id)
    },

    // Optimistic: remove from list immediately
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: meetingKeys.all() })
      const previous = qc.getQueryData(meetingKeys.all())
      qc.setQueryData(meetingKeys.all(), (old = []) =>
        old.filter((m) => m.id !== id)
      )
      return { previous }
    },

    // Roll back on Supabase error
    onError: (_err, _id, context) => {
      if (context?.previous) {
        qc.setQueryData(meetingKeys.all(), context.previous)
      }
    },

    // Always clean up and re-validate
    onSettled: (_data, _err, id) => {
      qc.removeQueries({ queryKey: meetingKeys.detail(id) })
      qc.invalidateQueries({ queryKey: meetingKeys.all() })
    },
  })
}
