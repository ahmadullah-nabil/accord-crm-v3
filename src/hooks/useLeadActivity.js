// ─── useLeadActivity ──────────────────────────────────────────────────────────
//
// step079. Everything the lead page WRITES, in one hook, built on the existing
// services and hooks (no new tables, no new policies):
//
//   saveActivity   Add activity dialog:
//                    files  → attachments (uploaded to the lead; names also kept
//                             on the entry)
//                    follow-up date → a TASK (type Follow-up, or Call), through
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
import { useUploadAttachments } from './useAttachments.js'
import { timelineKeys } from './useTimeline.js'
import { logActivityEntry, logFollowUpStatus } from '../services/timelineService.js'
import { todayLocal } from '../lib/dates.js'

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
  const { upload } = useUploadAttachments(entityType, record?.id)

  const actor = { actorName: user?.name ?? '', actorId: user?.id ?? null }

  // New rows show up at once: prepend to the cache, and re-sync in the background.
  const push = (event) => {
    qc.setQueryData(timelineKeys.entity(entityType, record.id, null), (old = []) => [event, ...old])
    qc.invalidateQueries({ queryKey: ['timeline', entityType, record.id] })
  }

  /**
   * @returns {Promise<{ok:true, entryId?:string} | {ok:false, uploaded:string[], remaining:File[]}>}
   * Throws on a write error (the dialog shows the message).
   */
  const saveActivity = async ({
    kind, date, description, result, followUpDate, followUpType, files = [], alreadyUploaded = [],
  }) => {
    const names = [...alreadyUploaded]
    if (files.length) {
      const done = await upload(files)
      names.push(...done.map((d) => d.filename))
      if (done.length < files.length) {
        const remaining = files.filter((f) => !done.some((d) => d.filename === f.name))
        return { ok: false, uploaded: names, remaining }
      }
    }

    let taskId = null
    if (followUpDate) {
      const task = await createTask.mutateAsync({
        title:        `${followUpType} follow-up — ${shortName}`,
        description:  (result || description || '').slice(0, 500),
        type:         followUpType === 'Call' ? 'Call' : 'Follow-up',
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
    if ((description || '').trim() || (result || '').trim() || names.length) {
      const ev = await logActivityEntry({
        entityType, entityId: record.id, entityLabel: label, kind,
        description: (description || '').trim(), result: (result || '').trim(),
        activityDate: date || todayLocal(), nextFollowupDate: followUpDate || null,
        followupTaskId: taskId, files: names, ...actor,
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
