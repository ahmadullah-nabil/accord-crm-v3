// step115b Batch 4: the building blocks of design-reference/client-form.html, terms-dialog.html and convert-dialog.html.
//   FormCard   white card, 12px radius, 22px padding, 16px gap, 16/700 title (+ "(optional)" 13px muted)
//   Grid       1/2/3-column grid, 16px gap
//   SelectInput  a native <select> drawn like the design's select box (the ▾ glyph, no browser arrow)
//   PillRadio  the drawn radio pills (Flat tier / Per employee, Instalments / Waived, ...)
//   ModulePills  the module chips (selected = soft teal with a teal border)
//   Link       the teal underlined text action ("Add contact", "Add tier")
// Labels, errors and hints come from ui/FormKit.jsx (FormField), restyled to the design's 13/600 label, 12.5 muted hint and
// red (#B42318) error text and border.
import React from 'react'

export function FormCard({ title, optional = false, children, className = '' }) {
  return (
    <section className={`bg-white border border-gray-200 rounded-3xl p-[22px] flex flex-col gap-4 ${className}`}>
      {title && (
        <div className="text-base font-bold">
          {title}
          {optional && <span className="font-medium text-gray-500 text-[13px]"> (optional)</span>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Grid({ cols = 2, children, className = '' }) {
  const c = cols === 3 ? 'grid-cols-3' : cols === 1 ? 'grid-cols-1' : 'grid-cols-2'
  return <div className={`grid ${c} gap-4 ${className}`}>{children}</div>
}

/** `className` arrives from FormField (it adds the red border on an error), so the select box carries it. */
export const SelectInput = React.forwardRef(function SelectInput({ className = 'input-base', children, ...rest }, ref) {
  return (
    <div className="relative w-full">
      <select ref={ref} {...rest} className={`${className} appearance-none pr-9`}>{children}</select>
      <span aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] text-gray-500">&#9662;</span>
    </div>
  )
})

export function PillRadio({ options, value, onChange, label, clearable = false }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2.5">
      {options.map(([v, l]) => {
        const on = value === v
        return (
          <button key={v} type="button" role="radio" aria-checked={on}
                  onClick={() => onChange(clearable && on ? '' : v)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 border rounded-xl text-ds-13.5
                    focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500
                    ${on ? 'border-teal-600 bg-teal-50 font-semibold text-teal-800' : 'border-gray-300 bg-white font-medium text-gray-700'}`}>
            <span aria-hidden="true" className={`w-4 h-4 rounded-full border-2 box-border ${on ? 'border-teal-600' : 'border-faint bg-white'}`}
                  style={on ? { background: 'radial-gradient(#0E7C6B 45%, #fff 50%)' } : undefined} />
            {l}
          </button>
        )
      })}
    </div>
  )
}

export function ModulePills({ options, selected, onToggle, id }) {
  return (
    <div id={id} className="flex flex-wrap gap-2">
      {options.map((m) => {
        const on = selected.includes(m.name)
        return (
          <button key={m.name} type="button" aria-pressed={on} onClick={() => onToggle(m.name)}
                  className={`px-3.5 py-2 rounded-full border text-ds-13.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500
                    ${on ? 'bg-teal-50 text-teal-800 font-semibold border-teal-600' : 'bg-white text-gray-700 font-medium border-gray-300'}`}>
            {m.name}{m.archived ? ' (archived)' : ''}
          </button>
        )
      })}
    </div>
  )
}

export function TextAction({ onClick, children, disabled }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
            className="text-[13px] font-semibold text-teal-700 underline hover:text-teal-800 disabled:opacity-40 self-start">
      {children}
    </button>
  )
}

/** Compact number format for the totals: 200,000 (no decimals when whole), 94,500.50 otherwise. */
export const fmtMoney = (n) => (Number.isFinite(Number(n))
  ? Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) : '—')
