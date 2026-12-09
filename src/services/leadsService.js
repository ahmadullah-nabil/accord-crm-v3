// ─── Leads Service ────────────────────────────────────────────────────────────
//
// All Supabase CRUD for the leads table.
// Called by leadsStore.js actions — UI components never import this directly.
//
// Field mapping
// ─────────────
// App uses camelCase:  createdAt, lastActivity
// Supabase uses snake: created_at, last_activity
//
// value is NUMERIC in Postgres and number in JS — no rename, just a cast.
// tags is TEXT[] in Postgres and string[] in JS — same shape, no rename.
//
// toApp()  DB row   → app shape   (every SELECT passes through this)
// toDb()   app data → DB columns  (every INSERT / UPDATE passes through this)
//
// RLS
// ───
// supabase.auth persists the JWT and forwards it on every request.
// The leads RLS policy requires auth.role() = 'authenticated'.

import { supabase }         from '../lib/supabaseClient.js'
import { throwClassified }  from '../lib/supabaseErrors.js'
import { todayLocal } from '../lib/dates.js'
import { computeLeadValue, effectiveLeadValue, toAmount } from '../lib/leadValue.js'
import { statusOf, LEAD_STATUS_KEYS } from '../lib/leadStatus.js'
import { describeDbError } from '../lib/bulkDelete.js'
import { withNotConverted } from '../lib/leadScope.js'

// ── Field mappers ─────────────────────────────────────────────────────────────

/** Supabase row → app lead shape (camelCase) */
function toApp(row) {
  if (!row) return null
  return {
    id:           row.id,
    name:         row.name          ?? '',
    company:      row.company       ?? '',
    email:        row.email         ?? '',
    phone:        row.phone         ?? '',
    stage:        row.stage         ?? 'New',
    // step072: derived (OTC + 12 × MMC) when pricing exists, else the stored
    // value. See lib/leadValue.js.
    value:        effectiveLeadValue({ ...row, recurringType: row.recurring_type }),
    source:       row.source        ?? '',
    assignee:     row.assignee      ?? '',
    priority:     row.priority      ?? 'Medium',
    notes:        row.notes         ?? '',
    tags:         Array.isArray(row.tags) ? row.tags : [],
    // step067. Defaults to [] rather than undefined so every consumer can call
    // .length and .map without guarding — rows written before 031 come back
    // with the column present and empty, not absent.
    modules:      Array.isArray(row.modules) ? row.modules : [],
    // step067. Two-part pricing: a one-time cost and a monthly RATE. Coerced
    // with Number() the same way `value` is, so a row written before 031
    // reads 0 rather than undefined and nothing downstream has to guard.
    otc:          Number(row.otc) || 0,
    mmc:          Number(row.mmc) || 0,
    // step074
    amc:          Number(row.amc) || 0,
    recurringType: row.recurring_type === 'amc' ? 'amc' : 'mmc',
    scopeOfCustomization: row.scope_of_customization ?? '',
    sourceOther:  row.source_other  ?? '',
    designation:  row.designation   ?? '',   // step076
    status:       statusOf(row),             // step099: key; missing (pre-046) reads as 'active'
    // step078: whole number or null (null = not entered, NOT 0).
    headcount:    row.headcount === null || row.headcount === undefined ? null : Number(row.headcount),
    createdAt:    row.created_at    ?? '',
    lastActivity: row.last_activity ?? '',
    // Ownership fields (nullable — not present on rows created before the patch)
    createdBy:    row.created_by    ?? '',
    ownerId:      row.owner_id      ?? null,
    contactId:    row.contact_id    ?? null,   // UUID of originating contact (if converted)
    orgId:        row.org_id        ?? null,   // step100: lets the UI see a company mismatch
    // step113: set once the lead is converted. null = still a lead.
    convertedClientId: row.converted_client_id ?? null,
    convertedAt:  row.converted_at  ?? null,
    // step114
    industry:     row.industry      ?? '',
    address:      row.address       ?? '',
    pricingMode:  row.pricing_mode  === 'per_employee' ? 'per_employee' : (row.pricing_mode === 'flat_tier' ? 'flat_tier' : ''),
    ratePerEmployee: row.rate_per_employee == null ? null : Number(row.rate_per_employee),
    billingStartOffsetMonths: row.billing_start_offset_months == null ? null : Number(row.billing_start_offset_months),
    proposalSentDate: row.proposal_sent_date ?? '',
    proposalVersion:  row.proposal_version ?? '',
    assignedManagerUserId: row.assigned_manager_user_id ?? null,
    assignedManagerName:   row.assigned_manager_name ?? '',
    lostReason:      row.lost_reason ?? '',
    lostReasonNote:  row.lost_reason_note ?? '',
  }
}

