// ─── Timeline Service ─────────────────────────────────────────────────────────
//
// Builds on the existing activities table (which already has entity_type /
// entity_id / actor / occurred_at). This service adds:
//
//   • getTimelineForEntity()   — full chronological event stream
//   • addNote()                — internal note on any entity
//   • logFollowUp()            — completed follow-up entry
//   • scheduleFollowUp()       — next follow-up date/action
//   • addMeetingNote()         — post-meeting summary
//
// All writes are append-only. History is never modified or deleted.
// The `metadata` JSONB column (added by timeline_patch.sql) stores richer
// payloads that don't fit in the activities.detail text field.

import { supabase }        from '../lib/supabaseClient.js'
import { throwClassified } from '../lib/supabaseErrors.js'

// ── Timeline event types ──────────────────────────────────────────────────────
export const TIMELINE_TYPES = {
  // Existing activity types (from activityService.ACTIVITY_TYPES)
  LEAD_CREATED:        'lead_created',
  LEAD_STAGE_CHANGED:  'lead_stage_changed',
  LEAD_UPDATED:        'lead_updated',
  MEETING_SCHEDULED:   'meeting_scheduled',
  MEETING_COMPLETED:   'meeting_completed',
  MEETING_UPDATED:     'meeting_updated',
  TASK_CREATED:        'task_created',
  TASK_COMPLETED:      'task_completed',
  TASK_REOPENED:       'task_reopened',
  // New timeline types
  NOTE_ADDED:          'note_added',
  FOLLOWUP_LOGGED:     'followup_logged',
  FOLLOWUP_SCHEDULED:  'followup_scheduled',
  MEETING_NOTE_ADDED:  'meeting_note_added',
  // step079 — written by the lead page when a follow-up task is completed / moved.
  FOLLOWUP_DONE:        'followup_done',
  FOLLOWUP_RESCHEDULED: 'followup_rescheduled',
  // Written by the send-email Edge Function under the service-role key, not by
  // this service — the browser is not permitted to assert that a provider
  // accepted a message. Declared here so the timeline can render it.
  EMAIL_SENT:          'email_sent',
}

export const FOLLOWUP_TYPES = ['Call', 'Email', 'Visit', 'Demo', 'Meeting', 'Other']

// ── Field mapper ──────────────────────────────────────────────────────────────
function toApp(row) {
  if (!row) return null
  return {
    id:          row.id,
    type:        row.type,
    actor:       row.actor        ?? '',
    actorId:     row.actor_id     ?? null,
    action:      row.action       ?? '',
    subject:     row.subject      ?? '',
    detail:      row.detail       ?? '',
    entityType:  row.entity_type  ?? null,
    entityId:    row.entity_id    ?? null,
    entityLabel: row.entity_label ?? null,
    metadata:    row.metadata     ?? {},
    occurredAt:  row.occurred_at  ?? '',
  }
}

// ── Read ──────────────────────────────────────────────────────────────────────

/**
 * Full chronological timeline for an entity.
 * When linkedEntityType + linkedEntityId are provided (e.g. a lead converted
 * from a contact), fetches both entities in parallel and merges newest-first.
 * No data is copied or moved — both sets of rows stay where they were written.
 */
export async function getTimelineForEntity(
  entityType,
  entityId,
  limit = 50,
  linkedEntityType = null,
  linkedEntityId   = null,
) {
  const primary = supabase
    .from('activities')
    .select('*')
    .eq('entity_type', entityType)
    .eq('entity_id', String(entityId))
    .order('occurred_at', { ascending: false })
    .limit(limit)

  const linked = (linkedEntityType && linkedEntityId)
    ? supabase
        .from('activities')
        .select('*')
        .eq('entity_type', linkedEntityType)
        .eq('entity_id', String(linkedEntityId))
        .order('occurred_at', { ascending: false })
        .limit(limit)
    : Promise.resolve({ data: [] })

  const [{ data: primaryRows, error }, { data: linkedRows }] =
    await Promise.all([primary, linked])

  if (error) throwClassified(error)

  const all = [
    ...(primaryRows ?? []),
    ...(linkedRows  ?? []),
  ]

  // Merge sort newest-first, deduplicate by id, cap at limit
  return all
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    .filter((row, i, arr) => arr.findIndex((r) => r.id === row.id) === i)
    .slice(0, limit)
    .map(toApp)
}

