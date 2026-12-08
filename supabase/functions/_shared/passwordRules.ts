// ─── passwordRules (server copy of src/lib/passwordRules.js) ──────────────────
// step106. THE password rules, one helper for the invite sign-up page and the "Set your new
// password" page. Pure (no React). The server keeps an identical copy in
// supabase/functions/_shared/passwordRules.ts and enforces it again; a test runs both on the
// same inputs. Change one, change the other.
//
// Rules: at least 10 characters · not your email · not your name · not the temporary password
// (when there is one) · not on the small list of very common passwords.

export const MIN_PASSWORD_LENGTH = 10

export const COMMON_PASSWORDS = [
  '1234567890', '12345678910', '0123456789', '1111111111', '0000000000', '1234512345',
  'password', 'password1', 'password12', 'password123', 'password1234', 'passw0rd123', 'p@ssw0rd123',
  'qwertyuiop', 'qwerty1234', 'qwerty12345', 'qwertyuiop123', '1qaz2wsx3e', 'asdfghjkl1',
  'iloveyou12', 'iloveyou123', 'letmein123', 'welcome123', 'welcome1234', 'admin12345', 'admin123456',
  'changeme123', 'changeme1234', 'abcdefghij', 'abc1234567', 'abcd123456', 'monkey1234', 'dragon1234',
  'football123', 'baseball123', 'sunshine123', 'princess123', 'trustno1234', 'accord12345', 'accord123456',
  'accordcrm123', 'temp123456', 'temp1234567', 'temporary123', 'newpassword1', 'newpassword123',
]

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase()

/** → { ok, rules: [{ id, label, ok }], message }. `email`, `name`, `temp` are optional context.
 *  `message` is the first rule that fails, worded for an error line ('' when all pass). */
export function checkPassword(password: unknown, { email = '', name = '', temp = '' }: { email?: string; name?: string; temp?: string } = {}) {
  const pw = String(password ?? '')
  const low = pw.toLowerCase()
  const rules = [
    { id: 'length',    label: `At least ${MIN_PASSWORD_LENGTH} characters`, fail: `Use at least ${MIN_PASSWORD_LENGTH} characters.`, ok: pw.length >= MIN_PASSWORD_LENGTH },
    { id: 'notEmail',  label: 'Not your email address', fail: 'Your password cannot be your email address.', ok: !norm(email) || low !== norm(email) },
    { id: 'notName',   label: 'Not your name', fail: 'Your password cannot be your name.', ok: !norm(name) || low !== norm(name) },
    ...(temp ? [{ id: 'notTemp', label: 'Different from the temporary password', fail: 'Choose a password different from the temporary one.', ok: pw !== String(temp) }] : []),
    { id: 'notCommon', label: 'Not a very common password', fail: 'That password is too common. Choose another.', ok: !COMMON_PASSWORDS.includes(low) },
  ]
  const first = rules.find((r) => !r.ok)
  return { ok: !first, rules: rules.map(({ id, label, ok }) => ({ id, label, ok })), message: first ? first.fail : '' }
}
