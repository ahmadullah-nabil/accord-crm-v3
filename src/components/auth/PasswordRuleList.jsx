// step106. The live rule list under a new-password field (rules from lib/passwordRules.js).
import React from 'react'
import { Check, Circle } from 'lucide-react'
import { checkPassword } from '../../lib/passwordRules.js'

export function PasswordRuleList({ password, email, name, temp }) {
  const { rules } = checkPassword(password, { email, name, temp })
  const typed = String(password ?? '').length > 0
  return (
    <ul className="space-y-1 text-xs" aria-label="Password rules">
      {rules.map((r) => (
        <li key={r.id} className={`flex items-center gap-1.5 ${!typed ? 'text-gray-500' : r.ok ? 'text-emerald-700' : 'text-gray-500'}`}>
          {typed && r.ok ? <Check size={12} className="flex-shrink-0" /> : <Circle size={10} className="flex-shrink-0" />}
          {r.label}
        </li>
      ))}
    </ul>
  )
}

export default PasswordRuleList