/**
 * Fetch only notes for an entity (type = 'note_added').
 */
export async function getNotesForEntity(entityType, entityId) {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('entity_type', entityType)
    .eq('entity_id', String(entityId))
    .eq('type', TIMELINE_TYPES.NOTE_ADDED)
    .order('occurred_at', { ascending: false })

  if (error) throwClassified(error)
  return (data ?? []).map(toApp)
}

/**
 * Fetch only follow-up logs for an entity.
 */
export async function getFollowUpsForEntity(entityType, entityId) {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('entity_type', entityType)
    .eq('entity_id', String(entityId))
    .in('type', [TIMELINE_TYPES.FOLLOWUP_LOGGED, TIMELINE_TYPES.FOLLOWUP_SCHEDULED])
    .order('occurred_at', { ascending: false })

  if (error) throwClassified(error)
  return (data ?? []).map(toApp)
}

// ── Write helpers ─────────────────────────────────────────────────────────────

async function insertEvent(payload) {
  const { data, error } = await supabase
    .from('activities')
    .insert(payload)
    .select()
    .single()

  if (error) throwClassified(error)
  return toApp(data)
}

/**
 * Add an internal note to any entity.
 *
 * @param {object} opts
 * @param {string}   opts.entityType   — 'lead'|'opportunity'|'contact'|'meeting'|'task'
 * @param {string}   opts.entityId     — UUID of the entity
 * @param {string}   opts.entityLabel  — display name of the entity
 * @param {string}   opts.body         — note text
 * @param {string}   opts.actorName    — display name of the author
 * @param {string}   [opts.actorId]    — UUID of the author profile
 * @param {'internal'|'shared'} [opts.visibility] — default 'internal'
 */
export async function addNote({
  entityType,
  entityId,
  entityLabel = '',
  body,
  actorName,
  actorId = null,
  visibility = 'internal',
}) {
  return insertEvent({
    type:         TIMELINE_TYPES.NOTE_ADDED,
    actor:        actorName,
    actor_id:     actorId,
    action:       'added a note',
    subject:      entityLabel,
    detail:       body.length > 120 ? body.slice(0, 120) + '…' : body,
    entity_type:  entityType,
    entity_id:    String(entityId),
    entity_label: entityLabel,
    metadata:     { body, visibility },
    occurred_at:  new Date().toISOString(),
  })
}

/**
 * Log a completed follow-up interaction.
 *
 * @param {object} opts
 * @param {string}   opts.entityType
 * @param {string}   opts.entityId
 * @param {string}   opts.entityLabel
 * @param {string}   opts.followupType  — 'Call'|'Email'|'Visit'|'Demo'|'Meeting'|'Other'
 * @param {string}   opts.outcome       — free-text description of what happened
 * @param {string}   [opts.nextFollowupDate] — 'YYYY-MM-DD' for next scheduled follow-up
 * @param {string}   opts.actorName
 * @param {string}   [opts.actorId]
 */
export async function logFollowUp({
  entityType,
  entityId,
  entityLabel = '',
  followupType,
  outcome,
  nextFollowupDate = null,
  actorName,
  actorId = null,
}) {
  return insertEvent({
    type:         TIMELINE_TYPES.FOLLOWUP_LOGGED,
    actor:        actorName,
    actor_id:     actorId,
    action:       `logged a ${followupType.toLowerCase()} follow-up`,
    subject:      entityLabel,
    detail:       outcome.length > 120 ? outcome.slice(0, 120) + '…' : outcome,
    entity_type:  entityType,
    entity_id:    String(entityId),
    entity_label: entityLabel,
    metadata:     { followupType, outcome, nextFollowupDate },
    occurred_at:  new Date().toISOString(),
  })
}

