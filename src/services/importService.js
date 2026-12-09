// ─── Import Service ───────────────────────────────────────────────────────────
//
// Handles CSV → CRM record import for Leads and Contacts.
//
// Pipeline
// ────────
//  1. parseCSV()            — PapaParse to rows + detected headers
//  2. mapColumns()          — user maps CSV headers → CRM fields
//  3. validateRows()        — per-row validation + assignee check against profiles
//  4. detectDuplicates()    — email/phone check against existing Supabase records
//  5. importLeads()         — bulk insert with ownership stamps + activity log
//     importContacts()
//
// Safety guarantees
// ─────────────────
// • Invalid assignee names are flagged; the row is marked invalid (not inserted)
// • Duplicate emails produce a warning, not a hard failure — caller decides
// • All inserts carry createdBy + ownerId from the importing user
// • One activity row is logged per import batch (not per row) to avoid log spam
// • No existing records are mutated; this is append-only

import Papa        from 'papaparse'
import { supabase } from '../lib/supabaseClient.js'
import { logActivity, ACTIVITY_TYPES } from './activityService.js'
import { insertLead, toHeadcount } from './leadsService.js'
import { insertContact }  from './contactsService.js'
import { insertTask } from './tasksService.js'
import { logImportedNote } from './timelineService.js'
import { todayLocal } from '../lib/dates.js'
import {
  parseImportDate, parseRecurringType, inferRecurringType, companyKey, planLeadHistory,
  NOTE_MAX,
} from '../lib/leadImport.js'
import { ownershipStamp } from '../lib/users.js'
import { parseMoney, parseModules } from './clientImport.js'
import { HRM_MODULES } from '../lib/modules.js'
import { computeLeadValue } from '../lib/leadValue.js'
import { LEADS_STAGE_ENABLED } from '../lib/leadsConfig.js'
import { mapSourceText, sourceHasDetail } from '../lib/leadSources.js'
import { parseLeadStatus, DEFAULT_LEAD_STATUS } from '../lib/leadStatus.js'
import {
  STAGES, PRIORITIES, SOURCES,
} from '../stores/leadsStore.js'
import {
  CONTACT_TYPES, CONTACT_STATUSES,
} from '../lib/contactsData.js'

// ── Field definitions ─────────────────────────────────────────────────────────

// step076: Stage is only a field while LEADS_STAGE_ENABLED. With it off a
// "Stage" column in the CSV is simply unmapped and ignored (no error). Source is
// NOT enum-validated any more: free text is mapped onto the six sources by
// mapSourceText, and rows that fell back to "Other" are reported.
export const LEAD_IMPORT_FIELDS = [
  { key: 'name',        label: 'Name',        required: true  },
  { key: 'designation', label: 'Designation', required: false },
  { key: 'company',     label: 'Company',     required: false },
  { key: 'headcount',   label: 'Headcount',   required: false },   // step078
  { key: 'email',       label: 'Email',       required: false },
  { key: 'phone',       label: 'Phone',       required: false },
  ...(LEADS_STAGE_ENABLED ? [{ key: 'stage', label: 'Stage', required: false, allowed: STAGES }] : []),
  { key: 'priority',    label: 'Priority',    required: false, allowed: PRIORITIES },
  // step099: optional. Labels or keys, any case; blank = Active; unknown = Active + a warning.
  { key: 'leadStatus',  label: 'Lead Status', required: false },
  { key: 'source',      label: 'Source',      required: false },
  // step104: the text shown as "Recommendation: …" / "Other: …" on the lead.
  { key: 'sourceDetail', label: 'Source Detail', required: false, exactOnly: true },
  // step072: Value is a LEGACY column. It is used only when the row has neither
  // OTC nor MMC; otherwise the lead's value is derived as OTC + 12 × MMC.
  { key: 'value',       label: 'Value',       required: false },
  { key: 'otc',         label: 'OTC',         required: false },
  { key: 'mmc',         label: 'MMC',         required: false },
  { key: 'recurringType', label: 'Recurring Type', required: false, exactOnly: true },   // step104: MMC | AMC
  { key: 'amc',         label: 'AMC',         required: false, exactOnly: true },          // step104
  { key: 'modules',     label: 'Modules',     required: false },
  { key: 'scopeOfCustomization', label: 'Scope of Customization', required: false, exactOnly: true },   // step104
  { key: 'assignee',    label: 'Assignee',    required: false },
  // step104: Notes is no longer stored on the lead; it becomes ONE History note per lead.
  { key: 'notes',       label: 'Notes',       required: false },
  { key: 'lastUpdateDate',   label: 'Last Update Date',    required: false, exactOnly: true },   // dated History entry
  { key: 'nextAction',       label: 'Next Action',         required: false, exactOnly: true },
  { key: 'nextFollowupDate', label: 'Next Follow-up Date', required: false, exactOnly: true },
]

