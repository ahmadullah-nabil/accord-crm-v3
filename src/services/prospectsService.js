// ─── Prospects Service ────────────────────────────────────────────────────────
//
// step087. ALL Supabase access for prospects and prospect categories
// (migrations 042 / 043). Pair with hooks/useProspects.js.
//
// Reads go through the SECURITY INVOKER function prospects_with_status(): one
// page, server-side search / filter / sort, a computed Lead/Client status and a
// total count. Writes are plain table writes; org_id is never sent (column
// default + RLS). Blank text is null (the table trigger also trims).
//
// CONVERT TO LEAD lives here, not in SQL: it reuses the app's lead service so a
// converted lead gets exactly what a hand-made one gets (owner / created-by stamp,
// derived value, activity entry). Order: re-read the prospect -> refuse if it is
// already a lead/client -> insertLead -> link prospect.lead_id. If the link fails
// the new lead is deleted again, so a failure never leaves an orphan lead.

import { supabase }        from '../lib/supabaseClient.js'
import { withNotConverted } from '../lib/leadScope.js'
import { throwClassified } from '../lib/supabaseErrors.js'
import { toProspect, convertBlockReason, statusParam, PAGE_SIZE } from '../lib/prospectsData.js'
import { insertLead, removeLead } from './leadsService.js'
import { logActivity, ACTIVITY_TYPES } from './activityService.js'
import { ownershipStamp } from '../lib/users.js'
import { commentOrgProblem } from '../lib/commentCache.js'
import { dbg } from '../lib/debugProspectComments.js'

const txt = (v) => { const s = String(v ?? '').trim(); return s === '' ? null : s }
const whole = (v) => {
  if (v === null || v === undefined || String(v).trim() === '') return null
  const s = String(v).replace(/,/g, '').trim()
  return /^\d+$/.test(s) ? parseInt(s, 10) : null
}

function toDb(p) {
  const row = {}
  if (p.company      !== undefined) row.company_name  = String(p.company ?? '').trim()
  if (p.categoryId   !== undefined) row.category_id   = p.categoryId
  if (p.comment      !== undefined) row.comment       = txt(p.comment)
  if (p.contactName  !== undefined) row.contact_name  = txt(p.contactName)
  if (p.contactPhone !== undefined) row.contact_phone = txt(p.contactPhone)
  if (p.designation  !== undefined) row.designation   = txt(p.designation)
  if (p.headcount    !== undefined) row.headcount     = whole(p.headcount)
  return row
}

// ── Reads ─────────────────────────────────────────────────────────────────────

function rpcArgs({ search, categoryIds, status, sort = 'company', dir = 'asc', limit = PAGE_SIZE, offset = 0, ids = null }) {
  return {
    p_search:       txt(search),
    p_category_ids: categoryIds?.length ? categoryIds : null,
    p_status:       statusParam(status),
    p_sort:         sort,
    p_dir:          dir === 'desc' ? 'desc' : 'asc',
    p_limit:        limit,
    p_offset:       offset,
    p_ids:          ids,
  }
}

/** @returns {{ rows: object[], total: number }} */
export async function listProspects(filters) {
  const { data, error } = await supabase.rpc('prospects_with_status', rpcArgs(filters))
  if (error) throwClassified(error)
  const rows = (data ?? []).map(toProspect)
  return { rows, total: data?.length ? Number(data[0].total_count) : 0 }
}

export async function getProspectsByIds(ids) {
  if (!ids?.length) return []
  const { data, error } = await supabase.rpc('prospects_with_status', rpcArgs({ ids, limit: 1000 }))
  if (error) throwClassified(error)
  return (data ?? []).map(toProspect)
}

/** Every row matching the filters (all pages), 1000 at a time. */
export async function fetchAllProspects(filters, { onProgress, max = Infinity } = {}) {
  const out = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.rpc('prospects_with_status', rpcArgs({ ...filters, limit: 1000, offset }))
    if (error) throwClassified(error)
    const rows = (data ?? []).map(toProspect)
    out.push(...rows)
    onProgress?.(out.length, rows.length ? Number(data[0].total_count) : out.length)
    if (rows.length < 1000 || out.length >= max) break
  }
  return out
}

