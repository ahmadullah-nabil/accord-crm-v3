// ─── ProspectRecordPage ───────────────────────────────────────────────────────
//
// step089. /prospects/:id — the Lead / Client master-detail pattern:
//
//   ┌ rail (280px, collapsible) ┬ header (fixed): ← back · company · chips · actions ┐
//   │ the list's current page   │ one scroll area:                                    │
//   │ prev / next               │   Details card (left)   |   Comments (right)        │
//   └───────────────────────────┴─────────────────────────────────────────────────────┘
//
// Shared with the lead / client pages: RecordRail (via ProspectRail), DetailsCard +
// Pair, Avatar, AddActivityDialog, useLeadPageKeys. The rail is the Prospects
// list's own page (same store filters, same cache) so stepping with j / k walks
// the rows you were looking at. The back arrow is a plain link to /prospects, where
// the filters, search, sort, page and scroll position are all still in place.
//
// Hook order: every hook is above the early returns.
import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Building2, ArrowLeft, Pencil, Trash2, UserPlus, CalendarPlus, RefreshCw, SkipForward } from 'lucide-react'

import { useProspectById, useProspectsList, useDeleteProspect, useProspectFilters } from '../hooks/useProspects.js'
import { useProspectsStore } from '../stores/prospectsStore.js'
import { useProspectFollowUp } from '../hooks/useProspects.js'
import { useAuthStore } from '../stores/authStore.js'
import { useLeadPageKeys } from '../hooks/useLeadPageKeys.js'
import { isAdmin } from '../lib/permissions.js'
import { convertBlockReason, nextUntouched } from '../lib/prospectsData.js'
import { fetchAllProspects } from '../services/prospectsService.js'
import { ProspectRail }     from '../components/prospects/ProspectRail.jsx'
import { ProspectDetails }  from '../components/prospects/ProspectDetails.jsx'
import { ProspectComments } from '../components/prospects/ProspectComments.jsx'
import { StatusChip }       from '../components/prospects/StatusChip.jsx'
import { ProspectFormModal } from '../components/prospects/ProspectFormModal.jsx'
import { ConvertDialog }    from '../components/prospects/ConvertDialog.jsx'
import { AddActivityDialog } from '../components/leads/AddActivityDialog.jsx'

function IconBtn({ onClick, label, danger, children }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className={`p-2 rounded-md text-gray-500 transition-colors duration-120
        ${danger ? 'hover:text-red-500 hover:bg-red-50' : 'hover:text-teal-600 hover:bg-teal-50'}`}>
      {children}
    </button>
  )
}

