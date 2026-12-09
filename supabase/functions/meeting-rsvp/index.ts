// meeting-rsvp — the PUBLIC answer-link API (verify_jwt = false, see config.toml). JSON only: Edge Functions cannot
// serve HTML on supabase.co, so the page people see is the React route /meeting-rsvp in the app.
//   GET  ?t=<token>   what the page may show (state, title, time, current answer). Never records anything.
//   POST {t, a}       records the answer (a = yes | maybe | no). Only the page's confirm button calls this.
// The token is checked through public.meeting_rsvp_lookup (hash). Failed lookups are limited per IP
// (public.meeting_rsvp_blocked / _note_failure, migration 055). CORS: APP_URL (and APP_URL_ALLOWED if set).
// All the rules live in _shared/rsvpApi.ts, which the Node tests run as well.
import { adminClient } from '../_shared/supabase.ts'
import { corsHeaders } from '../_shared/http.ts'
import { handleRsvp, type AnswerNotification, type Found, type Loaded, type RsvpDeps } from '../_shared/rsvpApi.ts'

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
    const a = await admin.from('meeting_attendees').select('name, email, rsvp, meeting_id, user_id').eq('id', attendeeId).maybeSingle()
    if (a.error) throw a.error
    if (!a.data) return null
    const m = await admin.from('meetings')
      .select('id, org_id, title, status, starts_at, ends_at, timezone, related_type, related_id, related_label, organizer_id, organizer')
      .eq('id', a.data.meeting_id).maybeSingle()
    if (m.error) throw m.error
    if (!m.data) return null
    return {
      name: a.data.name ?? '', email: a.data.email ?? null, userId: a.data.user_id ?? null, rsvp: a.data.rsvp ?? 'pending',
      meeting: {
        id: m.data.id, orgId: m.data.org_id, title: m.data.title ?? '', status: m.data.status ?? '',
        startsAt: m.data.starts_at ?? null, endsAt: m.data.ends_at ?? null, timezone: m.data.timezone ?? null,
        relatedType: m.data.related_type ?? null, relatedId: m.data.related_id ?? null, relatedLabel: m.data.related_label ?? null,
        organizerId: m.data.organizer_id ?? null, organizer: m.data.organizer ?? null,
      },
    }
  },

  async record(attendeeId, hash, answer, nowIso) {
    // Only while `hash` is still the attendee's CURRENT token: a send that replaced it a moment ago wins.
    // The row is updated only if the answer is DIFFERENT, so "changed" is decided by the write itself: two overlapping
    // requests with the same answer cannot both change it (and so cannot both notify the organizer).
    const upd = await admin.from('meeting_attendees')
      .update({ rsvp: answer, rsvp_at: nowIso })
      .eq('id', attendeeId).eq('rsvp_token_hash', hash).neq('rsvp', answer).select('id')
    if (upd.error) throw upd.error
    if ((upd.data?.length ?? 0) > 0) return { matched: true, changed: true }
    // Nothing changed: either the same answer again (link still current) or the link was replaced just now.
    const still = await admin.from('meeting_attendees').select('id').eq('id', attendeeId).eq('rsvp_token_hash', hash).maybeSingle()
    if (still.error) throw still.error
    return { matched: !!still.data, changed: false }
  },

  async history(row) {
    const { error } = await admin.from('activities').insert(row)
    if (error) throw error
  },

  async notify(n: AnswerNotification) {
    // Who is the organizer? meetings.organizer_id when it is set; otherwise the ONE active member of this company whose
    // name equals the organizer's name. No match, or more than one, means nobody is notified (never a guess).
    let userId = n.organizerId
    if (!userId && n.organizerName?.trim()) {
      const ms = await admin.from('memberships').select('user_id').eq('org_id', n.orgId).eq('is_active', true)
      if (ms.error) throw ms.error
      const ids = (ms.data ?? []).map((r: { user_id: string }) => r.user_id)
      if (ids.length) {
        const ps = await admin.from('profiles').select('id, name').in('id', ids)
        if (ps.error) throw ps.error
        const want = n.organizerName.trim().toLowerCase()
        const hits = (ps.data ?? []).filter((p: { name: string | null }) => (p.name ?? '').trim().toLowerCase() === want)
        if (hits.length === 1) userId = hits[0].id
      }
    }
    if (!userId) { console.error('[meeting-rsvp] organizer could not be identified; no notification'); return }
    if (userId === n.attendeeUserId) return          // the organizer answering their own invitation is not news
    const { error } = await admin.from('notifications').insert({ ...n.row, user_id: userId, org_id: n.orgId })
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
