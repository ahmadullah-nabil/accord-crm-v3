// ─── leadActivity ─────────────────────────────────────────────────────────────
//
// step079. Pure logic behind the lead page's History table, Next follow-up line
// and Add activity dialog. No React, no Supabase — so it is unit-testable.
//
// WHAT FEEDS THE TABLE (nothing new is stored for display):
//   activities   meeting-engine lines (metadata.engine: invitations, answers), note_added, followup_logged (Call/Meeting/Email/Visit entries),
//                followup_scheduled (legacy), followup_done / followup_rescheduled
//                (written by this step), lead_created / lead_updated (system)
//   meetings     real meeting rows for the lead
//   tasks        plain tasks, and follow-up tasks that no entry references
//   emails       email_messages (sent from the app)
//
// A follow-up created from the dialog is a TASK (type Follow-up, or Call). The
// entry that created it stores metadata.followupTaskId, so its Follow-up cell
// takes its overdue state from the task. That task is NOT also listed as its
// own row.

import { localISODate, parseLocalDate } from './dates.js'

// Event type strings (mirrors services/timelineService.js TIMELINE_TYPES; kept
// literal here so this file stays free of the Supabase client).
const T = {
  NOTE: 'note_added', LOGGED: 'followup_logged', SCHEDULED: 'followup_scheduled',
  DONE: 'followup_done', RESCHEDULED: 'followup_rescheduled',
  CREATED: 'lead_created', UPDATED: 'lead_updated', STAGE: 'lead_stage_changed',
}

// step118: the dialog offers four types (design-reference/add-activity.html). 'Visit' entries written before still show in History (KIND_LABEL).
export const ACTIVITY_KINDS  = ['Call', 'Email', 'Meeting', 'Note']

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/** Any date-ish value → local YYYY-MM-DD ('' when unreadable). */
export function toLocalDay(v) {
  if (!v) return ''
  const s = String(v)
  if (DATE_ONLY.test(s)) return s
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) return s.slice(0, 10)   // no zone: already local
  const t = Date.parse(s)
  return Number.isNaN(t) ? '' : localISODate(new Date(t))
}

/** '7 Dec 2026' */
export function formatShortDate(v) {
  const d = parseLocalDate(toLocalDay(v))
  return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
}

