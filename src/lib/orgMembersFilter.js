// ─── lib/orgMembersFilter.js ──────────────────────────────────────────────────
// step073. profiles RLS (shares_org_with) lets you read anyone you share ANY
// company with, not only the company you are acting in. Lists of people (Members
// page, assignee pickers) are therefore narrowed to the active company here.
// `memberIds` null/undefined = "could not find out" → show everyone (old behaviour).
export function filterToMembers(rows, memberIds) {
  if (!memberIds) return rows
  return rows.filter((r) => memberIds.has(r.id))
}
