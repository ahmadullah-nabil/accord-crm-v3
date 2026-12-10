// step115b Batch 4: the select of the design forms: input look + the small grey ▾ at the right (no native arrow).
// step117 A2: now the shared custom Select (ui/Select.jsx); same props as before.
import React from 'react'
import { Select } from './Select.jsx'

export function SelectField({ className = 'input-base', children, ...rest }) {
  return <Select {...rest} className={className}>{children}</Select>
}

export default SelectField
