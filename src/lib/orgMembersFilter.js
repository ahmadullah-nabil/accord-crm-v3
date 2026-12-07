// ─── lib/orgMembersFilter.js ──────────────────────────────────────────────────
// step073. profiles RLS (shares_org_with) lets you read anyone you share ANY
// company with, not only the company you are acting in. Lists of people (Members
// page, assignee pickers) are therefore narrowed to the active company here.
// step086: and each row's `role` is replaced by the person's membership role in
// the active company (profiles.role is a legacy copy and may be wrong or stale).
// `roles` null/undefined = "could not find out" → show everyone as-is (old behaviour).
// step090 (A1): the signed-in person is ALWAYS in the list (they are, by definition,
// a member of the company they are acting in). An empty roster therefore shows them
// alone instead of "0 members / No users found".
export function scopeToOrg(rows, roles, selfId = null) {
  if (!roles) return rows
  return rows
    .filter((r) => roles.has(r.id) || (selfId && r.id === selfId))
    .map((r) => ({ ...r, role: roles.get(r.id) || r.role }))
}