/** step078: '' / null / unparseable / negative → null, else a whole number. */
export function toHeadcount(v) {
  if (v === null || v === undefined) return null
  const s = String(v).replace(/[,\s]/g, '')
  if (!/^\d+$/.test(s)) return null
  return parseInt(s, 10)
}

/** App lead payload → Supabase column names (snake_case) */
function toDb(payload) {
  const row = {}
  if (payload.name     !== undefined) row.name     = payload.name
  if (payload.company  !== undefined) row.company  = payload.company
  // step072: email is optional. Blank is NULL, never ''.
  if (payload.email    !== undefined) row.email    = String(payload.email ?? '').trim() || null
  if (payload.phone    !== undefined) row.phone    = payload.phone
  if (payload.stage    !== undefined) row.stage    = payload.stage
  if (payload.source   !== undefined) row.source   = payload.source
  if (payload.assignee !== undefined) row.assignee = payload.assignee
  if (payload.priority !== undefined) row.priority = payload.priority
  if (payload.notes    !== undefined) row.notes    = payload.notes
  if (payload.tags     !== undefined) {
    row.tags = Array.isArray(payload.tags) ? payload.tags : []
  }
  if (payload.modules  !== undefined) {
    row.modules = Array.isArray(payload.modules) ? payload.modules : []
  }
  if (payload.otc      !== undefined) row.otc = toAmount(payload.otc)
  if (payload.mmc      !== undefined) row.mmc = toAmount(payload.mmc)
  // step074: annual alternative to MMC, the scope text and the free-text source.
  if (payload.amc      !== undefined) row.amc = toAmount(payload.amc)
  if (payload.recurringType !== undefined) row.recurring_type = payload.recurringType === 'amc' ? 'amc' : 'mmc'
  if (payload.scopeOfCustomization !== undefined) {
    row.scope_of_customization = String(payload.scopeOfCustomization ?? '').trim() || null
  }
  // step078: blank → NULL; otherwise a whole number >= 0 (the column CHECKs it).
  if (payload.headcount !== undefined) row.headcount = toHeadcount(payload.headcount)
  // step099: only the five known keys are ever written (the column CHECKs it too).
  if (payload.status !== undefined && LEAD_STATUS_KEYS.includes(payload.status)) row.status = payload.status
  if (payload.designation !== undefined) {
    row.designation = String(payload.designation ?? '').trim() || null
  }
  if (payload.sourceOther !== undefined) {
    row.source_other = String(payload.sourceOther ?? '').trim() || null
  }
  // step072: leads.value is DERIVED. Whenever a write carries OTC or MMC the
  // stored value is recomputed from them. If that comes to zero, an explicit
  // payload.value (the form's legacy-value rule, see valueForSave) is honoured.
  // Callers that touch pricing send BOTH otc and mmc.
  if (payload.otc !== undefined || payload.mmc !== undefined || payload.amc !== undefined) {
    const derived = computeLeadValue(payload)
    if (derived > 0)                     row.value = derived
    else if (payload.value !== undefined) row.value = toAmount(payload.value)
  } else if (payload.value !== undefined) {
    row.value = toAmount(payload.value)
  }
  // Ownership fields — only written on insert, never on update
  if (payload.createdBy  !== undefined) row.created_by  = payload.createdBy  ?? ''
  if (payload.ownerId    !== undefined) row.owner_id    = payload.ownerId    ?? null
  if (payload.contactId  !== undefined) row.contact_id  = payload.contactId  ?? null
  // step114
  const txt = (v) => String(v ?? '').trim() || null
  if (payload.industry !== undefined) row.industry = txt(payload.industry)
  if (payload.address  !== undefined) row.address  = txt(payload.address)
  if (payload.pricingMode !== undefined) row.pricing_mode = payload.pricingMode === 'per_employee' || payload.pricingMode === 'flat_tier' ? payload.pricingMode : null
  if (payload.ratePerEmployee !== undefined) row.rate_per_employee = payload.ratePerEmployee === null || payload.ratePerEmployee === '' ? null : toAmount(payload.ratePerEmployee)
  if (payload.billingStartOffsetMonths !== undefined) {
    const n = payload.billingStartOffsetMonths === '' || payload.billingStartOffsetMonths == null ? null : Math.round(Number(payload.billingStartOffsetMonths))
    row.billing_start_offset_months = Number.isFinite(n) && n >= 0 ? n : null
  }
  if (payload.proposalSentDate !== undefined) row.proposal_sent_date = /^\d{4}-\d{2}-\d{2}$/.test(String(payload.proposalSentDate || '')) ? payload.proposalSentDate : null
  if (payload.proposalVersion  !== undefined) row.proposal_version  = txt(payload.proposalVersion)
  if (payload.assignedManagerUserId !== undefined) row.assigned_manager_user_id = payload.assignedManagerUserId || null
  if (payload.assignedManagerName   !== undefined) row.assigned_manager_name   = txt(payload.assignedManagerName)
  if (payload.lostReason !== undefined) row.lost_reason = ['price','timing','competitor','no_response','other'].includes(payload.lostReason) ? payload.lostReason : null
  if (payload.lostReasonNote !== undefined) row.lost_reason_note = txt(payload.lostReasonNote)
  return row
}

