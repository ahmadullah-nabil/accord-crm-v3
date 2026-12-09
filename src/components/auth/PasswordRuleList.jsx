// step106. The live rule list under a new-password field (rules from lib/passwordRules.js).
// step115b: drawn as in design-reference/set-password.html: 18px circle chips (green tick when met, grey when not),
// 13.5px text, 10px gap, 8px between rules. Met / not met is also said in words for screen readers.
import React from 'react'
import { checkPassword } from '../../lib/passwordRules.js'

export function PasswordRuleList({ password, email, name, temp }) {
  const { rules } = checkPassword(password, { email, name, temp })
  const typed = String(password ?? '').length > 0
  return (
    <ul className="flex flex-col gap-2 text-ds-13.5 m-0 p-0 list-none" aria-label="Password rules">
      {rules.map((r) => {
        const met = typed && r.ok
        return (
          <li key={r.id} className={`flex gap-2.5 items-center ${met ? 'text-chip-green' : 'text-gray-600'}`}>
            <span aria-hidden="true" className={`flex-shrink-0 w-[18px] h-[18px] rounded-full inline-flex items-center justify-center text-[11px] font-bold ${met ? 'bg-chip-green-bg' : 'bg-chip-grey-bg'}`}>
              {met ? '✓' : ''}
            </span>
            <span className="sr-only">{met ? 'Met: ' : 'Not met: '}</span>
            {r.label}
          </li>
        )
      })}
    </ul>
  )
}

export default PasswordRuleList
