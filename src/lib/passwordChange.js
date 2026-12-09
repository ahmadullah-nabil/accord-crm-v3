// step115b Batch 5: the Change password rules in one pure place (tested). Rules = lib/passwordRules.js + "different from your current password".
import { checkPassword } from './passwordRules.js'

/** → { errors: { current?, next?, confirm? }, rules: [{id,label,ok}] }. Pure: the page's rules in one place (tested). */
export function validatePasswordChange({ current, next, confirm }, { email = '', name = '' } = {}) {
  const check = checkPassword(next, { email, name })
  const differs = !next || next !== current
  const rules = [...check.rules, { id: 'differs', label: 'Different from your current password', ok: differs }]
  const errors = {}
  if (!current) errors.current = 'Enter your current password.'
  if (!next) errors.next = 'Enter a new password.'
  else if (!check.ok) errors.next = check.message
  else if (!differs) errors.next = 'Choose a password different from your current one.'
  if (!confirm) errors.confirm = 'Confirm your new password.'
  else if (next && confirm !== next) errors.confirm = 'The two passwords do not match.'
  return { errors, rules }
}

