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
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-ds-13.5 whitespace-nowrap border
                transition-colors duration-120
                ${on ? 'bg-teal-50 border-teal-50 text-teal-800 font-semibold'
                     : 'bg-white border-gray-200 text-gray-700 font-medium hover:border-gray-300'}`}>
        {label}
        {n !== undefined && <span className="tnum">{n.toLocaleString('en-US')}</span>}
      </button>
    )
  }

  return (
    <div role="tablist" aria-label="Prospect categories" className="flex items-center gap-2 overflow-x-auto pb-0.5">
      <Chip id={null} label="All" n={usage ? all : undefined} />
      {categories.map((c) => <Chip key={c.id} id={c.id} label={c.name} n={usage ? (counts.get(c.id) ?? 0) : undefined} />)}
    </div>
  )
}

export default CategoryTabs
