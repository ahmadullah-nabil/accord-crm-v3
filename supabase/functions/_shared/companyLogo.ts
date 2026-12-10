// companyLogo — step118 (Settings → Company → Logo). The meeting emails show the company logo at the top when one is uploaded.
// The logo bucket is public, so the e-mail uses the plain public address. An SVG is NOT used in e-mail (Gmail and Outlook do not draw
// SVG pictures): such a company simply sends without a logo. Pure helper + one read; never throws (a missing logo is not an error).
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'

/** https://<project>.supabase.co/storage/v1/object/public/company-logos/<path>, or null when there is no usable logo. */
export function logoPublicUrl(supabaseUrl: string | undefined | null, path: string | null | undefined): string | null {
  const base = String(supabaseUrl ?? '').trim().replace(/\/$/, '')
  const p = String(path ?? '').trim()
  if (!base || !/^https:\/\//i.test(base) || !p || /\.svg$/i.test(p)) return null
  return `${base}/storage/v1/object/public/company-logos/${p.split('/').map(encodeURIComponent).join('/')}`
}

export async function companyLogoUrl(admin: SupabaseClient, orgId: string): Promise<string | null> {
  try {
    const { data, error } = await admin.from('company_settings').select('logo_path').eq('org_id', orgId).maybeSingle()
    if (error || !data) return null
    return logoPublicUrl(Deno.env.get('SUPABASE_URL'), (data as { logo_path?: string | null }).logo_path)
  } catch { return null }
}
