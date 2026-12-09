// ─── ViewHeader ───────────────────────────────────────────────────────────────
// step115: the list-page header from design-reference (title row, optional status
// tabs, then search and filters). Same props as before plus `subtitle` and `tabs`;
// every list that already used it picks the new look up without a change.
import React from 'react'
import { X } from 'lucide-react'

export function ViewHeader({
  title,                 // 'Leads'
  subtitle,              // overrides the "N of M" text, e.g. "28 active of 57"
  count,                 // rows after filtering
  total,                 // rows before filtering — shown only when they differ
  leading,               // ReactNode — segmented controls, sits with the actions on the right
  tabs,                  // ReactNode — the pill tab row (status tabs)
  search,                // { value, onChange, placeholder }
  filters = [],          // [{ label, allLabel, value, onChange, options, wide }]
  onClearFilters,
  hasFilters = false,
  actions,               // ReactNode — Import / Export / primary button
  optionsSlot,           // ReactNode — e.g. the Columns menu
}) {
  const sub = subtitle ?? (count === undefined ? null
    : `${count}${total !== undefined && total !== count ? ` of ${total}` : ''}`)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="text-[22px] font-bold text-gray-900 truncate m-0">{title}</h2>
          {sub !== null && <span className="text-ds-13.5 text-gray-500 tnum">{sub}</span>}
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {leading}
          {actions}
        </div>
      </div>

      {tabs}

      {(search || filters.length > 0 || optionsSlot) && (
        <div className="flex items-center gap-2.5 flex-wrap">
          {search && (
            <div className="relative flex-none" style={{ width: search.width ?? 300 }}>
              <input
                type="search"
                value={search.value}
                onChange={(e) => search.onChange(e.target.value)}
                placeholder={search.placeholder || 'Search'}
                aria-label={search.placeholder || 'Search'}
                className="w-full pl-3.5 pr-8 min-h-11 bg-white border border-gray-300 rounded-xl text-sm
                           text-gray-900 placeholder-gray-500 outline-none
                           transition-colors duration-120 focus:border-teal-500 [&::-webkit-search-cancel-button]:hidden"
              />
              {search.value && (
                <button type="button" onClick={() => search.onChange('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-gray-500 hover:text-gray-900"
                  aria-label="Clear search">
                  <X size={14} />
                </button>
              )}
            </div>
          )}
          {filters.map((f) => <FilterSelect key={f.label} {...f} />)}
          {optionsSlot}
          {hasFilters && onClearFilters && (
            <button type="button" onClick={onClearFilters}
              className="flex items-center gap-1 px-3 min-h-11 text-sm font-medium text-gray-600
                         hover:text-gray-900 rounded-xl hover:bg-gray-100 transition-colors duration-120">
              <X size={13} aria-hidden="true" /> Clear filters
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// The design's drop-down: a 44px box with the label on the left and a small ▾ on the right.
// `set` lights it teal when a choice is in force.
export function SelectBox({ label, value, onChange, width = 150, set = false, children }) {
  return (
    <div className="relative flex-none" style={{ width }}>
      <select
        value={value}
        onChange={onChange}
        aria-label={label}
        className={`appearance-none w-full text-sm rounded-xl pl-3.5 pr-8 min-h-11 border outline-none cursor-pointer
          transition-colors duration-120
          ${set
            ? 'bg-teal-50 border-teal-500 text-teal-800 font-medium'
            : 'bg-white border-gray-300 text-gray-700'}`}
      >
        {children}
      </select>
      <span aria-hidden="true" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] text-gray-700 pointer-events-none">{'▾'}</span>
    </div>
  )
}

function FilterSelect({ label, wide = false, width, allLabel, value, onChange, options }) {
  return (
    <SelectBox label={label} value={value} onChange={(e) => onChange(e.target.value)} width={width ?? (wide ? 190 : 150)} set={value !== 'All'}>
      <option value="All">{allLabel ?? label}</option>
      {options.map((o) => {
        const v = typeof o === 'object' ? o.value : o
        return <option key={v} value={v}>{typeof o === 'object' ? o.label : o}</option>
      })}
    </SelectBox>
  )
}

export default ViewHeader