/**
 * Record a planned next follow-up date/action.
 */
export async function scheduleFollowUp({
  entityType,
  entityId,
  entityLabel = '',
  followupType,
  scheduledDate,
  notes = '',
  actorName,
  actorId = null,
}) {
  return insertEvent({
    type:         TIMELINE_TYPES.FOLLOWUP_SCHEDULED,
    actor:        actorName,
    actor_id:     actorId,
    action:       `scheduled a ${followupType.toLowerCase()} follow-up`,
    subject:      entityLabel,
    detail:       `Due: ${scheduledDate}${notes ? ` — ${notes}` : ''}`,
    entity_type:  entityType,
    entity_id:    String(entityId),
    entity_label: entityLabel,
    metadata:     { followupType, scheduledDate, notes },
    occurred_at:  new Date().toISOString(),
  })
}

/**
 * Add a post-meeting summary with decisions and next actions.
 *
 * @param {object} opts
 * @param {string}   opts.entityId      — meeting UUID
 * @param {string}   opts.entityLabel   — meeting title
 * @param {string}   opts.summary       — overall meeting summary
 * @param {string}   [opts.decisions]   — decisions made
 * @param {string}   [opts.nextActions] — agreed next steps
 * @param {string[]} [opts.attendees]   — list of attendee names
 * @param {string}   opts.actorName
 * @param {string}   [opts.actorId]
 */
export async function addMeetingNote({
  entityId,
  entityLabel = '',
  summary,
  decisions = '',
  nextActions = '',
  attendees = [],
  actorName,
  actorId = null,
}) {
  return insertEvent({
    type:         TIMELINE_TYPES.MEETING_NOTE_ADDED,
    actor:        actorName,
    actor_id:     actorId,
    action:       'added meeting notes',
    subject:      entityLabel,
    detail:       summary.length > 120 ? summary.slice(0, 120) + '…' : summary,
    entity_type:  'meeting',
    entity_id:    String(entityId),
    entity_label: entityLabel,
    metadata:     { summary, decisions, nextActions, attendees },
    occurred_at:  new Date().toISOString(),
  })
}

// ── step079: the lead page's "Add activity" dialog ────────────────────────────
//
// WHY THESE ARE NEW FUNCTIONS: addNote() / logFollowUp() stamp occurred_at = now
// and have no room for a separate Outcome line or a back-dated activity. These
// write the SAME event types (note_added, followup_logged) so every existing
// reader still classifies them, with extra metadata:
//
//   metadata.outcome / body   the Description text (the original contract)
//   metadata.result           the dialog's Outcome line
//   metadata.nextFollowupDate the follow-up date, if one was set
//   metadata.followupTaskId   the follow-up TASK that was created for it
//   metadata.files            names of files attached in the same save
//   metadata.hasTime          false when the activity was back-dated (the
//                             time-of-day is synthetic, so the UI hides it)