/** step097: one page of {id, name} for a filter (the "delete all matching" run). Ids and
 *  names only, a chunk at a time — never the whole result. */
export async function fetchProspectIdsPage(filters, limit, offset) {
  const { data, error } = await supabase.rpc('prospects_with_status', rpcArgs({ ...filters, limit, offset }))
  if (error) throwClassified(error)
  return (data ?? []).map((r) => ({ id: r.id, name: r.company_name ?? '' }))
}

/** `${categoryId}|${name_key}` for every prospect in these categories (import dedupe). */
export async function fetchExistingKeys(categoryIds) {
  const keys = new Set()
  if (!categoryIds.length) return keys
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('prospects').select('category_id, name_key')
      .in('category_id', categoryIds).order('id').range(from, from + 999)
    if (error) throwClassified(error)
    for (const r of data ?? []) keys.add(`${r.category_id}|${r.name_key}`)
    if ((data?.length ?? 0) < 1000) break
  }
  return keys
}

// ── Writes ────────────────────────────────────────────────────────────────────

export async function createProspect(payload) {
  const { data, error } = await supabase.from('prospects').insert(toDb(payload)).select('id').single()
  if (error) throwClassified(error)
  return data.id
}

export async function updateProspect(id, payload) {
  const { error } = await supabase.from('prospects').update(toDb(payload)).eq('id', id)
  if (error) throwClassified(error)
}

export async function deleteProspect(id) {
  const { data, error } = await supabase.from('prospects').delete().eq('id', id).select('id')
  if (error) throwClassified(error)
  if (!data?.length) throw new Error('Only an Admin can delete prospects.')
}

/** Set / clear the explicit links. Pass only the key you want to change. */
export async function linkProspect(id, { leadId, clientId }) {
  const row = {}
  if (leadId   !== undefined) row.lead_id   = leadId
  if (clientId !== undefined) row.client_id = clientId
  const { error } = await supabase.from('prospects').update(row).eq('id', id)
  if (error) throwClassified(error)
}

/** Searchable pickers for Link to client / lead (small, capped, server-side). */
export async function searchClientsForLink(term) {
  let q = supabase.from('clients').select('id, name, client_group').or('status.is.null,status.neq.Offboarded').order('name').limit(20)
  const t = txt(term)
  if (t) q = q.ilike('name', `%${t.replace(/[%_\\]/g, (c) => `\\${c}`)}%`)
  const { data, error } = await q
  if (error) throwClassified(error)
  return (data ?? []).map((c) => ({ id: c.id, title: c.name || 'Unnamed client', subtitle: c.client_group || '' }))
}

