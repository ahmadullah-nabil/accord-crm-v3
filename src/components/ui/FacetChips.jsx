// step115: pill tabs with counts (design-reference list pages). Same props as before.
import React from 'react'

/**
 * @param {Array<{key: string, label: string, count?: number, dotClass?: string}>} items
 * @param {string}   value     currently selected key
 * @param {Function} onChange  (key) => void — receives 'All' when a chip is toggled off
 * @param {boolean}  [exclusive] true = tabs: clicking the active one keeps it selected
 */
export function FacetChips({ items, value, onChange, exclusive = false, label = 'Filter' }) {
  return (
    <div className="flex items-center gap-2 flex-wrap" role="group" aria-label={label}>
      {items.map((item) => {
        const active = value === item.key
        return (
          <button
            key={item.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(!exclusive && active && item.key !== 'All' ? 'All' : item.key)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-ds-13.5 whitespace-nowrap transition-colors duration-120
              ${item.tone === 'danger'
                ? 'bg-chip-red-bg border-chip-red-bg text-chip-red font-semibold'
                : active
                ? 'bg-teal-50 border-teal-50 text-teal-800 font-semibold'
                : 'bg-white border-gray-200 text-gray-700 font-medium hover:border-gray-300'}`}
          >
            {item.label}
            {item.count !== undefined && <span className="tnum">{item.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

export default FacetChips