// ── Fetch all leads ───────────────────────────────────────────────────────────

export async function getLeads() {
  // step113: converted leads are not part of the Leads section.
  const { data, error } = await withNotConverted(() => supabase
    .from('leads')
    .select('*')
    .order('last_activity', { ascending: false }))

  if (error) throwClassified(error)
  return (data ?? []).map(toApp)
}

// ── Fetch stage facets (Dashboard Lead Overview) ──────────────────────────────
//
// A deliberately narrow projection: only the two columns the Dashboard counts
// by. Not getLeads() — that pulls notes, tags and every other column to render
// seven integers.
//
// Returns RAW ROWS, not counts. Counting lives in useLeadStageCounts so that
// changing the user filter re-counts in memory instead of re-querying, and so
// the per-stage numbers and the total always come from one payload rather than
// from eight round trips that can disagree with each other.
//
// Defaults mirror toApp() above: a null stage lands in 'New' here exactly as it
// would on the Leads page. The two surfaces must not disagree about which
// bucket a half-written row belongs to.

export async function getLeadStageFacets() {
  const { data, error } = await withNotConverted(() => supabase
    .from('leads')
    .select('stage, assignee, status'))

  if (error) throwClassified(error)

  return (data ?? []).map((row) => ({
    stage:    row.stage    ?? 'New',
    assignee: row.assignee ?? '',
    status:   statusOf(row),   // step099
  }))
}

// ── Fetch one lead ────────────────────────────────────────────────────────────

export async function getLeadById(id) {
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .eq('id', id)
    .single()

  if (error) throwClassified(error)
  return toApp(data)
}

// ── Create a lead ─────────────────────────────────────────────────────────────

export async function insertLead(payload) {
  const today = todayLocal()
  const row   = {
    ...toDb(payload),
    created_at:    today,
    last_activity: today,
    // Do NOT include `id` — the DB generates it via gen_random_uuid()
  }

  const { data, error } = await supabase
    .from('leads')
    .insert(row)
    .select()
    .single()

  if (error) throwClassified(error)
  return toApp(data)
}