export const CONTACT_IMPORT_FIELDS = [
  { key: 'name',        label: 'Name',        required: true  },
  { key: 'company',     label: 'Company',     required: false },
  { key: 'designation', label: 'Designation', required: false },
  { key: 'email',       label: 'Email',       required: false },
  { key: 'phone',       label: 'Phone',       required: false },
  { key: 'type',        label: 'Type',        required: false, allowed: CONTACT_TYPES   },
  { key: 'status',      label: 'Status',      required: false, allowed: CONTACT_STATUSES},
  { key: 'assignee',    label: 'Assignee',    required: false },
  { key: 'address',     label: 'Address',     required: false },
  { key: 'website',     label: 'Website',     required: false },
  { key: 'notes',       label: 'Notes',       required: false },
]

// ── Step 1: Parse ─────────────────────────────────────────────────────────────

/**
 * Parse a File object into raw rows and detected headers.
 * Returns { headers: string[], rows: object[], parseErrors: string[] }
 */
export function parseCSV(file) {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header:         true,
      skipEmptyLines: true,
      trimHeaders:    true,
      transform:      (value) => (typeof value === 'string' ? value.trim() : value),
      complete: (result) => {
        resolve({
          headers:     result.meta.fields ?? [],
          rows:        result.data        ?? [],
          parseErrors: result.errors.map((e) => `Row ${e.row}: ${e.message}`),
        })
      },
      error: (err) => reject(new Error(`CSV parse failed: ${err.message}`)),
    })
  })
}

// ── Step 2: Auto-map headers → CRM fields ─────────────────────────────────────

/**
 * Attempt to auto-map CSV column headers to known CRM field keys.
 * Returns a mapping object: { csvHeader: crmFieldKey | '' }
 */
export function autoMapColumns(csvHeaders, importFields) {
  const mapping = {}
  for (const header of csvHeaders) {
    const normalised = header.toLowerCase().replace(/[\s_-]+/g, '')
    const matched = importFields.find((f) => {
      const fNorm = f.key.toLowerCase()
      const lNorm = f.label.toLowerCase().replace(/[\s_-]+/g, '')
      return normalised === fNorm || normalised === lNorm ||
             normalised.includes(fNorm) || fNorm.includes(normalised)
    })
    mapping[header] = matched?.key ?? ''
  }
  return mapping
}

// ── Step 3: Validate rows ─────────────────────────────────────────────────────

/**
 * Validate every mapped row.
 *
 * @param {object[]}  rawRows      — PapaParse row objects keyed by CSV header
 * @param {object}    columnMap    — { csvHeader: crmFieldKey }
 * @param {object[]}  importFields — field definitions array
 * @param {string[]}  validAssigneeNames — real profile names from public.profiles
 *
 * Returns { valid: ValidatedRow[], invalid: InvalidRow[] }
 *
 * ValidatedRow:  { _idx, ...crmFields }
 * InvalidRow:    { _idx, _raw, errors: string[] }
 */
