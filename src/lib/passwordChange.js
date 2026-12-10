// step118 (Settings → Security): the Change password rules in one pure place (tested). The three rules the design shows are live
// (at least 10 characters, a letter and a number, matches the confirmation); the shared rules of lib/passwordRules.js (not your
// email, not your name, not a very common password) and "different from your current password" are checked on Update.
import { checkPassword, MIN_PASSWORD_LENGTH } from './passwordRules.js'

/** → { errors: { current?, next?, confirm? }, rules: [{id,label,ok}] }. */
export function validatePasswordChange({ current, next, confirm }, { email = '', name = '' } = {}) {
  const pw = String(next ?? '')
  const shared = checkPassword(pw, { email, name })
  const hasMix = /\p{L}/u.test(pw) && /\d/.test(pw)
  const matches = pw.length > 0 && pw === String(confirm ?? '')
  const rules = [
    { id: 'length', label: `At least ${MIN_PASSWORD_LENGTH} characters`, ok: pw.length >= MIN_PASSWORD_LENGTH },
    { id: 'mix', label: 'A letter and a number', ok: hasMix },
    { id: 'match', label: 'Matches the confirmation', ok: matches },
  ]
  const errors = {}
  if (!current) errors.current = 'Enter your current password.'
  if (!pw) errors.next = 'Enter a new password.'
  else if (pw.length < MIN_PASSWORD_LENGTH) errors.next = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  else if (!hasMix) errors.next = 'Use at least one letter and one number.'
  else if (!shared.ok) errors.next = shared.message
  else if (pw === current) errors.next = 'Choose a password different from your current one.'
  if (!confirm) errors.confirm = 'Confirm your new password.'
  else if (pw && confirm !== pw) errors.confirm = 'The two passwords do not match.'
  return { errors, rules }
}
