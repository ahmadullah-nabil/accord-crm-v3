// ─── Segmented ────────────────────────────────────────────────────────────────
//
// step044. Graduated out of LeadsToolbar, exactly as step041's note said it
// would: "It graduates when Opportunities needs the same Kanban toggle — one
// more caller is the point at which a shared component stops being a guess."
//
// Opportunities needs both of its callers — All/Mine and Kanban/Table — so this
// is that point. Markup is UNCHANGED from step041.
//
// WHAT THIS IS FOR
// ────────────────
// A small pill group of mutually exclusive choices that change WHICH ROWS or
// WHAT FRAME you are looking at. It belongs in ViewHeader's `leading` slot, on
// the left beside the count, because that is where the header already states
// what you are looking at. It is not an `action`: an action does something to
// the data, and these only change how you view it.
//
// Not a general tab bar. Three or four items is the practical ceiling before
// the group stops reading as a toggle and should become a filter select.

import React from 'react'

export function Segmented({ children }) {
  return (
    <div className="inline-flex items-center rounded-xl border border-gray-300 bg-white overflow-hidden">
      {children}
    </div>
  )
}

export function SegButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-1 px-3.5 py-2.5 text-[13px] font-semibold
        transition-colors duration-120
        ${active
          ? 'bg-teal-50 text-teal-800'
          : 'bg-white text-gray-700 hover:bg-gray-50'
        }`}
    >
      {children}
    </button>
  )
}


// ─── SegmentedField (step091, B4) ─────────────────────────────────────────────
// A form-sized choice (Yes / No, Per employee / Fixed). Same look as the toolbar
// segmented control — gray track, the selected option is a raised white chip with
// bold text — but full width, a radio group for keyboards and screen readers
// (Left / Right / Up / Down move AND select; Tab enters once), and a visible focus
// ring. `clearable`: clicking the selected option again calls onChange('').
export function SegmentedField({ options, value, onChange, label, clearable = false }) {
  const refs = React.useRef([])
  const idx = options.findIndex(([v]) => v === value)
  const select = (i) => {
    const n = options.length
    const k = ((i % n) + n) % n
    onChange(options[k][0])
    refs.current[k]?.focus()
  }
  const onKeyDown = (e, i) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); select(i + 1) }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); select(i - 1) }
  }
  return (
    <div role="radiogroup" aria-label={label} className="flex w-full items-center gap-0.5 bg-gray-100 rounded-lg p-0.5">
      {options.map(([v, l], i) => {
        const on = value === v
        return (
          <button key={v} type="button" role="radio" aria-checked={on}
                  ref={(el) => { refs.current[i] = el }}
                  tabIndex={on || (idx === -1 && i === 0) ? 0 : -1}
                  onClick={() => onChange(clearable && on ? '' : v)}
                  onKeyDown={(e) => onKeyDown(e, i)}
                  className={`flex-1 min-h-8 px-2 rounded-md text-xs font-medium transition-colors duration-120
                    focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500
                    ${on ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
            {l}
          </button>
        )
      })}
    </div>
  )
}

export default Segmented
