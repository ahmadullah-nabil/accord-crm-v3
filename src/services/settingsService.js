// ─── Settings Service ─────────────────────────────────────────────────────────
// step118. Persistence for Settings. Called only by hooks/useSettings.js.
//   public.profiles          full name, phone, department (teamService) + job_title, bio, avatar_path, avatar_url (059)
//   public.company_settings  one row per company, Admin/AGM writable (RLS): details, default currency/VAT, financial year, logo
//   storage buckets          avatars (own folder), company-logos (Admins, folder = company id)  (059)
//   auth                     password change, sign out here / everywhere else
// Per-person choices (bell, e-mail, first page, sort, rows, export) live in services/userPrefsService.js; display choices are
// per device (lib/display.js). Nothing here uses a service-role key: every call runs as the signed-in person.
import { supabase } from '../lib/supabaseClient.js'
import { DEFAULT_COMPANY } from '../lib/settingsData.js'
import { publicUrl, uploadWithProgress, removeObject } from '../lib/storageUpload.js'

export const WORKSPACE_ORG_ID = '00000000-0000-0000-0000-000000000001'

export async function activeOrgId() {
  const { data, error } = await supabase.rpc('my_organizations')
  if (error) return WORKSPACE_ORG_ID
  return (data ?? []).find((o) => o.is_current)?.org_id ?? WORKSPACE_ORG_ID
}

const MISSING_TABLE = new Set(['42P01', 'PGRST205'])
const MISSING_COLUMN = new Set(['42703', 'PGRST204'])   // 059 has not been run yet: the new columns are not there

// ── Company ───────────────────────────────────────────────────────────────────
export function toAppCompany(row) {
  if (!row) return { ...DEFAULT_COMPANY }
  return {
    name: row.name ?? '', website: row.website ?? '', phone: row.phone ?? '', address: row.address ?? '', taxId: row.tax_id ?? '',
    currency: row.currency || DEFAULT_COMPANY.currency,
    fiscalYear: row.fiscal_year || DEFAULT_COMPANY.fiscalYear,
    defaultVatRate: row.default_vat_rate == null ? null : Number(row.default_vat_rate),
    logoPath: row.logo_path ?? '',
    logoUrl: row.logo_path ? publicUrl('company-logos', row.logo_path) : null,
  }
}

export function toDbCompany(p = {}) {
  const row = {}
  const t = (k, col) => { if (p[k] !== undefined) row[col] = p[k] ?? '' }
  t('name', 'name'); t('website', 'website'); t('phone', 'phone'); t('address', 'address'); t('taxId', 'tax_id')
  t('currency', 'currency'); t('fiscalYear', 'fiscal_year')
  if (p.defaultVatRate !== undefined) row.default_vat_rate = p.defaultVatRate === '' || p.defaultVatRate == null ? null : Number(p.defaultVatRate)
  if (p.logoPath !== undefined) row.logo_path = p.logoPath || null
  return row
}

export async function getCompanySettings() {
  const orgId = await activeOrgId()
  const { data, error } = await supabase.from('company_settings').select('*').eq('org_id', orgId).maybeSingle()
  if (error) {
    if (MISSING_TABLE.has(error.code)) return { ...DEFAULT_COMPANY }
    throw error
  }
  return toAppCompany(data)
}

/** RLS rejects this for anyone who is not Admin or AGM; the rejection is surfaced, never swallowed. */
export async function saveCompanySettings(payload) {
  const orgId = await activeOrgId()
  const { data, error } = await supabase
    .from('company_settings')
    .upsert({ ...toDbCompany(payload), org_id: orgId, updated_at: new Date().toISOString() }, { onConflict: 'org_id' })
    .select().single()
  if (error) {
    if (MISSING_COLUMN.has(error.code)) throw new Error('The database update for Settings (059) has not been run yet, so this cannot be saved.')
    throw error
  }
  return toAppCompany(data)
}

// ── Company logo (png, svg, webp; up to 2 MB) ─────────────────────────────────
export const LOGO_TYPES = { 'image/png': 'png', 'image/svg+xml': 'svg', 'image/webp': 'webp' }
export const LOGO_MAX = 2 * 1024 * 1024

export async function uploadCompanyLogo(file, { onProgress, signal } = {}) {
  const ext = LOGO_TYPES[file?.type]
  if (!ext) throw new Error('Use a PNG, SVG or WebP picture.')
  if (file.size > LOGO_MAX) throw new Error('The logo is larger than 2 MB.')
  const orgId = await activeOrgId()
  const path = `${orgId}/logo-${Date.now()}.${ext}`
  await uploadWithProgress({ bucket: 'company-logos', path, body: file, contentType: file.type, onProgress, signal })
  return saveCompanySettings({ logoPath: path })
}

