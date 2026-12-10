// step115b Batch 5: the Add member rules, unchanged from step106 (they used to be inline in MemberAddModal), as a pure
// function so the field-side errors and the tests share them. `checkPassword` is passed in (lib/passwordRules.js).
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateMemberForm({ fullName, email, mode, password, checkPassword }) {
  const errors = {}
  if (!String(fullName ?? '').trim()) errors.fullName = 'Enter the full name.'
  if (!EMAIL_RE.test(String(email ?? '').trim())) errors.email = 'Enter a valid email address.'
  if (mode === 'create') {
    const chk = checkPassword(password, { email: String(email ?? '').trim(), name: String(fullName ?? '').trim() })
    if (!chk.ok) errors.password = chk.message
  }
  return errors
}

// step115b Batch 5 (owner answer 6): the body sent to the EXISTING create-invite function. Department and Manager are
// optional and only travel on the invitation path; the temporary-password path never sends them.
// create-invite reads `department` and `managerId` from the body (supabase/functions/create-invite).
export function buildInvitePayload({ email, fullName, role, department, managerId, sendEmail = false }) {
  const p = { email: String(email ?? '').trim(), fullName: String(fullName ?? '').trim(), role }
  if (sendEmail) p.sendEmail = true   // step118: also e-mail the link (create-invite)
  const d = String(department ?? '').trim()
  if (d) p.department = d.slice(0, 120)
  if (managerId) p.managerId = managerId
  return p
}
