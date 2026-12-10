// ─── useLeadActivity ──────────────────────────────────────────────────────────
//
// step079. Everything the lead page WRITES, in one hook, built on the existing
// services and hooks (no new tables, no new policies):
//
//   saveActivity   Add activity dialog:
//                    step118: kind (Call / Email / Meeting / Note), When, the Email's subject, the text,
//                    an optional offer, and an optional follow-up → a TASK (type Follow-up), through
//                             useCreateTask, so Tasks page / Dashboard / the Next
//                             follow-up line all see it
//                    entry  → activities row (note_added / followup_logged)
//   markDone       task → Completed (useToggleTaskComplete) + "Follow-up done" row
//   reschedule     task.dueDate (useUpdateTask) + "Follow-up rescheduled" row
//
// Order inside saveActivity: files, then the task, then the entry — so the
// entry can point at the task (metadata.followupTaskId) and name the files. If
// any file fails nothing else is written and the dialog stays open.

import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../stores/authStore.js'
import { useCreateTask, useToggleTaskComplete, useUpdateTask } from './useTasks.js'
import { timelineKeys } from './useTimeline.js'
import { logActivityEntry, logFollowUpStatus } from '../services/timelineService.js'
import { todayLocal } from '../lib/dates.js'
import { reviseLeadOffer, stampVersionSentDate } from '../services/leadOffersService.js'
import { offerKeys } from './useLeadOffers.js'
import { useLeadsStore } from '../stores/leadsStore.js'

/** The lead page's actions — unchanged behaviour; see useRecordActivityActions. */
export function useLeadActivityActions(lead) {
  return useRecordActivityActions({
    record:      lead,
    entityType:  'lead',
    relatedType: 'Lead',
    label:       lead ? `${lead.name || ''}${lead.name && lead.company ? ' — ' : ''}${lead.company || ''}` : '',
    shortName:   lead ? (lead.company || lead.name) : '',
    assignee:    lead?.assignee || '',
  })
}

/**
 * step085: the same actions for any record page. The lead page and the client
 * page both call this; only the entity names differ.
 *   entityType   activities.entity_type / attachments.related_type ('lead', 'client')
 *   relatedType  tasks.related_type ('Lead', 'Client')
 *   label        "Person — Company" / the client name (activity subject, task label)
 *   shortName    used in the follow-up task title
 *   assignee     default owner of a follow-up task
 */
export function useRecordActivityActions({ record, entityType, relatedType, label, shortName, assignee }) {
  const qc   = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const createTask = useCreateTask()
  const toggle     = useToggleTaskComplete()
  const updateTask = useUpdateTask()

  const actor = { actorName: user?.name ?? '', actorId: user?.id ?? null }

  // New rows show up at once: prepend to the cache, and re-sync in the background.
  const push = (event) => {
    qc.setQueryData(timelineKeys.entity(entityType, record.id, null), (old = []) => [event, ...old])
    qc.invalidateQueries({ queryKey: ['timeline', entityType, record.id] })
  }

  /**
   * @returns {Promise<{ok:true, entryId?:string, taskId?:string}>}
   * Throws on a write error (the dialog shows the message).
   */
  const saveActivity = async ({
    kind, date, time = '', subject = '', description, followUpDate, followUpTitle = '', offer = null,
  }) => {

    // step117a2 (B1): an email that carries an offer. A NEW version is made first (revise_lead_offer, dated with the email's date);
    // an EXISTING version only gets the email's date when it has none yet (B3). A failure here stops everything: no activity is written.
    let offerVersion = null
    if (offer && kind === 'Email') {
      if (offer.mode === 'new') {
        const row = await reviseLeadOffer(record.id, { ...offer.payload, sent_date: date || todayLocal() })
        offerVersion = row.version
      } else if (offer.version) {
        offerVersion = offer.version.version
        try { await stampVersionSentDate(record.id, offer.version, date || todayLocal(), offer.currentNumber) }
        catch (err) { throw new Error(`The sent date of version ${offerVersion} could not be set, so nothing was saved: ${err?.message ?? 'try again'}`) }
      }
      qc.invalidateQueries({ queryKey: offerKeys.one(record.id) })
      qc.invalidateQueries({ queryKey: ['timeline'] })
      useLeadsStore.getState().reloadQuiet()
    }

    let taskId = null
    if (followUpDate) {
      const task = await createTask.mutateAsync({
        title:        followUpTitle || `Follow-up, ${shortName}`,
        description:  (description || '').slice(0, 500),
        type:         'Follow-up',
        status:       'Todo',
        priority:     'Medium',
        dueDate:      followUpDate,
        assignee:     assignee || user?.name || '',
        relatedType,
        relatedId:    record.id,
        relatedLabel: label,
      })
      taskId = task.id
    }

    let entryId = null
    if ((description || '').trim() || offerVersion) {
      const ev = await logActivityEntry({
        entityType, entityId: record.id, entityLabel: label, kind,
        description: (description || '').trim(), activityDate: date || todayLocal(), activityTime: time,
        emailSubject: subject, nextFollowupDate: followUpDate || null,
        followupTaskId: taskId, files: [], offerVersion, ...actor,
      })
      push(ev)
      entryId = 'ev' + ev.id
    }
    return { ok: true, entryId, taskId }
  }

  const markDone = async (next) => {
    await toggle.mutateAsync({ id: next.id, currentStatus: next.task.status })
    const ev = await logFollowUpStatus({
      entityType, entityId: record.id, entityLabel: label, status: 'done',
      followupType: next.kind, dueDate: next.due, followupTaskId: next.id, ...actor,
    })
    push(ev)
  }

  const reschedule = async (next, newDate) => {
    await updateTask.mutateAsync({ id: next.id, data: { dueDate: newDate } })
    const ev = await logFollowUpStatus({
      entityType, entityId: record.id, entityLabel: label, status: 'rescheduled',
      followupType: next.kind, dueDate: next.due, newDate, followupTaskId: next.id, ...actor,
    })
    push(ev)
  }

  return { saveActivity, markDone, reschedule }
}
