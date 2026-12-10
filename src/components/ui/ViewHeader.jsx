// ─── ViewHeader ───────────────────────────────────────────────────────────────
// step115: the list-page header from design-reference (title row, optional status
// tabs, then search and filters). Same props as before plus `subtitle` and `tabs`;
// every list that already used it picks the new look up without a change.
import React from 'react'
import { X } from 'lucide-react'
import { Select } from './Select.jsx'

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
              className="px-1.5 min-h-11 text-[13.5px] font-semibold text-teal-600 hover:text-teal-800 transition-colors duration-120">
              Clear filters
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// select-menus.html filter chip: 44px, the label in a lighter weight then the choice, a small ▾; teal when a choice is in force.
// `set` lights it teal. The chip is as wide as its text. In the open list the first row keeps its long name ("All managers");
// the chip itself says "All".
export function SelectBox({ label, value, onChange, set = false, children }) {
  return (
    <div className="flex-none max-w-full">
      <Select
        value={value}
        onChange={onChange}
        aria-label={label}
        chipLabel={label}
        chipValue={(sel) => (sel?.value === 'All' ? 'All' : sel?.label)}
        triggerClassName={`inline-flex items-center gap-2 h-11 px-3.5 rounded-lg border text-[13.5px] font-semibold outline-none cursor-pointer
          transition-colors duration-120
          ${set
            ? 'bg-[#E3F3F0] border-teal-600 text-[#0B6556]'
            : 'bg-white border-gray-300 text-[#16202A]'}`}
      >
        {children}
      </Select>
    </div>
  )
}

function FilterSelect({ label, wide = false, width, allLabel, value, onChange, options }) {
  return (
    <SelectBox label={label} value={value} onChange={(e) => onChange(e.target.value)} set={value !== 'All'}>
      <option value="All">{allLabel ?? label}</option>
      {options.map((o) => {
        const v = typeof o === 'object' ? o.value : o
        return <option key={v} value={v}>{typeof o === 'object' ? o.label : o}</option>
      })}
    </SelectBox>
  )
}

export default ViewHeader