// ── Update a lead ─────────────────────────────────────────────────────────────

export async function patchLead(id, payload) {
  const row = {
    ...toDb(payload),
    last_activity: todayLocal(),
  }

  const { data, error } = await supabase
    .from('leads')
    .update(row)
    .eq('id', id)
    .select()
    .single()

  if (error) throwClassified(error)
  return toApp(data)
}

// ── Update stage only (used by kanban drag + inline table dropdown) ───────────

export async function patchLeadStage(id, stage) {
  const { data, error } = await supabase
    .from('leads')
    .update({
      stage,
      last_activity: todayLocal(),
    })
    .eq('id', id)
    .select()
    .single()

  if (error) throwClassified(error)
  return toApp(data)
}

// ── Set the status of many leads (step099, bulk "Set status") ─────────────────
// One UPDATE per chunk through the leads table (RLS decides which rows change).
// Returns the ids that were actually updated; the caller treats the rest as failed.
export async function patchLeadsStatusChunk(orgId, ids, status) {
  if (!orgId) throw new Error('No active company — nothing was changed.')
  if (!LEAD_STATUS_KEYS.includes(status)) throw new Error('Unknown status.')
  const { data, error } = await supabase
    .from('leads')
    .update({ status, last_activity: todayLocal() })
    .eq('org_id', orgId)
    .in('id', ids)
    .select('id')
  if (error) throwClassified(error)
  return (data ?? []).map((r) => r.id)
}

// ── Delete a lead ─────────────────────────────────────────────────────────────

export async function removeLead(id) {
  // step100: .select('id') — without it a delete that removed 0 rows looked like
  // success (no error) and the lead came back on reload.
  const { data, error } = await supabase
    .from('leads')
    .delete()
    .eq('id', id)
    .select('id')

  if (error) throw new Error(describeDbError(error))
  if (!data?.length) throw new Error('The lead was not deleted — it was already removed, or it belongs to a different company than your session is using.')
  return { id }
}

// ── Contact → Lead conversion ─────────────────────────────────────────────────

/**
 * Convert a Contact into a Lead.
 *
 * Steps:
 *   1. Insert a new Lead row pre-populated from the contact, with contact_id set
 *   2. Patch the contact's linked_lead_id to point at the new lead
 *
 * Returns the new Lead (toApp shape).
 * Throws if the contact is already converted (linked_lead_id is set).
 *
 * @param {object} contact   — contactsService.toApp() shape
 * @param {object} user      — authStore.user (for ownership stamp)
 */
export async function convertContactToLead(contact, user) {
  if (contact.linkedLeadId) {
    throw new Error('This contact has already been converted to a lead.')
  }

  const today = todayLocal()

  // Step 1 — insert lead
  const { data: leadRow, error: leadErr } = await supabase
    .from('leads')
    .insert({
      name:          contact.name,
      company:       contact.company  ?? '',
      email:         (contact.email || '').trim() || null,   // step072: optional, null not ''
      phone:         contact.phone    ?? '',
      designation:   (contact.designation || '').trim() || null,   // step076: carried across
      stage:         'New',
      priority:      'Medium',
      source:        '',
      assignee:      contact.assignee ?? '',
      notes:         contact.notes    ?? '',
      tags:          [],
      value:         0,
      contact_id:    contact.id,
      created_by:    user?.name       ?? '',
      owner_id:      user?.id         ?? null,
      created_at:    today,
      last_activity: today,
    })
    .select()
    .single()

  if (leadErr) throwClassified(leadErr)
  const newLead = toApp(leadRow)

  // Step 2 — link the contact back to this lead
  const { error: contactErr } = await supabase
    .from('contacts')
    .update({ linked_lead_id: newLead.id })
    .eq('id', contact.id)

  if (contactErr) {
    // Lead was created — log the patch failure but don't throw.
    // The lead exists; the contact link can be repaired manually.
    console.error('[leadsService] convertContactToLead: failed to set linked_lead_id', contactErr.message)
  }

  return newLead
}
