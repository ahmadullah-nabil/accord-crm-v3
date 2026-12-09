// meeting-rsvp — the PUBLIC answer-link API (verify_jwt = false, see config.toml). JSON only: Edge Functions cannot
// serve HTML on supabase.co, so the page people see is the React route /meeting-rsvp in the app.
//   GET  ?t=<token>   what the page may show (state, title, time, current answer). Never records anything.
//   POST {t, a}       records the answer (a = yes | maybe | no). Only the page's confirm button calls this.
// The token is checked through public.meeting_rsvp_lookup (hash). Failed lookups are limited per IP
// (public.meeting_rsvp_blocked / _note_failure, migration 055). CORS: APP_URL (and APP_URL_ALLOWED if set).
// All the rules live in _shared/rsvpApi.ts, which the Node tests run as well.
import { adminClient } from '../_shared/supabase.ts'
import { corsHeaders } from '../_shared/http.ts'
import { handleRsvp, type Found, type Loaded, type RsvpDeps } from '../_shared/rsvpApi.ts'

const admin = adminClient()

const deps = (req: Request): RsvpDeps => ({
  cors: corsHeaders(req.headers.get('Origin'), req),
  ip: (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown',
  now: () => Date.now(),

  async blocked(ip) {
    const { data, error } = await admin.rpc('meeting_rsvp_blocked', { p_ip: ip })
    if (error) throw error
    return data === true
  },
  async noteFailure(ip) {
    const { error } = await admin.rpc('meeting_rsvp_note_failure', { p_ip: ip })
    if (error) console.error('[meeting-rsvp] could not note failure:', error.message)
  },

  async find(hash): Promise<Found | null> {
    const { data, error } = await admin.rpc('meeting_rsvp_lookup', { p_hash: hash })
    if (error) throw error
    const r = Array.isArray(data) ? data[0] : data
    if (!r) return null
    return { attendeeId: r.attendee_id, state: r.state === 'current' ? 'current' : 'replaced', expiresAt: r.token_expires_at ?? null }
  },

  async load(attendeeId): Promise<Loaded | null> {
    const a = await admin.from('meeting_attendees').select('name, email, rsvp, meeting_id').eq('id', attendeeId).maybeSingle()
    if (a.error) throw a.error
    if (!a.data) return null
    const m = await admin.from('meetings')
      .select('id, org_id, title, status, starts_at, ends_at, timezone, related_type, related_id, related_label')
      .eq('id', a.data.meeting_id).maybeSingle()
    if (m.error) throw m.error
    if (!m.data) return null
    return {
      name: a.data.name ?? '', email: a.data.email ?? null, rsvp: a.data.rsvp ?? 'pending',
      meeting: {
        id: m.data.id, orgId: m.data.org_id, title: m.data.title ?? '', status: m.data.status ?? '',
        startsAt: m.data.starts_at ?? null, endsAt: m.data.ends_at ?? null, timezone: m.data.timezone ?? null,
        relatedType: m.data.related_type ?? null, relatedId: m.data.related_id ?? null, relatedLabel: m.data.related_label ?? null,
      },
    }
  },

  async record(attendeeId, hash, answer, nowIso) {
    // Only while `hash` is still the attendee's CURRENT token: a send that replaced it a moment ago wins.
    const { data, error } = await admin.from('meeting_attendees')
      .update({ rsvp: answer, rsvp_at: nowIso })
      .eq('id', attendeeId).eq('rsvp_token_hash', hash).select('id')
    if (error) throw error
    return (data?.length ?? 0) > 0
  },

  async history(row) {
    const { error } = await admin.from('activities').insert(row)
    if (error) throw error
  },
})

Deno.serve(async (req) => {
  try {
    return await handleRsvp(req, deps(req))
  } catch (e) {
    console.error('[meeting-rsvp] unexpected:', (e as Error)?.message ?? 'error')   // message only: never a token or a body
    return new Response(JSON.stringify({ error: { code: 'server', message: 'Something went wrong. Please try again.' } }), {
      status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders(req.headers.get('Origin'), req) },
    })
  }
})