export function validateRows(rawRows, columnMap, importFields, validAssigneeNames) {
  const valid   = []
  const invalid = []

  const assigneeSet = new Set(validAssigneeNames.map((n) => n.toLowerCase()))

  rawRows.forEach((raw, idx) => {
    const errors = []
    const mapped = { _idx: idx + 1 }

    // Apply column mapping
    for (const [csvHeader, crmKey] of Object.entries(columnMap)) {
      if (crmKey && raw[csvHeader] !== undefined) {
        mapped[crmKey] = raw[csvHeader]
      }
    }

    // Required field check
    for (const field of importFields) {
      if (field.required && !mapped[field.key]?.toString().trim()) {
        errors.push(`"${field.label}" is required`)
      }
    }

    // Enum validation
    for (const field of importFields) {
      if (field.allowed && mapped[field.key]) {
        const v     = mapped[field.key].toString().trim()
        const match = field.allowed.find(
          (a) => a.toLowerCase() === v.toLowerCase()
        )
        if (!match) {
          errors.push(`"${field.label}" value "${v}" is not valid. Allowed: ${field.allowed.join(', ')}`)
        } else {
          mapped[field.key] = match  // normalise casing
        }
      }
    }

    // Email format
    if (mapped.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mapped.email)) {
      errors.push(`Email "${mapped.email}" is not a valid email address`)
    }

    // Assignee validation — must be a real profile name or empty
    if (mapped.assignee && mapped.assignee.trim()) {
      const assigneeName = mapped.assignee.trim()
      if (!assigneeSet.has(assigneeName.toLowerCase())) {
        errors.push(
          `Assignee "${assigneeName}" is not a workspace member. ` +
          `Leave blank or use a valid name from your team.`
        )
      }
    }

    // Value must be numeric
    if (mapped.value !== undefined && mapped.value !== '') {
      const numVal = Number(String(mapped.value).replace(/[,৳$£€]/g, ''))
      if (isNaN(numVal)) {
        errors.push(`"Value" must be a number (got "${mapped.value}")`)
      } else {
        mapped.value = numVal
      }
    }

    if (errors.length > 0) {
      invalid.push({ _idx: idx + 1, _raw: raw, _mapped: mapped, errors })
    } else {
      valid.push(mapped)
    }
  })

  return { valid, invalid }
}

