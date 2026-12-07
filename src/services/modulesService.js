// ─── Modules Service ──────────────────────────────────────────────────────────
//
// step077. ALL Supabase access for the managed module list (migrations 037/038).
// Pair it with hooks/useOrgModules.js — together they are the ONLY door to the
// list; do not query org_modules from components.
//
// RLS does the tenancy: every member reads their org's rows, only an Admin
// writes. org_id is never sent — the column default fills it from the JWT.

import { supabase }        from '../lib/supabaseClient.js'
import { throwClassified } from '../lib/supabaseErrors.js'
import { normalizeName }   from '../lib/moduleList.js'

const toApp = (r) => ({
  id:          r.id,
  orgId:       r.org_id,
  name:        r.name,
  description: r.description ?? '',
  status:      r.status,
  sortOrder:   r.sort_order ?? 0,
  createdAt:   r.created_at,
  updatedAt:   r.updated_at,
})

export async function listOrgModules() {
  const { data, error } = await supabase
    .from('org_modules').select('*')
    .order('sort_order', { ascending: true }).order('name', { ascending: true })
  if (error) throwClassified(error)
  return (data ?? []).map(toApp)
}

/** New modules go to the end of the list (max sort_order + 10). */
export async function createOrgModule({ name, description }) {
  const { data: last, error: e1 } = await supabase
    .from('org_modules').select('sort_order').order('sort_order', { ascending: false }).limit(1)
  if (e1) throwClassified(e1)
  const sort = (last?.[0]?.sort_order ?? -10) + 10
  const { data, error } = await supabase
    .from('org_modules')
    .insert({ name: normalizeName(name), description: normalizeName(description) || null, status: 'active', sort_order: sort })
    .select('*').single()
  if (error) throwClassified(error)
  return toApp(data)
}

export async function updateOrgModuleDescription(id, description) {
  const { error } = await supabase.from('org_modules')
    .update({ description: normalizeName(description) || null }).eq('id', id)
  if (error) throwClassified(error)
}

export async function setOrgModuleStatus(id, status) {
  const { error } = await supabase.from('org_modules').update({ status }).eq('id', id)
  if (error) throwClassified(error)
}

/** `updates` = [{ id, sortOrder }] */
export async function saveOrgModuleOrder(updates) {
  for (const u of updates) {
    const { error } = await supabase.from('org_modules').update({ sort_order: u.sortOrder }).eq('id', u.id)
    if (error) throwClassified(error)
  }
}

// ── RPCs (038) ────────────────────────────────────────────────────────────────

/** → Map(moduleId → { leads, clients }) */
export async function getModuleUsage() {
  const { data, error } = await supabase.rpc('org_module_usage')
  if (error) throwClassified(error)
  return new Map((data ?? []).map((r) => [r.module_id, { leads: Number(r.lead_count), clients: Number(r.client_count) }]))
}

/** → { leads, clients } updated */
export async function renameOrgModule(id, newName) {
  const { data, error } = await supabase.rpc('rename_org_module', { module_id: id, new_name: normalizeName(newName) })
  if (error) throwClassified(error)
  const r = Array.isArray(data) ? data[0] : data
  return { leads: Number(r?.leads_updated ?? 0), clients: Number(r?.clients_updated ?? 0) }
}

/** → 'deleted' | 'archived' */
export async function removeOrgModule(id) {
  const { data, error } = await supabase.rpc('remove_org_module', { module_id: id })
  if (error) throwClassified(error)
  return data
}
