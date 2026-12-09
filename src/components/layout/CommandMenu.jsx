// ─── Command Menu ─────────────────────────────────────────────────────────────
//
// step034. Ctrl/Cmd+K, or `/` from anywhere that is not a text field.
//
// WHAT IT RUNS ON
// ───────────────
// Nothing new. Records come from useGlobalSearch → searchService, which queries
// the five entities in parallel on the ordinary authenticated client, so RLS
// still does the filtering in Postgres exactly as it did in the navbar
// dropdown. No RPC, no service role, no schema change, no new route.
//
// WHAT IT DOES NOT DO YET
// ───────────────────────
// No "Create lead" / "Create contact" commands. Every create modal in this app
// is local component state inside its page — there is no store action a command
// could call, and inventing one here would mean editing six pages inside a
// layout batch. Create commands land with the module batches, when each page's
// modal is lifted into its store.
//
// DEEP LINKING
// ────────────
// Same mechanism GlobalSearch used, and for the same reason: this CRM has no
// /leads/:id routes. Opening a result sets the owning store's selected id and
// then navigates, so the destination page mounts with its detail panel already
// open.

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useUiStore }       from '../../stores/uiStore.js'
import { useGlobalSearch }  from '../../hooks/useGlobalSearch.js'
import { MIN_QUERY_LENGTH } from '../../services/searchService.js'
import { useLeadsStore }         from '../../stores/leadsStore.js'
import { useProspectsStore }     from '../../stores/prospectsStore.js'
import { useMeetingsStore }      from '../../stores/meetingsStore.js'
import { useTasksStore }         from '../../stores/tasksStore.js'
import { useClientsStore }       from '../../stores/clientsStore.js'

// type → existing route, and the store that owns its detail panel.
const ENTITY_UI = {
  lead:        { route: '/leads',         store: useLeadsStore },
  client:      { route: '/clients',       store: useClientsStore, detailRoute: (id) => `/clients/${id}` },
  prospect:    { route: '/prospects',     store: useProspectsStore, detailRoute: (id) => `/prospects/${id}` },
  meeting:     { route: '/meetings',      store: useMeetingsStore },
  task:        { route: '/tasks',         store: useTasksStore },
}

const NAV_COMMANDS = [
  { label: 'Dashboard',     to: '/dashboard'  },
  { label: 'Leads',         to: '/leads'  },
  { label: 'Prospects',     to: '/prospects'  },
  { label: 'Clients',       to: '/clients'  },
  { label: 'Tasks',         to: '/tasks'  },
  { label: 'Meetings',      to: '/meetings'  },
  { label: 'Notifications', to: '/notifications' },
  { label: 'Analytics',     to: '/analytics' },
  { label: 'Members',       to: '/users'  },
  { label: 'Settings',      to: '/settings'  },
]

// step035. Create commands.
//
// A correction to what step034's comment claimed: these ARE wireable. Every
// entity store already exposes openAddModal(), and each page mounts its own
// form modal — ContactsPage mounts <ContactFormModal /> exactly that way.
//
// ORDER MATTERS. The modal component only exists once its page has mounted, so
// the store flag is set FIRST and the navigation follows, which is the same
// set-then-navigate sequence the record results use. Navigating first would
// set the flag against a page that is still unmounting.
const CREATE_COMMANDS = [
  { label: 'New prospect',    route: '/prospects',     store: useProspectsStore  },
  { label: 'New lead',        route: '/leads/new' },   // Batch 4: a full page, no modal
  { label: 'New client',      route: '/clients/new' }, // Batch 4: a full page, no modal
  { label: 'New task',        route: '/tasks',         store: useTasksStore  },
  { label: 'New meeting',     route: '/meetings',      store: useMeetingsStore  },
]