// ── Step 3 (leads): lenient validation ────────────────────────────────────────
//
// step072. Leads get their own validator because the generic one cannot do
// what leads need now:
//   • Email is OPTIONAL. Blank is fine and is written as null. A TYPED email
//     must still look like an address — such a row is skipped and reported.
//   • OTC, MMC and Value that cannot be read do NOT skip the row. The value is
//     left blank and listed in `notes` so nothing disappears silently.
//   • Modules are matched case-insensitively to the managed list (step077; HRM_MODULES if none passed). A name that matches
//     none is KEPT as typed (the column allows free text) and listed in `notes`.
//   • Value is ignored when the row has OTC or MMC.
//
// Returns { valid, invalid, notes }
//   invalid: { _idx, _raw, _mapped, errors[] }   — skipped rows, with reasons
//   notes:   { row, label, field, message }      — values that were adjusted
export function validateLeadRows(rawRows, columnMap, importFields, validAssigneeNames = [], moduleNames = HRM_MODULES) {
  const valid = [], invalid = [], notes = []
  const assigneeSet = new Set(validAssigneeNames.map((n) => n.toLowerCase()))
  const canonModules = new Set(moduleNames.map((m) => m.toLowerCase()))
  const blank = (v) => v === undefined || v === null || String(v).trim() === ''

  rawRows.forEach((raw, idx) => {
    const errors = []
    const mapped = { _idx: idx + 1 }
    for (const [csvHeader, crmKey] of Object.entries(columnMap)) {
      if (crmKey && raw[csvHeader] !== undefined) mapped[crmKey] = raw[csvHeader]
    }
    const label = (mapped.company || mapped.name || '').toString().trim()
    const note = (field, message) => notes.push({ row: idx + 1, label, field, message })

    // Blank row (every mapped cell empty) — skipped quietly as a CSV artefact.
    const anyData = Object.entries(mapped).some(([k, v]) => k !== '_idx' && !blank(v))
    if (!anyData) return

    for (const field of importFields) {
      if (field.required && blank(mapped[field.key])) errors.push(`"${field.label}" is required`)
    }

    for (const field of importFields) {
      if (field.allowed && !blank(mapped[field.key])) {
        const v = mapped[field.key].toString().trim()
        const match = field.allowed.find((a) => a.toLowerCase() === v.toLowerCase())
        if (!match) errors.push(`"${field.label}" value "${v}" is not valid. Allowed: ${field.allowed.join(', ')}`)
        else mapped[field.key] = match
      }
    }

    // Email: optional. Blank → null. Typed → must look like an address.
    if (blank(mapped.email)) mapped.email = null
    else {
      mapped.email = mapped.email.toString().trim()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mapped.email)) {
        errors.push(`Email "${mapped.email}" is not a valid email address`)
      }
    }

    if (!blank(mapped.assignee)) {
      const a = mapped.assignee.toString().trim()
      if (!assigneeSet.has(a.toLowerCase())) {
        errors.push(`Assignee "${a}" is not a workspace member. Leave blank or use a valid name from your team.`)
      } else mapped.assignee = validAssigneeNames.find((n) => n.toLowerCase() === a.toLowerCase()) ?? a   // step104: the member's own spelling
    } else mapped.assignee = null

    // Money. Unreadable → null + note (never skips the row).
    const hadOtcOrMmc = !blank(mapped.otc) || !blank(mapped.mmc)
    for (const key of ['otc', 'mmc', 'value']) {
      const r = parseMoney(mapped[key])
      mapped[key] = r.value
      if (r.note) note(key === 'otc' ? 'OTC' : key === 'mmc' ? 'MMC' : 'Value', `${r.note} — left blank`)
    }
    if (hadOtcOrMmc) {
      if (mapped.value != null) note('Value', 'ignored because this row has OTC/MMC (value = OTC + 12 × MMC)')
      mapped.value = null
    }

    // step078: headcount — whole number >= 0. Unparseable → null + note (the
    // row is still imported).
    if ('headcount' in mapped) {
      if (blank(mapped.headcount)) mapped.headcount = null
      else {
        const hc = toHeadcount(mapped.headcount)
        if (hc === null) note('Headcount', `"${mapped.headcount}" is not a whole number — left blank`)
        mapped.headcount = hc
      }
    }

    // step104: AMC amount + Recurring Type. Same money parser; unreadable → blank + a warning.
    if ('amc' in mapped) {
      const r = parseMoney(mapped.amc)
      mapped.amc = r.value
      if (r.note) note('AMC', `${r.note} — left blank`)
    }
    {
      const rt = parseRecurringType(mapped.recurringType)
      if (rt === undefined) note('Recurring Type', `"${String(mapped.recurringType).trim()}" is not MMC or AMC — worked out from the amounts`)
      const type = rt || inferRecurringType(mapped)
      mapped.recurringType = type
      // the lead form keeps only the amount of the chosen type
      if (type === 'amc') { mapped.mmc = null } else { mapped.amc = null }
    }
    if (!blank(mapped.scopeOfCustomization)) mapped.scopeOfCustomization = mapped.scopeOfCustomization.toString().trim()
    else mapped.scopeOfCustomization = null

    // step104: dates for History. A bad date never skips the row: it falls back and is reported.
    const lastUpdate = parseImportDate(mapped.lastUpdateDate)
    if (lastUpdate.ok === false) note('Last Update Date', `"${String(mapped.lastUpdateDate).trim()}" is not a valid date (use dd/mm/yyyy or yyyy-mm-dd) — the import time is used`)
    const nextDate = parseImportDate(mapped.nextFollowupDate)
    if (nextDate.ok === false) note('Next Follow-up Date', `"${String(mapped.nextFollowupDate).trim()}" is not a valid date — no follow-up task was made`)
    if (!blank(mapped.notes) && mapped.notes.toString().trim().length > NOTE_MAX) {
      note('Notes', `longer than ${NOTE_MAX} characters — cut to ${NOTE_MAX} in History`)
    }
    mapped.history = {
      notes: blank(mapped.notes) ? '' : mapped.notes.toString().trim(),
      lastUpdate, nextAction: blank(mapped.nextAction) ? '' : mapped.nextAction.toString().trim(), nextDate,
    }

    // Modules
    const pm = parseModules(mapped.modules, moduleNames)
    mapped.modules = pm.value
    for (const m of pm.value ?? []) {
      if (!canonModules.has(m.toLowerCase())) note('Modules', `"${m}" is not a known module — kept as typed`)
    }

    // step099: Lead Status. A file without the column is fine (status = Active). A blank
    // cell is Active. A value we do not recognise (including "Won") becomes Active and
    // is reported in the import result, never silently.
    if ('leadStatus' in mapped) {
      const ps = parseLeadStatus(mapped.leadStatus)
      if (ps.unknown) note('Lead Status', `"${String(mapped.leadStatus).trim()}" is not a known status — set to Active`)
      mapped.status = ps.status
    } else mapped.status = DEFAULT_LEAD_STATUS

    // Source: free text → one of the six. A row that matched nothing goes to
    // "Other" with its text as the detail, and is reported.
    if (!blank(mapped.source)) {
      const m = mapSourceText(mapped.source)
      if (m.fallback) note('Source', `"${m.detail}" matched no source — set to Other (text kept as detail)`)
      mapped.source = m.source
      mapped.sourceOther = m.detail
    } else { mapped.source = null; mapped.sourceOther = null }
    // step104: an explicit Source Detail wins, but only for a source that has a detail box.
    if (!blank(mapped.sourceDetail)) {
      if (sourceHasDetail(mapped.source)) mapped.sourceOther = mapped.sourceDetail.toString().trim()
      else note('Source Detail', `ignored: ${mapped.source ? `"${mapped.source}" has no detail box` : 'the row has no Source'}`)
    }

    // Blank optional text → null, never ''.
    for (const k of ['company', 'phone', 'notes', 'designation']) {
      mapped[k] = blank(mapped[k]) ? null : mapped[k].toString().trim()
    }

    if (errors.length) invalid.push({ _idx: idx + 1, _raw: raw, _mapped: mapped, errors })
    else valid.push(mapped)
  })

  return { valid, invalid, notes }
}

