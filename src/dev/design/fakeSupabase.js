// step115b: in-memory stand-in for the Supabase client, used ONLY by `vite --mode design`.
import { tables, rpcs, USER_ID, ORG_ID } from './fixtures.js'
import { invokeFunction } from './fixturesMembers.js'

globalThis.__tables = tables   // step116 Batch 3: lets a browser exercise change a row while a page is open (e.g. an answer arriving)

const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '')
const token = `${b64({ alg: 'none' })}.${b64({ sub: USER_ID, org_id: ORG_ID, exp: 4102444800 })}.x`
const user = { id: USER_ID, email: 'nabil@example.com', user_metadata: { name: 'Nabil' }, email_confirmed_at: '2026-01-01', created_at: '2026-01-01T00:00:00Z' }
const session = { access_token: token, refresh_token: 'x', expires_at: 4102444800, user }

const guest = typeof location !== "undefined" && new URLSearchParams(location.search).has("guest")

const like = (v, pat) => String(v ?? "").toLowerCase().includes(String(pat).replace(/%/g, "").toLowerCase())

// Dev-only write log (read by the design exercises): window.__writes = [{ table, op, payload }]
const log = (e) => { (globalThis.__writes ??= []).push(e) }
// Edge Function stand-ins (dev only). Integrations: one connected Google account, so Disconnect / Connect can be exercised.
const fnFake = {
  'integration-list': async () => ({ data: { accounts: (globalThis.__integrationAccounts ??= [{ id: 'acc-1', provider: 'google', capabilities: ['email', 'calendar'], status: 'connected', account_email: 'nabil@example.com' }]), catalogue: [{ id: 'google', capabilities: ['email', 'calendar'] }, { id: 'microsoft', capabilities: ['email', 'calendar'] }] }, error: null }),
  'integration-disconnect': async (o) => { log({ table: 'fn:integration-disconnect', op: 'invoke', payload: o?.body }); globalThis.__integrationAccounts = (globalThis.__integrationAccounts ?? []).filter((x) => x.id !== o?.body?.accountId); return { data: { disconnected: true, revokedAtProvider: true }, error: null } },
  'send-meeting-invites': async (o) => { log({ table: 'fn:send-meeting-invites', op: 'invoke', payload: o?.body }); return { data: globalThis.__inviteReply ?? { ok: true, sent: 0, failed: 0, results: [], removed: [], mailConfigured: true }, error: null } },
  'email-sending': async (o) => { log({ table: 'fn:email-sending', op: 'invoke', payload: o?.body }); return { data: o?.body?.action === 'test' ? (globalThis.__testReply ?? { ok: true, provider: 'zoho', to: 'nabil@accord.example' }) : (globalThis.__emailStatus ?? { ok: true, configured: true, provider: 'zoho', fromAddress: 'ashraf.nabil@accordhrm.com', fromName: 'Accord Technologies Limited', missing: [], errors: [] }), error: null } },
  'oauth-start': async (o) => { log({ table: 'fn:oauth-start', op: 'invoke', payload: o?.body }); return { data: { authUrl: '#oauth-' + o?.body?.provider + '-' + o?.body?.capability }, error: null } },
}

function builder(table) {
  const rec = (op, payload) => log({ table, op, payload })
  const f = []
  let single = false, maybe = false, head = false, byId = false, upd = null
  const q = {
    select(_s, o) { head = !!o?.head; return q },
    insert(p) { rec('insert', p); return q }, update(p) { rec('update', p); upd = p; return q }, upsert(p) { rec('upsert', p); return q }, delete() { rec('delete'); return q },
    eq: (c, v) => { if (c === 'id') byId = true; f.push((r) => r[c] === v); return q },
    neq: (c, v) => (f.push((r) => r[c] !== v), q),
    is: (c, v) => (f.push((r) => (v === null ? r[c] == null : r[c] === v)), q),
    in: (c, v) => (f.push((r) => v.includes(r[c])), q),
    ilike: (c, pat) => (f.push((r) => like(r[c], pat)), q),
    or: (expr) => { const parts = String(expr).split(",").map((p) => p.split(".")); f.push((r) => parts.some(([c, op, ...v]) => op === "ilike" ? like(r[c], v.join(".")) : op === "eq" ? String(r[c]) === v.join(".") : true)); return q },
    not: () => q, like: () => q, contains: () => q, match: () => q, filter: () => q,
    lt: (c, v) => (f.push((r) => r[c] < v), q), lte: (c, v) => (f.push((r) => r[c] <= v), q),
    gt: (c, v) => (f.push((r) => r[c] > v), q), gte: (c, v) => (f.push((r) => r[c] >= v), q),
    order: () => q, limit: () => q, range: () => q, abortSignal: () => q,
    single() { single = true; return q }, maybeSingle() { maybe = true; return q },
    then(res, rej) {
      let rows = (tables[table] ?? []).filter((r) => (byId || (!r._detail_only && (!r._screen || r._screen === globalThis.__designScreen))) && f.every((p) => p(r)))   // _detail_only rows: by id only
      if (upd) rows.forEach((r) => Object.assign(r, upd))   // step116d: an update changes the fixture row, so the code that reads the result back sees it
      const out = single || maybe ? { data: rows[0] ?? null, error: single && !rows[0] ? { code: 'PGRST116', message: 'none' } : null }
        : { data: head ? null : rows, count: rows.length, error: null }
      return Promise.resolve(out).then(res, rej)
    },
  }
  return q
}

export const supabase = {
  from: builder,
  rpc: (name, args) => {
    log({ rpc: name, args })
    const fn = rpcs[name]
    return Promise.resolve({ data: fn ? fn(args) : null, error: null })
  },
  auth: {
    getSession: async () => ({ data: { session: guest ? null : session }, error: null }),
    getUser: async () => ({ data: { user }, error: null }),
    refreshSession: async () => ({ data: { session }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    updateUser: async () => ({ data: { user }, error: null }),
    signOut: async () => ({ error: null }),
    signInWithPassword: async () => ({ data: { user, session }, error: null }),
    signUp: async () => ({ data: { user, session }, error: null }),
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
    resend: async () => ({ data: {}, error: null }),
  },
  functions: { invoke: async (name, opts) => { const h = fnFake[name]; return h ? h(opts) : invokeFunction(name, opts) } },
  __fake: true,
  storage: { from: (bucket) => ({ upload: async (path) => { log({ table: 'storage:' + bucket, op: 'upload', payload: { path } }); return { data: {}, error: null } }, getPublicUrl: (path) => ({ data: { publicUrl: path ? 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' : '' } }), remove: async (paths) => { log({ table: 'storage', op: 'remove', payload: { paths } }); return { data: {}, error: null } }, createSignedUrl: async () => ({ data: { signedUrl: '' }, error: null }) }) },
  channel: () => { const c = { on: () => c, subscribe: () => c, unsubscribe() {} }; return c },
  removeChannel: async () => {},
  getChannels: () => [],
}
export const isSupabaseConfigured = () => true