export function CommandMenu() {
  const { commandMenuOpen, closeCommandMenu } = useUiStore()
  const navigate = useNavigate()

  const [term, setTerm]     = useState('')
  const [cursor, setCursor] = useState(0)
  const inputRef = useRef(null)
  const listRef  = useRef(null)

  const { isTooShort, isSearching, groups, total, errors } = useGlobalSearch(term)

  // Navigation commands filter on the raw term, locally. They are ten strings —
  // routing them through the debounce that exists to protect Postgres would
  // make the app's own menu feel slower than its search.
  const navMatches = useMemo(() => {
    const q = term.trim().toLowerCase()
    if (!q) return NAV_COMMANDS
    return NAV_COMMANDS.filter((c) => c.label.toLowerCase().includes(q))
  }, [term])

  const createMatches = useMemo(() => {
    const q = term.trim().toLowerCase()
    if (!q) return CREATE_COMMANDS
    return CREATE_COMMANDS.filter((c) => c.label.toLowerCase().includes(q))
  }, [term])

  // One flat list is what ↑/↓ actually walks, in render order.
  const flat = useMemo(() => {
    const nav = navMatches.map((c) => ({ kind: 'nav', ...c }))
    const create = createMatches.map((c) => ({ kind: 'create', ...c }))
    const rec = groups.flatMap((g) =>
      g.items.map((item) => ({ kind: 'record', groupLabel: g.label, ...item })),
    )
    return [...nav, ...create, ...rec]
  }, [navMatches, createMatches, groups])

  // Reset when the menu opens, not when it closes: clearing on close would
  // wipe the term while the exit is still painting.
  useEffect(() => {
    if (commandMenuOpen) {
      setTerm('')
      setCursor(0)
      // Focus after paint, or the input is not in the document yet.
      const id = requestAnimationFrame(() => inputRef.current?.focus())
      return () => cancelAnimationFrame(id)
    }
    return undefined
  }, [commandMenuOpen])

  useEffect(() => { setCursor(0) }, [total, term])

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${cursor}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [cursor])

  if (!commandMenuOpen) return null

  const run = (entry) => {
    if (!entry) return
    if (entry.kind === 'nav') {
      navigate(entry.to)
      closeCommandMenu()
      return
    }
    if (entry.kind === 'create') {
      entry.store?.getState().openAddModal()
      navigate(entry.route)
      closeCommandMenu()
      return
    }
    const ui = ENTITY_UI[entry.type]
    if (!ui) return
    // step089: a prospect has its own page; the others open a panel on their list.
    if (ui.detailRoute) navigate(ui.detailRoute(entry.id))
    else { ui.store.getState().openDetail(entry.id); navigate(ui.route) }
    closeCommandMenu()
  }

  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeCommandMenu(); return }
    if (flat.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setCursor((c) => (c + 1) % flat.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setCursor((c) => (c - 1 + flat.length) % flat.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      run(flat[cursor])
    }
  }

  // Index into `flat` as the list renders, so the highlight and the keyboard
  // walk cannot disagree.
  let index = -1
  const hasTerm = term.trim().length > 0

  // step115b: ported from design-reference/menus-search-bell-company.html ('Search, Ctrl+K'): 560px, radius 14,
  // overlay shadow, search row + Esc badge, group labels (12px, 700, muted), text rows (label 600, detail 13px muted).
  // No icons and no footer. Groups: the record groups, then 'Go to' (pages). 'Create' commands only appear when typed.
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-[#D9DEE3]/70"
      onMouseDown={closeCommandMenu}
      role="presentation"
    >
      <div
        className="w-full max-w-[560px] bg-white rounded-[14px] shadow-overlay overflow-hidden animate-fade-in"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Search"
      >
        <div className="flex items-center gap-3 px-[18px] py-4 border-b border-gray-200">
          <input
            ref={inputRef}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search leads, clients, tasks, meetings..."
            aria-label="Search leads, clients, tasks, meetings"
            className="flex-1 min-w-0 bg-transparent outline-none text-ds-15 text-gray-900 placeholder-gray-500"
          />
          {isSearching && <Loader2 size={15} className="text-gray-500 animate-spin flex-shrink-0" aria-label="Searching" />}
          <kbd className="text-xs border border-gray-300 rounded-md px-2 py-0.5 text-gray-900 font-sans">Esc</kbd>
        </div>

        <div ref={listRef} className="max-h-[60vh] overflow-y-auto pb-1">
          {groups.map((g) => (
            <React.Fragment key={g.type}>
              <GroupLabel>{g.label}</GroupLabel>
              {g.items.map((item) => {
                index += 1
                return (
                  <Row
                    key={`${item.type}-${item.id}`}
                    index={index}
                    active={index === cursor}
                    title={item.title}
                    detail={item.detail ?? (item.meta || item.subtitle)}
                    onSelect={() => run({ kind: 'record', ...item })}
                    onHover={setCursor}
                  />
                )
              })}
            </React.Fragment>
          ))}

          {hasTerm && createMatches.length > 0 && (
            <>
              <GroupLabel>Create</GroupLabel>
              {createMatches.map((c) => {
                index += 1
                return <Row key={`create-${c.route}`} index={index} active={index === cursor} title={c.label}
                            onSelect={() => run({ kind: 'create', ...c })} onHover={setCursor} />
              })}
            </>
          )}

          {navMatches.length > 0 && (
            <>
              <GroupLabel>Go to</GroupLabel>
              {navMatches.map((c) => {
                index += 1
                return <Row key={`nav-${c.to}`} index={index} active={index === cursor} title={c.label}
                            onSelect={() => run({ kind: 'nav', ...c })} onHover={setCursor} />
              })}
            </>
          )}

          {!isSearching && hasTerm && isTooShort && (
            <p className="px-[18px] py-3 text-ds-13 text-gray-500">Type at least {MIN_QUERY_LENGTH} characters to search records.</p>
          )}
          {!isSearching && !isTooShort && total === 0 && (
            <p className="px-[18px] py-3 text-ds-13 text-gray-500">Nothing matches that.</p>
          )}
          {errors.length > 0 && (
            <p className="px-[18px] py-2 text-xs text-gray-500 border-t border-gray-200">
              Some results could not be loaded: {errors.map((e) => e.entity || 'unknown').join(', ')}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

function GroupLabel({ children }) {
  return <p className="px-[18px] pt-2.5 pb-1 text-xs font-bold text-gray-500 select-none">{children}</p>
}

function Row({ index, active, title, detail, onSelect, onHover }) {
  return (
    <button
      type="button"
      data-index={index}
      onClick={onSelect}
      onMouseMove={() => onHover(index)}
      className={`w-full flex items-center justify-between gap-3 px-[18px] py-2.5 text-left text-sm focus:outline-none focus-visible:bg-gray-50 ${active ? 'bg-[#F2FAF8]' : ''}`}
    >
      <span className="font-semibold text-gray-900 truncate">{title}</span>
      {detail && <span className="text-ds-13 text-gray-500 truncate flex-shrink-0 max-w-[45%]">{detail}</span>}
    </button>
  )
}

export default CommandMenu
