// step115b Batch 4: the select of the design forms: input look + the small grey ▾ at the right (no native arrow).
import React from 'react'

export function SelectField({ className = 'input-base', children, ...rest }) {
  return (
    <div className="relative">
      <select {...rest} className={`${className} appearance-none pr-9 cursor-pointer`}>{children}</select>
      <span aria-hidden="true" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] text-gray-500 pointer-events-none">{'▾'}</span>
    </div>
  )
}

export default SelectField
