// ─── CategoryTabs ─────────────────────────────────────────────────────────────
// step089. A compact strip of category chips with counts above the list: "All"
// plus each active category. One category at a time (or All). Counts are the
// company's totals per category (prospect_category_usage), so they do not jump
// as you type in the search box. Scrolls sideways when there are many.
import React from 'react'

export function CategoryTabs({ categories, usage, value, onChange }) {
  // usage: Map(categoryId → count) from useCategoryUsage(), undefined while loading.
  const counts = usage instanceof Map ? usage : new Map()
  const all = [...counts.values()].reduce((n, c) => n + c, 0)
  const active = value[0] ?? null

  const Chip = ({ id, label, n }) => {
    const on = id === active
    return (
      <button type="button" role="tab" aria-selected={on} onClick={() => onChange(id ? [id] : [])}
              className={`flex items-center gap-1.5 px-2.5 min-h-8 rounded-full text-sm whitespace-nowrap border
                transition-colors duration-120
                ${on ? 'bg-teal-500/10 border-teal-500/40 text-teal-700 font-medium'
                     : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300 hover:text-gray-900'}`}>
        {label}
        {n !== undefined && <span className={`tnum text-xs ${on ? 'text-teal-700' : 'text-gray-400'}`}>{n.toLocaleString('en-US')}</span>}
      </button>
    )
  }

  return (
    <div role="tablist" aria-label="Prospect categories" className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
      <Chip id={null} label="All" n={usage ? all : undefined} />
      {categories.map((c) => <Chip key={c.id} id={c.id} label={c.name} n={usage ? (counts.get(c.id) ?? 0) : undefined} />)}
    </div>
  )
}

export default CategoryTabs
