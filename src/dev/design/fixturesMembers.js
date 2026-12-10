// step115b Batch 5 (members, invitations, modules): sample rows + Edge Function stand-ins for the design harness.
// Dev only. Mirrors design-reference/members.html, members-invitations.html and modules.html.
export const FN_LOG = []   // every functions.invoke(name, { body }) lands here (read by the exercises)

export function applyMembers(tables, rpcs, { USER_ID, ORG_ID }) {
  const FK = '00000000-0000-4000-8000-0000000000c2'
  const IS = '00000000-0000-4000-8000-0000000000c3'
  const now = '2026-12-01T00:00:00Z'
  Object.assign(tables.profiles.find((p) => p.id === USER_ID), { name: 'Nabil', email: 'ashraf.nabil@accordhrm.com', department: 'Product', manager_id: null, role: 'Admin', created_at: now })
  tables.profiles.push(
    { id: FK, name: 'Farhana Karim', email: 'farhana@example.com', department: 'Sales', manager_id: USER_ID, avatar_url: null, is_active: true, role: 'Manager', created_at: now },
    { id: IS, name: 'Imran Sheikh', email: 'imran@example.com', department: 'Sales', manager_id: FK, avatar_url: null, is_active: true, role: 'Employee', created_at: now },
  )
  tables.memberships.push({ user_id: FK, org_id: ORG_ID, role: 'Manager', is_active: true }, { user_id: IS, org_id: ORG_ID, role: 'Employee', is_active: true })
  tables.org_invitations = [
    { id: 'inv-1', org_id: ORG_ID, email: 'rafiq@example.com', full_name: 'Rafiq Hasan', role: 'Employee', invited_by: USER_ID, status: 'pending', expires_at: '2026-12-14T00:00:00Z', created_at: '2026-12-07T09:00:00Z', emailed_at: '2026-12-07T09:00:00Z', last_emailed_at: '2026-12-07T09:00:00Z', email_status: 'sent', emailed_by: USER_ID },
    { id: 'inv-2', org_id: ORG_ID, email: 'tania@example.com', full_name: 'Tania Akter', role: 'Manager', invited_by: USER_ID, status: 'pending', expires_at: '2026-12-05T09:00:00Z', created_at: '2026-11-28T09:00:00Z' },
  ]
  // design numbers: HR & Admin Portal 18/3, ESS 17/3, Attendance 0/0, Payroll 22/3, Provident Fund 13/2 ...
  const names = ['HR & Admin Portal', 'ESS', 'Attendance', 'Payroll', 'Provident Fund', 'Managed Service']
  const counts = [[18, 3], [17, 3], [0, 0], [22, 3], [13, 2], [2, 0]]
  tables.org_modules = names.map((name, i) => ({ id: `mod-${i + 1}`, org_id: ORG_ID, name, description: null, status: 'active', sort_order: i * 10 }))
  rpcs.org_module_usage = () => names.map((_, i) => ({ module_id: `mod-${i + 1}`, lead_count: counts[i][0], client_count: counts[i][1] }))
  rpcs.rename_org_module = ({ module_id, new_name }) => { const m = tables.org_modules.find((x) => x.id === module_id); if (m) m.name = new_name; return [{ leads_updated: 3, clients_updated: 1 }] }
  rpcs.remove_org_module = ({ module_id }) => { const i = names.indexOf(tables.org_modules.find((x) => x.id === module_id)?.name); return counts[i]?.[0] + counts[i]?.[1] === 0 ? 'deleted' : 'archived' }
  rpcs.set_member_role = () => null
}

// Edge Function stand-ins: shaped like the real ones' answers (token / one-time password shown once).
export function invokeFunction(name, opts) {
  const body = opts?.body ?? {}
  FN_LOG.push({ name, body });
  (globalThis.__writes ??= []).push({ fn: name, body })
  if (name === 'create-invite') {
    const email = body.email ?? 'rafiq@example.com'
    if (globalThis.__inviteRateLimited) return { data: null, error: { name: 'FunctionsHttpError', context: { status: 429, json: async () => ({ error: { code: 'rate_limited', message: 'An email was sent for this invitation less than a minute ago. Wait a moment, then try again.' } }) } } }
    const mail = !body.sendEmail ? { requested: false } : globalThis.__emailFail ? { requested: true, sent: false, kind: 'auth', error: 'The mailbox refused the message.' } : { requested: true, sent: true }
    return { data: { token: 'T'.repeat(43), invite: { id: body.reissueId || 'inv-new', email: body.reissueId ? 'rafiq@example.com' : email, expiresAt: '2026-12-16T09:00:00Z' }, email: mail }, error: null }
  }
  if (name === 'create-user') return { data: { ok: true, user: { id: 'user-new', email: body.email, name: body.fullName, role: body.role }, temporaryPassword: body.password, profileUpdated: true }, error: null }
  if (name === 'reset-user-password') return { data: { ok: true, temporaryPassword: 'Temp-Pass-1234' }, error: null }
  if (name === 'revoke-invite') return { data: { ok: true }, error: null }
  return { data: {}, error: null }
}