const localDay = (d) => {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Today → now (time is real). Any other day → noon local (time is synthetic). */
export function occurredAtFor(date, time = '') {
  const today = localDay(new Date())
  // step118: the dialog's When field gives a real time of day ('HH:MM', local): keep it exactly.
  if (date && /^\d{2}:\d{2}$/.test(time || '')) {
    const [y, m, d] = date.split('-').map(Number)
    const [hh, mm] = time.split(':').map(Number)
    return { iso: new Date(y, m - 1, d, hh, mm, 0).toISOString(), hasTime: true }
  }
  if (!date || date === today) return { iso: new Date().toISOString(), hasTime: true }
  const [y, m, d] = date.split('-').map(Number)
  return { iso: new Date(y, m - 1, d, 12, 0, 0).toISOString(), hasTime: false }
}

const clip = (s) => (s.length > 120 ? s.slice(0, 120) + '…' : s)

/**
 * One activity entry. kind: 'Note' | 'Call' | 'Meeting' | 'Email' | 'Visit'.
 * Note → note_added. Everything else → followup_logged with followupType = kind.
 */
export async function logActivityEntry({
  entityType, entityId, entityLabel = '', kind, description = '', result = '',
  activityDate = null, activityTime = '', emailSubject = '', nextFollowupDate = null, followupTaskId = null, files = [], offerVersion = null,
  actorName, actorId = null,
}) {
  const { iso, hasTime } = occurredAtFor(activityDate, activityTime)
  const common = {
    actor: actorName, actor_id: actorId, subject: entityLabel,
    entity_type: entityType, entity_id: String(entityId), entity_label: entityLabel,
    occurred_at: iso,
  }
  const extra = {
    result, nextFollowupDate, followupTaskId, files, hasTime,
    createdAt: new Date().toISOString(),
    // step117a2: the offer version an email carried (stored in the activity's existing metadata JSON; no column needed).
    ...(Number(offerVersion) > 0 ? { offerVersion: Number(offerVersion) } : {}),
    // step118: an Email carries its subject (stored in the same metadata JSON; no column needed).
    ...(kind === 'Email' && String(emailSubject).trim() ? { subject: String(emailSubject).trim() } : {}),
  }
  const text = description || result || (files.length ? `Attached: ${files.join(', ')}` : '')

  if (kind === 'Note') {
    return insertEvent({
      ...common, type: TIMELINE_TYPES.NOTE_ADDED, action: 'added a note', detail: clip(text),
      metadata: { body: description, visibility: 'internal', ...extra },
    })
  }
  return insertEvent({
    ...common, type: TIMELINE_TYPES.FOLLOWUP_LOGGED,
    action: `logged a ${kind.toLowerCase()}`, detail: clip(text),
    metadata: { followupType: kind, outcome: description, ...extra },
  })
}

/** "Follow-up done" / "Follow-up rescheduled" row on the lead's history. */
export async function logFollowUpStatus({
  entityType, entityId, entityLabel = '', status, followupType = '', dueDate = '', newDate = '',
  followupTaskId = null, actorName, actorId = null,
}) {
  const done = status === 'done'
  const what = followupType && followupType !== 'Follow-up' ? `${followupType} follow-up` : 'Follow-up'
  return insertEvent({
    type:         done ? TIMELINE_TYPES.FOLLOWUP_DONE : TIMELINE_TYPES.FOLLOWUP_RESCHEDULED,
    actor:        actorName,
    actor_id:     actorId,
    action:       done ? 'completed a follow-up' : 'rescheduled a follow-up',
    subject:      entityLabel,
    detail:       done
      ? `${what} done${dueDate ? ` (was due ${dueDate})` : ''}`
      : `${what} moved ${dueDate ? `from ${dueDate} ` : ''}to ${newDate}`,
    entity_type:  entityType,
    entity_id:    String(entityId),
    entity_label: entityLabel,
    metadata:     { followupType, dueDate, newDate, followupTaskId },
    occurred_at:  new Date().toISOString(),
  })
}

// ── step104: a History note written by the CSV importer ───────────────────────
// The SAME note_added event the Add activity dialog writes, so the lead page shows it with
// no changes. Differences: the date is the one from the file (a calendar day at 12:00
// Asia/Dhaka, so hasTime is false and the UI hides the synthetic time), and
// metadata.imported = true marks it (metadata is free-form JSON; no new column).
export async function logImportedNote({
  entityType, entityId, entityLabel = '', body, occurredAt, hasTime = false, actorName, actorId = null,
}) {
  return insertEvent({
    type: TIMELINE_TYPES.NOTE_ADDED, actor: actorName, actor_id: actorId ? String(actorId) : null,
    action: 'added a note', subject: entityLabel, detail: clip(body),
    entity_type: entityType, entity_id: String(entityId), entity_label: entityLabel,
    occurred_at: occurredAt,
    metadata: { body, visibility: 'internal', hasTime, imported: true, createdAt: new Date().toISOString() },
  })
}
