// step115b Batch 5: role chips as drawn in members.html (Admin green, Manager soft teal, plain member grey).
// BEFORE (Badge variants): Admin and Manager were both teal; AGM and Executive grey. The word is always on the chip.
// AFTER: Admin green · AGM and Manager soft teal · Employee and Executive grey. AGM/Manager and Employee/Executive
// still share a colour (the design draws three colours for the roles it shows); the text tells them apart.
import React from 'react'

const TONE = {
  Admin: 'bg-chip-green-bg text-chip-green',
  AGM: 'bg-teal-50 text-teal-800',
  Manager: 'bg-teal-50 text-teal-800',
  Employee: 'bg-chip-grey-bg text-chip-grey',
  Executive: 'bg-chip-grey-bg text-chip-grey',
}

export const roleTone = (role) => TONE[role] ?? TONE.Employee

export function RoleChip({ role }) {
  return <span className={`badge ${roleTone(role)}`}>{role}</span>
}

export default RoleChip