export async function removeCompanyLogo(currentPath) {
  const saved = await saveCompanySettings({ logoPath: '' })
  await removeObject('company-logos', currentPath)
  return saved
}

/** Public, no sign-in needed (the sign-in page): the logo path when the company is unambiguous, else null. Never throws. */
export async function getPublicLogoUrl() {
  try {
    const { data, error } = await supabase.rpc('public_company_logo_path')
    if (error || !data) return null
    return publicUrl('company-logos', data)
  } catch { return null }
}

// ── Profile: fields without a column in the team list (059) ───────────────────
export async function getProfileExtras(userId) {
  if (!userId) return { jobTitle: '', bio: '' }
  const { data, error } = await supabase.from('profiles').select('job_title, bio').eq('id', userId).maybeSingle()
  if (error) {
    if (MISSING_COLUMN.has(error.code)) return { jobTitle: '', bio: '' }
    throw error
  }
  return { jobTitle: data?.job_title ?? '', bio: data?.bio ?? '' }
}

export async function saveProfileExtras(userId, { jobTitle, bio }) {
  const { error } = await supabase.from('profiles')
    .update({ job_title: (jobTitle ?? '').trim() || null, bio: (bio ?? '').trim() || null }).eq('id', userId)
  if (error) {
    if (MISSING_COLUMN.has(error.code)) throw new Error('The database update for Settings (059) has not been run yet, so job title and bio cannot be saved.')
    throw error
  }
  return { jobTitle: jobTitle ?? '', bio: bio ?? '' }
}

// ── Profile photo ─────────────────────────────────────────────────────────────
// `blob` is the already cropped 512 px JPEG made by lib/avatarImage.js. Stored under the person's own folder; the public URL
// goes to profiles.avatar_url (what the app reads everywhere) and the path to avatar_path (so the old file can be removed).
export async function uploadAvatar(userId, blob, { onProgress, signal } = {}) {
  const { data: old } = await supabase.from('profiles').select('avatar_path').eq('id', userId).maybeSingle().then((r) => r, () => ({ data: null }))
  const path = `${userId}/avatar-${Date.now()}.jpg`
  await uploadWithProgress({ bucket: 'avatars', path, body: blob, contentType: 'image/jpeg', onProgress, signal })
  const url = publicUrl('avatars', path)
  const { error } = await supabase.from('profiles').update({ avatar_url: url, avatar_path: path }).eq('id', userId)
  if (error) {
    await removeObject('avatars', path)
    if (MISSING_COLUMN.has(error.code)) throw new Error('The database update for Settings (059) has not been run yet, so the photo cannot be saved.')
    throw error
  }
  if (old?.avatar_path && old.avatar_path !== path) await removeObject('avatars', old.avatar_path)
  return url
}

export async function removeAvatar(userId) {
  const { data: old } = await supabase.from('profiles').select('avatar_path').eq('id', userId).maybeSingle().then((r) => r, () => ({ data: null }))
  const { error } = await supabase.from('profiles').update({ avatar_url: null, avatar_path: null }).eq('id', userId)
  if (error) {
    if (!MISSING_COLUMN.has(error.code)) throw error
    const { error: e2 } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', userId)   // before 059: only the url
    if (e2) throw e2
  }
  if (old?.avatar_path) await removeObject('avatars', old.avatar_path)
  return null
}

// ── Security ──────────────────────────────────────────────────────────────────
/** The current password is verified by signing in with it (updateUser alone would accept anything), then the new one is set. */
export async function changePasswordService(currentPassword, newPassword) {
  const { data: userData, error: userErr } = await supabase.auth.getUser()
  if (userErr) throw userErr
  const email = userData?.user?.email
  if (!email) throw new Error('Not authenticated.')
  if (currentPassword === newPassword) throw new Error('The new password must be different from the current one.')
  const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password: currentPassword })
  if (signInErr) throw new Error('The current password is not correct.')
  const { error: updateErr } = await supabase.auth.updateUser({ password: newPassword })
  if (updateErr) throw updateErr
  return { success: true }
}

/** Sign out every other browser and device, keep this one. */
export async function signOutOtherDevices() {
  const { error } = await supabase.auth.signOut({ scope: 'others' })
  if (error) throw error
}