// ── Step 4: Duplicate detection ───────────────────────────────────────────────

/**
 * Check validated rows against existing Supabase records.
 * Matches on email (case-insensitive) and phone (exact after normalisation).
 *
 * Returns { unique: rows[], duplicates: DuplicateRow[] }
 * DuplicateRow: { row, existingId, matchedOn: 'email'|'phone' }
 */
export async function detectDuplicates(validRows, entityTable) {
  if (validRows.length === 0) return { unique: [], duplicates: [] }

  const emails = validRows
    .filter((r) => r.email)
    .map((r) => r.email.toLowerCase())

  const phones = validRows
    .filter((r) => r.phone)
    .map((r) => r.phone.replace(/\D/g, ''))
    .filter(Boolean)

  // Fetch potential matches in one round-trip
  const [emailRes, phoneRes] = await Promise.all([
    emails.length > 0
      ? supabase.from(entityTable).select('id, email, phone').in('email', emails)
      : Promise.resolve({ data: [] }),
    phones.length > 0
      ? supabase.from(entityTable).select('id, email, phone').in('phone', phones)
      : Promise.resolve({ data: [] }),
  ])

  const existingEmails = new Map(
    (emailRes.data ?? []).map((r) => [r.email?.toLowerCase(), r.id])
  )
  const existingPhones = new Map(
    (phoneRes.data ?? []).map((r) => [r.phone?.replace(/\D/g, ''), r.id])
  )

  const unique     = []
  const duplicates = []

  // step104: a lead whose COMPANY NAME already exists in this company (case- and
  // punctuation-insensitive) is never created again and never gets history a second time.
  // Also the second row of the same company inside the file. Not overridable.
  const companySeen = new Map()   // key → existing lead id | 'file'
  const convertedIds = new Set()  // step113: ids of leads already converted to a client
  if (entityTable === 'leads') {
    for (const l of await fetchLeadCompanies()) {
      const k = companyKey(l.company)
      if (k && !companySeen.has(k)) companySeen.set(k, l.id)
      if (l.converted_client_id) convertedIds.add(l.id)
    }
  }

  for (const row of validRows) {
    const emailKey = row.email?.toLowerCase()
    const phoneKey = row.phone?.replace(/\D/g, '')
    const coKey = entityTable === 'leads' ? companyKey(row.company) : ''

    if (coKey && companySeen.has(coKey)) {
      duplicates.push({ row, existingId: companySeen.get(coKey), matchedOn: 'company', hard: true,
                        inFile: companySeen.get(coKey) === 'file',
                        converted: convertedIds.has(companySeen.get(coKey)) })
      continue
    }
    if (coKey) companySeen.set(coKey, 'file')

    if (emailKey && existingEmails.has(emailKey)) {
      duplicates.push({ row, existingId: existingEmails.get(emailKey), matchedOn: 'email' })
    } else if (phoneKey && existingPhones.has(phoneKey)) {
      duplicates.push({ row, existingId: existingPhones.get(phoneKey), matchedOn: 'phone' })
    } else {
      unique.push(row)
    }
  }

  return { unique, duplicates }
}