/** '14:05' for a real timestamp; '' for date-only input. */
export function formatTime(v) {
  if (!v || DATE_ONLY.test(String(v))) return ''
  const t = Date.parse(String(v).length === 16 ? `${v}:00` : v)
  if (Number.isNaN(t)) return ''
  return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

export function addDays(iso, n) {
  const d = parseLocalDate(iso)
  if (!d) return ''
  d.setDate(d.getDate() + n)
  return localISODate(d)
}

/** Quick-date chips for the follow-up field. 'pick' returns '' (open the picker). */
export const QUICK_DATES = [
  { key: 'tomorrow', label: 'Tomorrow',   days: 1 },
  { key: 'in3',      label: 'In 3 days',  days: 3 },
  { key: 'nextweek', label: 'Next week',  days: 7 },
  { key: 'pick',     label: 'Pick a date', days: null },
]
export function quickDate(key, today) {
  const q = QUICK_DATES.find((x) => x.key === key)
  return q && q.days !== null ? addDays(today, q.days) : ''
}

/** Overdue = has a date, the date is before today, and it is still open. */
export function isOverdue(dueDate, open, today) {
  const d = toLocalDay(dueDate)
  return Boolean(d) && Boolean(open) && d < today
}

/** The kind of a follow-up task, from the title the dialog writes ("Call follow-up — Acme"). */
export function followUpKind(task) {
  const m = /^(Call|Meeting|Email|Visit|Other) follow-up/i.exec(task?.title ?? '')
  if (m) return m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()
  return task?.type === 'Call' ? 'Call' : 'Follow-up'
}

const isFollowUpTask = (t) => t.type === 'Follow-up' || t.type === 'Call'

/** The open follow-up task due soonest (undated ones never count), or null. */
export function nextFollowUp(tasks, today) {
  const open = (tasks ?? [])
    .filter((t) => isFollowUpTask(t) && t.status !== 'Completed' && toLocalDay(t.dueDate))
    .sort((a, b) => toLocalDay(a.dueDate).localeCompare(toLocalDay(b.dueDate)))
  const t = open[0]
  if (!t) return null
  const due = toLocalDay(t.dueDate)
  return { task: t, id: t.id, due, kind: followUpKind(t), overdue: due < today }
}

const ts = (v) => { const t = Date.parse(v); return Number.isNaN(t) ? 0 : t }
const kindOfType = (t) => ({ Call: 'call', Meeting: 'meeting', Email: 'email', Visit: 'visit' }[t] ?? 'followup')

export const KIND_LABEL = {
  note: 'Note', call: 'Call', meeting: 'Meeting', email: 'Email', visit: 'Visit',
  followup: 'Follow-up', task: 'Task', system: 'Update',
}
// Which tab a kind lives under; History shows everything.
const TAB_OF = { note: 'notes', call: 'calls', meeting: 'meetings', email: 'emails' }

/** Build every History row for a lead, newest first. */
export function buildHistoryRows({ events = [], meetings = [], tasks = [], emails = [], today }) {
  const rows = []
  const referenced = new Set()
  const taskById = new Map(tasks.map((t) => [t.id, t]))

  for (const e of events) {
    const m = e.metadata ?? {}
    // hasTime=false marks a back-dated entry whose time-of-day is synthetic.
    const timeKnown = m.hasTime !== false
    const base = { id: 'ev' + e.id, date: e.occurredAt, timeKnown, by: e.actor, source: null, evType: e.type }
    // step116 Batch 3: lines the meetings engine writes on the lead / client (invitations sent, rescheduled, cancelled, and an
    // attendee's answer) show as quiet system lines, like 'lead created'. They are the only meeting events shown here: the
    // meeting's own row below carries its facts, but it cannot say who answered or when invitations went out.
    if (m.engine === true) {
      rows.push({ ...base, kind: 'system', system: true,
        description: `${e.action}${e.subject ? ` "${e.subject}"` : ''}${e.detail ? ` — ${e.detail}` : ''}`,
        outcome: '', files: [], followUp: '', overdue: false })
      continue
    }
    const taskId = m.followupTaskId
    if (taskId) referenced.add(taskId)
    const linkedTask = taskId ? taskById.get(taskId) : null
    // Overdue state exists only when a task backs the date.
    const fu = (date) => ({
      followUp: toLocalDay(date),
      overdue: linkedTask ? isOverdue(date, linkedTask.status !== 'Completed', today) : false,
    })

    if (e.type === T.NOTE) {
      rows.push({ ...base, kind: 'note', description: m.body || e.detail || '',
        outcome: m.result || '', files: m.files ?? [], ...fu(m.nextFollowupDate) })
    } else if (e.type === T.LOGGED) {
      rows.push({ ...base, kind: kindOfType(m.followupType),
        // metadata.outcome holds the description (the original contract);
        // metadata.result holds the dialog's separate Outcome line.
        description: m.outcome || e.detail || '', outcome: m.result || '',
        files: m.files ?? [], offerVersion: Number(m.offerVersion) > 0 ? Number(m.offerVersion) : null,
        subject: typeof m.subject === 'string' ? m.subject : '', ...fu(m.nextFollowupDate) })
    } else if (e.type === T.SCHEDULED) {
      rows.push({ ...base, kind: kindOfType(m.followupType), description: m.notes || e.detail || '',
        outcome: '', files: [], followUp: toLocalDay(m.scheduledDate), overdue: false })
    } else if (e.type === T.DONE || e.type === T.RESCHEDULED) {
      rows.push({ ...base, kind: 'followup', description: e.detail || e.action, outcome: '', files: [],
        followUp: '', overdue: false })
    } else if (e.type === T.CREATED || e.type === T.UPDATED) {
      rows.push({ ...base, kind: 'system', system: true, created: e.type === T.CREATED,
        description: `${e.action}${e.detail ? ` — ${e.detail}` : ''}`, outcome: '', files: [],
        followUp: '', overdue: false })
    }
    else if (e.type === 'client_offboarded' || e.type === 'client_reactivated') {
      // step117b: written by offboard_client / reactivate_client ("Offboarded: Price", "Reactivated"). The System line says how many reminders were closed.
      rows.push({ ...base, kind: 'system', system: true, description: `${e.action}${e.detail ? ` — ${e.detail}` : ''}`,
        outcome: '', files: [], followUp: '', overdue: false })
    }
    // meeting / task / email events are skipped: their own rows carry the facts.
  }

  for (const mt of meetings) {
    rows.push({ id: 'm' + mt.id, kind: 'meeting',
      date: mt.scheduledDate ? `${mt.scheduledDate}${mt.scheduledTime ? 'T' + String(mt.scheduledTime).slice(0, 5) : ''}` : mt.createdAt,
      timeKnown: Boolean(mt.scheduledTime), by: mt.organizer, description: mt.title,
      outcome: mt.status || '', followUp: '', overdue: false, files: [],
      source: { type: 'meeting', id: mt.id }, raw: mt })
  }

  for (const t of tasks) {
    if (referenced.has(t.id)) continue
    const fuTask = isFollowUpTask(t)
    rows.push({ id: 't' + t.id, kind: fuTask ? 'followup' : 'task', date: t.createdAt, timeKnown: false,
      by: t.assignee, description: t.title, outcome: t.status || '',
      followUp: toLocalDay(t.dueDate), overdue: isOverdue(t.dueDate, t.status !== 'Completed', today),
      files: [], source: { type: 'task', id: t.id }, raw: t })
  }

  for (const em of emails) {
    rows.push({ id: 'e' + em.id, kind: 'email', date: em.sentAt, timeKnown: true,
      by: em.fromName || em.fromEmail, description: em.subject || '(no subject)',
      outcome: em.status || '', followUp: '', overdue: false, files: [], source: null })
  }

  for (const r of rows) {
    r.tab = TAB_OF[r.kind] ?? null
    r.day = toLocalDay(r.date)
    r.time = r.timeKnown ? formatTime(r.date) : ''
  }
  rows.sort((a, b) => ts(b.date) - ts(a.date))
  return rows
}

/** Rows for one tab ('history' = all), optionally without system updates. */
export function rowsForTab(rows, tab, hideSystem) {
  return rows.filter((r) => (tab === 'history' || r.tab === tab) && !(hideSystem && r.system))
}

/** Counts per tab (history respects hideSystem). */
export function tabCounts(rows, hideSystem) {
  const c = { history: rows.filter((r) => !(hideSystem && r.system)).length,
              calls: 0, meetings: 0, emails: 0, notes: 0 }
  for (const r of rows) if (r.tab) c[r.tab] += 1
  return c
}

/** A column is shown only when at least one row has data for it. */
export function visibleColumns(rows) {
  const has = (k) => rows.some((r) => r[k] !== undefined && r[k] !== null && String(r[k]).trim() !== '')
  return { by: has('by'), followUp: has('followUp'), outcome: has('outcome') }
}

// ── step118: the Add activity dialog's rules (pure) ──────────────────────────
/** The label of the one big text box, per type (design-reference/add-activity.html). */
export const DESCRIPTION_LABEL = { Call: 'What was said', Email: 'What was sent', Meeting: 'What happened', Note: 'Note' }

/** The follow-up task's default title: "Follow-up, Carnival Internet". */
export const defaultFollowUpTitle = (shortName) => (String(shortName ?? '').trim() ? `Follow-up, ${String(shortName).trim()}` : 'Follow-up')

/**
 * Field errors for the dialog ({} = can save). Call / Meeting / Note need their text; Email needs a subject
 * and what was sent; a When in the future is refused (this logs something that already happened); a follow-up
 * that is switched on needs a due date. `now` = { day: 'YYYY-MM-DD', time: 'HH:MM' } (local).
 */
export function validateActivity({ kind, subject = '', description = '', date = '', time = '', followUpOn = false, followUpDate = '', canFollowUp = true }, now) {
  const e = {}
  if (kind === 'Email' && !String(subject).trim()) e.subject = 'Write the subject.'
  if (!String(description).trim()) e.description = `Write ${kind === 'Note' ? 'the note' : DESCRIPTION_LABEL[kind]?.toLowerCase() ?? 'what happened'}.`
  if (kind !== 'Note' && date && now) {
    if (date > now.day || (date === now.day && time && time > now.time)) e.when = 'This logs something that already happened. Choose a time that has passed.'
  }
  if (canFollowUp && followUpOn && !followUpDate) e.followUpDate = 'Choose the due date.'
  return e
}
