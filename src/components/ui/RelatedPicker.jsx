// step115b Batch 4: "Related to / Search a lead, client or prospect" (task-form and meeting-form designs).
// Read-only search through the existing global-search hook (same RLS as the Navbar search). Choosing a result sets
// relatedType / relatedId / relatedLabel exactly as the old type + id + label fields did.
import React, { useEffect, useRef, useState } from 'react'
import { useGlobalSearch } from '../../hooks/useGlobalSearch.js'
import { PICKABLE, NO_RELATED, relatedFromResult, relatedText } from '../../lib/relatedPick.js'

export function RelatedPicker({ value, onChange, className = 'input-base' }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const wrap = useRef(null)
  const { groups, isSearching, isTooShort } = useGlobalSearch(q)
  const text = relatedText(value)
  const has = Boolean(text)

  useEffect(() => {
    if (!open) return undefined
    const down = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', down)
    return () => document.removeEventListener('mousedown', down)
  }, [open])

  const pick = (next) => { onChange(next); setOpen(false); setQ('') }
  // step117b: an offboarded client is not offered for a new meeting or task (existing records keep their link).
  const shown = groups.filter((g) => PICKABLE[g.type])
    .map((g) => (g.type === 'client' ? { ...g, items: g.items.filter((it) => !it.offboarded) } : g))
    .filter((g) => g.items.length > 0)

  return (
    <div className="relative" ref={wrap}>
      <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}
              className={`${className} flex items-center justify-between text-left cursor-pointer ${has ? 'text-gray-900' : 'text-gray-500'}`}>
        <span className="truncate">{has ? text : 'Search a lead, client or prospect'}</span>
        <span aria-hidden="true" className="text-[11px] text-gray-500 ml-2">{'▾'}</span>
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-card-lg p-2 flex flex-col gap-1">
          <input autoFocus className="input-base" placeholder="Type a name" value={q} onChange={(e) => setQ(e.target.value)}
                 onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } if (e.key === 'Enter') e.preventDefault() }} />
          <div role="listbox" className="max-h-56 overflow-auto">
            {has && (
              <button type="button" className="w-full text-left px-3 py-2 rounded-lg text-ds-13.5 text-gray-700 hover:bg-gray-50"
                      onClick={() => pick(NO_RELATED)}>No related record</button>
            )}
            {isTooShort && <div className="px-3 py-2 text-ds-13 text-gray-500">Type at least 2 letters.</div>}
            {!isTooShort && isSearching && shown.length === 0 && <div className="px-3 py-2 text-ds-13 text-gray-500">Searching…</div>}
            {!isTooShort && !isSearching && shown.length === 0 && <div className="px-3 py-2 text-ds-13 text-gray-500">Nothing found.</div>}
            {shown.map((g) => (
              <div key={g.type}>
                <div className="px-3 pt-2 pb-1 text-ds-12 text-gray-500">{g.label}</div>
                {g.items.map((it) => (
                  <button key={it.id} type="button" role="option" aria-selected="false"
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-gray-50"
                          onClick={() => pick(relatedFromResult(it))}>
                    <span className="block text-ds-13.5 font-semibold text-gray-900 truncate">{it.title}</span>
                    {it.subtitle && <span className="block text-ds-12 text-gray-500 truncate">{it.subtitle}</span>}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default RelatedPicker