/** Every lead's id + company in the active company (RLS-scoped), paged past the 1000-row cap.
 *  step113: NOT scoped to non-converted leads — a converted lead still "exists". The
 *  converted_client_id column is read for the message; if 051 is not run it is skipped. */
async function fetchLeadCompanies() {
  const out = []
  for (let from = 0; ; from += 1000) {
    let { data, error } = await supabase.from('leads').select('id, company, converted_client_id').range(from, from + 999)
    if (error && (error.code === '42703' || /converted_client_id/.test(error.message || ''))) {
      ;({ data, error } = await supabase.from('leads').select('id, company').range(from, from + 999))
    }
    if (error) throw new Error(error.message)
    out.push(...(data ?? []))
    if ((data?.length ?? 0) < 1000) break
  }
  return out
}

// ── Step 5: Bulk insert ───────────────────────────────────────────────────────

/**
 * Import validated (non-duplicate) lead rows.
 *
 * @param {object[]} rows    — validated rows from validateRows()
 * @param {object}   user    — authStore.user (for ownership stamp)
 *
 * Returns { imported: number, failed: FailedRow[] }
 */
export async function importLeads(rows, user, { members = [] } = {}) {
  const { createdBy, ownerId } = ownershipStamp(user)
  const failed    = []
  let   imported  = 0
  // step104: what the History / follow-up part wrote
  const history = { notes: 0, tasks: 0, overdue: 0, failures: [] }
  const nowIso = new Date().toISOString()
  const today = todayLocal()
  const idOfMember = (name) => members.find((m) => m.name && name && m.name.toLowerCase() === String(name).toLowerCase())?.id ?? null

  // Process in batches of 50 to avoid timeout on large imports
  for (let i = 0; i < rows.length; i += 50) {
    const batch = rows.slice(i, i + 50)
    for (const row of batch) {
      let lead
      try {
        lead = await insertLead({
          name:      row.name     ?? '',
          // step072: blank optional values go in as null, never ''.
          company:   row.company  ?? null,
          email:     row.email    ?? null,
          phone:     row.phone    ?? null,
          stage:     row.stage    ?? 'New',
          priority:  row.priority ?? 'Medium',
          status:    row.status   ?? DEFAULT_LEAD_STATUS,   // step099
          source:    row.source   ?? null,
          sourceOther: row.sourceOther ?? null,
          designation: row.designation ?? null,
          headcount: row.headcount ?? null,
          assignee:  row.assignee ?? null,
          // step104: Notes are History now, not a field on the lead.
          modules:   row.modules  ?? [],
          // OTC/MMC blank = 0 (NOT NULL columns). leadsService.toDb derives
          // value = OTC + 12 × MMC; `value` here is only the legacy figure for a
          // row that has neither.
          otc:       row.otc      ?? 0,
          mmc:       row.mmc      ?? 0,
          amc:       row.amc      ?? 0,
          recurringType: row.recurringType ?? 'mmc',
          scopeOfCustomization: row.scopeOfCustomization ?? null,
          value:     computeLeadValue(row) > 0 ? undefined : (row.value ?? 0),
          createdBy,
          ownerId,
        })
        imported++
      } catch (err) {
        failed.push({ row, error: err.message })
        continue
      }

      // step104: History note + follow-up task. A failure here keeps the lead and is
      // reported for THIS lead only; other leads are unaffected.
      if (row.history) {
        const label = row.company || row.name || 'Lead'
        const plan = planLeadHistory(row.history, row.status ?? DEFAULT_LEAD_STATUS, nowIso, today)
        const fullLabel = `${lead.name || ''}${lead.name && lead.company ? ' — ' : ''}${lead.company || ''}`
        // Attributed to the lead's Assignee when that is a member, else the person importing.
        const assigneeId = idOfMember(row.assignee)
        if (plan.note) {
          try {
            await logImportedNote({
              entityType: 'lead', entityId: lead.id, entityLabel: fullLabel, body: plan.note.text,
              occurredAt: plan.note.occurredAt, hasTime: plan.note.hasTime,
              actorName: assigneeId ? row.assignee : (user?.name ?? ''), actorId: assigneeId ?? user?.id ?? null,
            })
            history.notes++
          } catch (e) { history.failures.push({ label, what: 'History note', error: e.message }) }
        }
        if (plan.task) {
          try {
            await insertTask({
              title: `Follow-up — ${lead.company || lead.name}`,
              description: plan.task.text.slice(0, 500),
              type: 'Follow-up', status: 'Todo', priority: 'Medium',
              dueDate: plan.task.dueDate,
              assignee: row.assignee || user?.name || '',
              relatedType: 'Lead', relatedId: lead.id, relatedLabel: fullLabel,
              createdBy,
            })
            history.tasks++
            if (plan.task.overdue) history.overdue++
          } catch (e) { history.failures.push({ label, what: 'Follow-up task', error: e.message }) }
        }
      }
      // Yield to event loop between rows
      await new Promise((r) => setTimeout(r, 0))
    }
  }

  // Log one batch activity entry
  if (imported > 0) {
    await logActivity({
      type:       ACTIVITY_TYPES.LEAD_CREATED,
      actor:      user?.name ?? '',
      actorId:    user?.id   ?? null,
      action:     `imported ${imported} lead${imported !== 1 ? 's' : ''}`,
      subject:    'CSV import',
      detail:     `Batch import: ${imported} successful${failed.length > 0 ? `, ${failed.length} failed` : ''}`,
      entityType: null,
      entityId:   null,
    }).catch(() => {})
  }

  return { imported, failed, history }
}