export async function searchLeadsForLink(term) {
  const t = txt(term)
  const pattern = t ? `%${t.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null
  const build = () => {
    let q = supabase.from('leads').select('id, company, name').order('company').limit(20)
    if (pattern) q = q.ilike('company', pattern)
    return q
  }
  // step113: a converted lead is not offered as a link target.
  const { data, error } = await withNotConverted(build)
  if (error) throwClassified(error)
  return (data ?? []).map((l) => ({ id: l.id, title: l.company || 'Unnamed lead', subtitle: l.name || '' }))
}

// ── Comments (044) ────────────────────────────────────────────────────────────

export const COMMENT_PAGE = 20
export const COMMENT_MAX = 2000
const COMMENT_COLS = 'id, org_id, prospect_id, body, created_by, created_at, updated_at, author:profiles!created_by(name, avatar_url)'

export const toComment = (r) => ({
  id:           r.id,
  orgId:        r.org_id ?? null,
  prospectId:   r.prospect_id,
  body:         r.body ?? '',
  createdBy:    r.created_by ?? null,
  createdAt:    r.created_at,
  updatedAt:    r.updated_at,
  authorName:   r.author?.name ?? '',
  authorAvatar: r.author?.avatar_url ?? null,
})

/** One page, newest first. Fetches one extra row to know whether "Show more" is needed. */
export async function listComments(prospectId, { offset = 0, limit = COMMENT_PAGE } = {}) {
  const { data, error } = await supabase.from('prospect_comments').select(COMMENT_COLS)
    .eq('prospect_id', prospectId)
    .order('created_at', { ascending: false }).order('id', { ascending: false })
    .range(offset, offset + limit)
  if (error) throwClassified(error)
  const rows = (data ?? []).map(toComment)
  return { rows: rows.slice(0, limit), hasMore: rows.length > limit }
}

export async function addComment(prospectId, body) {
  const text = String(body ?? '').trim()
  if (!text) throw new Error('Write something first.')
  if (text.length > COMMENT_MAX) throw new Error(`A comment can be at most ${COMMENT_MAX} characters.`)
  const { data, error } = await supabase.from('prospect_comments')
    .insert({ prospect_id: prospectId, body: text }).select(COMMENT_COLS).single()
  if (error) throwClassified(error)
  const saved = toComment(data)
  // step101: the saved comment must sit in the SAME company as its prospect. If the session
  // token is on another company the insert still succeeds (in that company) but the page can
  // never read it back. Say so instead of showing a success that vanishes.
  const { data: p } = await supabase.from('prospects').select('org_id').eq('id', prospectId).maybeSingle()
  const problem = commentOrgProblem(saved.orgId, p?.org_id)
  dbg('org check', { commentOrg: saved.orgId, prospectOrg: p?.org_id ?? null, problem })   // step106 debug
  if (problem) {
    await supabase.from('prospect_comments').delete().eq('id', saved.id)   // best effort: take back our own stray row
    throw new Error(problem)
  }
  return saved
}

export async function updateComment(id, body) {
  const text = String(body ?? '').trim()
  if (!text) throw new Error('A comment cannot be empty.')
  if (text.length > COMMENT_MAX) throw new Error(`A comment can be at most ${COMMENT_MAX} characters.`)
  const { data, error } = await supabase.from('prospect_comments')
    .update({ body: text }).eq('id', id).select(COMMENT_COLS)
  if (error) throwClassified(error)
  if (!data?.length) throw new Error('Only the person who wrote a comment can edit it.')
  return toComment(data[0])
}

export async function deleteComment(id) {
  const { data, error } = await supabase.from('prospect_comments').delete().eq('id', id).select('id')
  if (error) throwClassified(error)
  if (!data?.length) throw new Error('You can only delete your own comments (an Admin can delete any).')
}

// ── Convert to lead ───────────────────────────────────────────────────────────

/** Returns the new lead (leadsService shape). Throws with a plain reason. */
export async function convertProspectToLead(prospectId, user) {
  const [fresh] = await getProspectsByIds([prospectId])
  if (!fresh) throw new Error('That prospect no longer exists.')
  const reason = convertBlockReason(fresh)
  if (reason) throw new Error(`${reason}.`)

  const { createdBy, ownerId } = ownershipStamp(user)
  const lead = await insertLead({
    name:        fresh.contactName || fresh.company,
    company:     fresh.company,
    phone:       fresh.contactPhone,
    designation: fresh.designation,
    headcount:   fresh.headcount,
    notes:       fresh.comment,
    email:       '',
    stage:       'New',
    priority:    'Medium',
    source:      'Other',
    sourceOther: fresh.categoryName,
    assignee:    user?.name ?? '',
    tags:        [],
    modules:     [],
    otc: 0, mmc: 0, amc: 0, value: 0,
    createdBy, ownerId,
  })

  try {
    await linkProspect(prospectId, { leadId: lead.id })
  } catch (err) {
    try { await removeLead(lead.id) } catch { /* best effort: nothing else references it yet */ }
    throw err
  }

  logActivity({
    type: ACTIVITY_TYPES.LEAD_CREATED, actor: user?.name ?? 'Unknown', actorId: user?.id ?? null,
    action: 'created lead', subject: lead.company || lead.name,
    detail: `From prospect list: ${fresh.categoryName}`,
    entityType: 'lead', entityId: lead.id, entityLabel: lead.name,
  })
  return lead
}

// ── Categories ────────────────────────────────────────────────────────────────

const catApp = (r) => ({
  id: r.id, name: r.name, status: r.status, sortOrder: r.sort_order ?? 0,
})

export async function listCategories() {
  const { data, error } = await supabase.from('prospect_categories').select('*')
    .order('sort_order', { ascending: true }).order('name', { ascending: true })
  if (error) throwClassified(error)
  return (data ?? []).map(catApp)
}

export async function getCategoryUsage() {
  const { data, error } = await supabase.rpc('prospect_category_usage')
  if (error) throwClassified(error)
  return new Map((data ?? []).map((r) => [r.category_id, Number(r.prospects)]))
}

const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

export async function createCategory(name) {
  const { data: last, error: e1 } = await supabase.from('prospect_categories')
    .select('sort_order').order('sort_order', { ascending: false }).limit(1)
  if (e1) throwClassified(e1)
  const sort = (last?.[0]?.sort_order ?? -10) + 10
  const { data, error } = await supabase.from('prospect_categories')
    .insert({ name: cleanName(name), status: 'active', sort_order: sort }).select('*').single()
  if (error) throwClassified(error)
  return catApp(data)
}

export async function renameCategory(id, name) {
  const { error } = await supabase.from('prospect_categories').update({ name: cleanName(name) }).eq('id', id)
  if (error) throwClassified(error)
}

export async function setCategoryStatus(id, status) {
  const { error } = await supabase.from('prospect_categories').update({ status }).eq('id', id)
  if (error) throwClassified(error)
}

export async function saveCategoryOrder(updates) {
  for (const u of updates) {
    const { error } = await supabase.from('prospect_categories').update({ sort_order: u.sortOrder }).eq('id', u.id)
    if (error) throwClassified(error)
  }
}

/** Hard delete: the database refuses (RESTRICT) when prospects exist. */
export async function removeCategory(id) {
  const { error } = await supabase.from('prospect_categories').delete().eq('id', id)
  if (error) {
    if (/foreign key|violates/i.test(error.message ?? '')) throw new Error('This category still has prospects. Archive it instead.')
    throwClassified(error)
  }
}

// ── Import ────────────────────────────────────────────────────────────────────

export const IMPORT_CHUNK = 500

/**
 * Save planned rows in chunks. ON CONFLICT DO NOTHING on (org, category, name_key)
 * makes re-running the same file safe: rows that already exist are skipped.
 * Stops at the first failing chunk.
 * @returns {{ saved:number, duplicates:number, failed:null|{ fromLine, rows:number[] , message }}}
 */
export async function importProspectRows(rows, { onProgress, chunk = IMPORT_CHUNK } = {}) {
  let saved = 0; let duplicates = 0
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk)
    const payload = part.map((r) => ({
      company_name: r.company, category_id: r.categoryId, comment: r.comment,
      contact_name: r.contactName, contact_phone: r.contactPhone,
      designation: r.designation, headcount: r.headcount,
    }))
    const { data, error } = await supabase.from('prospects')
      .upsert(payload, { onConflict: 'org_id,category_id,name_key', ignoreDuplicates: true })
      .select('id')
    if (error) {
      return { saved, duplicates, failed: { lines: rows.slice(i).map((r) => r.line), message: error.message } }
    }
    const n = data?.length ?? 0
    saved += n; duplicates += part.length - n
    onProgress?.(Math.min(i + chunk, rows.length), rows.length)
  }
  return { saved, duplicates, failed: null }
}

/** Clients / leads with the same normalised name → [{ kind:'client'|'lead', id, label }]. */
export async function checkCompanyName(name) {
  if (!txt(name)) return []
  const { data, error } = await supabase.rpc('prospect_name_check', { p_name: name })
  if (error) throwClassified(error)
  return data ?? []
}