export function ProspectRecordPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)

  // isPending (not isLoading): a query that has not started yet (company still resolving) is pending, not "not found"
  const { data: prospect, isPending, isError, error, refetch } = useProspectById(id)
  const { data: list } = useProspectsList()          // the rail: the list's current page
  const openAddModal  = useProspectsStore((s) => s.openAddModal)
  const openEditModal = useProspectsStore((s) => s.openEditModal)
  const del = useDeleteProspect()
  const followUp = useProspectFollowUp(prospect ?? { id: '', company: '' })

  const [convertRows, setConvertRows] = useState(null)
  const [followOpen, setFollowOpen] = useState(false)
  const [actionError, setActionError] = useState('')
  const [nextBusy, setNextBusy] = useState(false)
  const [nextMsg, setNextMsg] = useState('')
  const filters = useProspectFilters()
  useEffect(() => { setNextMsg('') }, [id])

  const rows = useMemo(() => list?.rows ?? [], [list])
  const index = rows.findIndex((r) => r.id === id)
  const goto = (to) => navigate(`/prospects/${to}`)
  const onPrev = index > 0 ? () => goto(rows[index - 1].id) : undefined
  const onNext = index >= 0 && index < rows.length - 1 ? () => goto(rows[index + 1].id) : undefined

  useLeadPageKeys({ active: Boolean(prospect), onBack: () => navigate('/prospects'), onPrev, onNext })

  // step092 (C4): the next UNTOUCHED prospect in the current list order (same category,
  // status, search and sort as the list). Looks past the loaded page (up to 2,000 rows).
  const goNextUntouched = async () => {
    setNextBusy(true); setNextMsg('')
    try {
      const all = await fetchAllProspects({
        search: filters.search, categoryIds: filters.categoryIds, status: filters.status,
        sort: filters.sort, dir: filters.dir,
      }, { max: 2000 })
      const n = nextUntouched(all, id)
      if (n) goto(n.id)
      else setNextMsg('No other untouched prospects in this list.')
    } catch (e) {
      setNextMsg(e.message || 'Could not look for the next one.')
    } finally { setNextBusy(false) }
  }

  const handleDelete = () => {
    if (!prospect) return
    if (!window.confirm(`Delete prospect "${prospect.company}"? Its comments are deleted too.`)) return
    setActionError('')
    const after = onNext ? rows[index + 1].id : onPrev ? rows[index - 1].id : null
    del.mutate(prospect.id, {
      onSuccess: () => navigate(after ? `/prospects/${after}` : '/prospects'),
      onError: (e) => setActionError(e.message),
    })
  }

  if (isError) {
    return <CentredState title="Failed to load prospect" detail={error?.message} actionLabel="Retry" onAction={() => refetch()} />
  }
  if (!prospect && !isPending) {
    return (
      <CentredState title="Prospect not found" detail="It may have been deleted, or you may not have access to it."
        actionLabel="Back to prospects" onAction={() => navigate('/prospects')} />
    )
  }

  const blocked = prospect ? convertBlockReason(prospect) : null

  return (
    <>
      <div className="flex h-full min-h-[28rem] bg-white border border-gray-200 rounded-xl overflow-hidden">
        <ProspectRail
          prospects={rows} selectedId={id} onSelect={goto}
          onNew={() => { openAddModal(); navigate('/prospects') }}
          onPrev={onPrev} onNext={onNext} canPrev={Boolean(onPrev)} canNext={Boolean(onNext)}
        />

        <section className="flex-1 min-w-0 flex flex-col min-h-0">
          {prospect ? (
            <>
              <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3 border-b border-gray-100 flex-shrink-0">
                <div className="flex items-start gap-2 min-w-0">
                  <Link to="/prospects" aria-label="Back to prospects" title="Back to prospects"
                        className="p-2 rounded-md text-gray-500 hover:text-teal-600 hover:bg-teal-50 transition-colors duration-120">
                    <ArrowLeft size={16} />
                  </Link>
                  <div className="min-w-0">
                    <h1 className="font-display font-semibold text-gray-900 text-h2 truncate max-w-full">{prospect.company}</h1>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className="badge bg-gray-100 text-gray-600" title={prospect.categoryStatus === 'archived' ? 'Archived category' : undefined}>
                        {prospect.categoryName}
                      </span>
                      <StatusChip p={prospect} />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1 justify-end">
                  <IconBtn onClick={() => openEditModal(prospect)} label="Edit prospect"><Pencil size={16} /></IconBtn>
                  {isAdmin(user) && <IconBtn onClick={handleDelete} label="Delete prospect" danger><Trash2 size={16} /></IconBtn>}
                  <button type="button" onClick={goNextUntouched} disabled={nextBusy}
                    title="Open the next prospect with no comments or follow-ups, in the current list order"
                    className="flex items-center gap-1 px-2.5 min-h-9 rounded-md text-sm font-medium text-gray-600 hover:text-teal-700 hover:bg-teal-50 disabled:opacity-60 transition-colors duration-120">
                    <SkipForward size={14} /> {nextBusy ? 'Looking…' : 'Next untouched'}
                  </button>
                  <button type="button" onClick={() => setFollowOpen(true)}
                    className="flex items-center gap-1 px-2.5 min-h-9 rounded-md text-sm font-medium text-gray-600 hover:text-teal-700 hover:bg-teal-50 transition-colors duration-120">
                    <CalendarPlus size={14} /> Set follow-up
                  </button>
                  <button type="button" onClick={() => setConvertRows([prospect])} disabled={Boolean(blocked)}
                    title={blocked ?? 'Create a lead from this prospect'} className="btn-primary min-h-10 ml-1">
                    <UserPlus size={15} /> Convert to lead
                  </button>
                </div>
              </header>
              {(blocked || actionError || nextMsg) && (
                <p className="px-4 pt-2 text-sm text-gray-500 flex-shrink-0" role={actionError ? 'alert' : 'status'}>
                  {actionError || nextMsg || `${blocked}.`}
                </p>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto">
                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] gap-x-2">
                  <div><ProspectDetails prospect={prospect} /></div>
                  <ProspectComments prospectId={prospect.id} />
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 p-4 space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-4 bg-gray-100 rounded animate-pulse" style={{ width: `${60 + (i % 3) * 12}%` }} />
              ))}
            </div>
          )}
        </section>
      </div>

      {followOpen && prospect && (
        <AddActivityDialog initialKind="Call" canFollowUp onSave={followUp.saveActivity} onClose={() => setFollowOpen(false)} />
      )}
      <ProspectFormModal />
      <ConvertDialog rows={convertRows} onClose={() => setConvertRows(null)} />
    </>
  )
}

function CentredState({ title, detail, actionLabel, onAction }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-3">
      <div className="w-10 h-10 bg-red-500/10 rounded-lg flex items-center justify-center">
        <Building2 size={18} className="text-red-500" />
      </div>
      <div>
        <p className="text-sm font-medium text-gray-900 mb-0.5">{title}</p>
        {detail && <p className="text-xs text-gray-500 max-w-xs">{detail}</p>}
      </div>
      <button onClick={onAction} className="btn-secondary"><RefreshCw size={13} /> {actionLabel}</button>
    </div>
  )
}

export default ProspectRecordPage