/**
 * Import validated (non-duplicate) contact rows.
 */
export async function importContacts(rows, user) {
  const { createdBy, ownerId } = ownershipStamp(user)
  const failed   = []
  let   imported = 0

  for (let i = 0; i < rows.length; i += 50) {
    const batch = rows.slice(i, i + 50)
    for (const row of batch) {
      try {
        await insertContact({
          name:        row.name        ?? '',
          company:     row.company     ?? '',
          designation: row.designation ?? '',
          email:       row.email       ?? '',
          phone:       row.phone       ?? '',
          type:        row.type        ?? 'Prospect',
          status:      row.status      ?? 'Active',
          assignee:    row.assignee    ?? '',
          address:     row.address     ?? '',
          website:     row.website     ?? '',
          notes:       row.notes       ?? '',
          createdBy,
          ownerId,
        })
        imported++
        await new Promise((r) => setTimeout(r, 0))
      } catch (err) {
        failed.push({ row, error: err.message })
      }
    }
  }

  return { imported, failed }
}

// ── CSV download template ─────────────────────────────────────────────────────

export function downloadTemplate(entityType) {
  const fields = entityType === 'lead' ? LEAD_IMPORT_FIELDS : CONTACT_IMPORT_FIELDS
  const headers = fields.map((f) => f.label)
  // Example values by KEY, so the template stays aligned when fields come and go
  // (Stage appears only while LEADS_STAGE_ENABLED).
  const leadExample = {
    name: 'Farhan Hossain', designation: 'Head of HR', company: 'GreenTech BD', headcount: '120',
    email: 'farhan@greentech.io', phone: '+8801711000001', stage: 'New',
    priority: 'Medium', leadStatus: 'Active', source: 'Recommendation', sourceDetail: 'Referred by Rahim',
    value: '', otc: '50000', mmc: '300', recurringType: 'MMC', amc: '',
    modules: '"Payroll, Attendance"', scopeOfCustomization: 'Custom payslip layout', assignee: 'Rezwan Ahmed',
    notes: 'Demo done, waiting for budget approval', lastUpdateDate: '15/12/2026',
    nextAction: 'Call to confirm budget', nextFollowupDate: '22/12/2026',
  }
  const exampleRow = {
    lead: fields.map((f) => leadExample[f.key] ?? ''),
    contact: ['Tanvir Ahmed', 'Apex Corp', 'Sales Manager', 'tanvir@apex.io',
              '+8801711000002', 'Prospect', 'Active', 'Rezwan Ahmed', 'Dhaka, BD', '', ''],
  }
  const csv = [headers.join(','), exampleRow[entityType].join(',')].join('\n')
  const blob = new Blob([csv], { type: 'text/csv' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href     = url
  a.download = `accord-crm-${entityType}-import-template.csv`
  a.click()
  URL.revokeObjectURL(url)
}
