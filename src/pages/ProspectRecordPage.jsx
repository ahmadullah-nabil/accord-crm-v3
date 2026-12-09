// ─── ProspectRecordPage ───────────────────────────────────────────────────────
//
// step089, rebuilt in step115b (Batch 3) from design-reference/prospect-detail.html. /prospects/:id is a full page:
//
//   Prospects / <company>
//   ┌ header card: avatar · company · chips (category, status, N comments) · Next untouched · Set follow-up · Convert to lead ┐
//   ┌ About (1fr) ───────────┐ ┌ Comments (1.6fr) ────────────────────────────────┐
//   └ footnote
//
// The page sits inside the app shell (sidebar + top bar come from AppLayout). The record is fetched by id, so a
// pasted link / refresh works. The breadcrumb is a plain link to /prospects, where the saved category tab, filters,
// search, sort and page are still in place (they live in the prospects store). The old rail (the list's current
// page, with previous / next) is not drawn, so it is gone; Esc still goes back.
//
// Kept although not drawn: Delete (Admin only, as before; in the About card, with the confirm dialog from states.html),
// the "cannot convert" reason line, and action errors.
//
// Hook order: every hook is above the early returns.
import React, { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { useProspectById, useDeleteProspect, useProspectFilters, useProspectFollowUp } from '../hooks/useProspects.js'
import { useProspectsStore } from '../stores/prospectsStore.js'
import { useAuthStore } from '../stores/authStore.js'
import { useLeadPageKeys } from '../hooks/useLeadPageKeys.js'
import { isAdmin } from '../lib/permissions.js'
import { convertBlockReason, nextUntouched } from '../lib/prospectsData.js'
import { avatarTone } from '../lib/avatarTone.js'
import { initials } from '../lib/initials.js'
import { fetchAllProspects } from '../services/prospectsService.js'
import { ProspectDetails }  from '../components/prospects/ProspectDetails.jsx'
import { ProspectComments } from '../components/prospects/ProspectComments.jsx'
import { StatusChip }       from '../components/prospects/StatusChip.jsx'
import { ProspectFormModal } from '../components/prospects/ProspectFormModal.jsx'
import { ConvertDialog }    from '../components/prospects/ConvertDialog.jsx'
import { AddActivityDialog } from '../components/leads/AddActivityDialog.jsx'
import { ErrorCard, NotFoundCard, LoadingCard, ConfirmDialog } from '../components/ui/StateCards.jsx'

export function ProspectRecordPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)

  // isPending (not isLoading): a query that has not started yet (company still resolving) is pending, not "not found"
  const { data: prospect, isPending, isError, refetch } = useProspectById(id)
  const openEditModal = useProspectsStore((s) => s.openEditModal)
  const del = useDeleteProspect()
  const followUp = useProspectFollowUp(prospect ?? { id: '', company: '' })

  const [convertRows, setConvertRows] = useState(null)
  const [followOpen, setFollowOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [actionError, setActionError] = useState('')
  const [nextBusy, setNextBusy] = useState(false)
  const [nextMsg, setNextMsg] = useState('')
  const filters = useProspectFilters()
  useEffect(() => { setNextMsg('') }, [id])

  useLeadPageKeys({ active: Boolean(prospect), onBack: () => navigate('/prospects') })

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
      if (n) navigate(`/prospects/${n.id}`)
      else setNextMsg('No other untouched prospects in this list.')
    } catch (e) {
      setNextMsg(e.message || 'Could not look for the next one.')
    } finally { setNextBusy(false) }
  }

  const handleDelete = () => {
    if (!prospect) return
    setActionError('')
    del.mutate(prospect.id, {
      onSuccess: () => navigate('/prospects'),
      onError: (e) => { setConfirmDelete(false); setActionError(e.message) },
    })
  }

  const frame = (children) => <div className="flex flex-col gap-4">{children}</div>
  const crumb = (name) => (
    <div className="text-[13px] text-gray-500">
      <Link to="/prospects" className="font-semibold text-teal-600 hover:text-teal-700">Prospects</Link>{name ? ` / ${name}` : ''}
    </div>
  )

  if (isError) {
    return frame(<>{crumb()}<ErrorCard className="max-w-[420px]" title="We could not load this prospect" onRetry={() => refetch()} /></>)
  }
  if (!prospect && !isPending) {
    return frame(<>{crumb()}
      <NotFoundCard className="max-w-[420px]" title="This prospect was not found"
                    actionLabel="Back to prospects" onAction={() => navigate('/prospects')} /></>)
  }
  if (!prospect) return frame(<>{crumb()}<LoadingCard className="max-w-[420px]" /></>)

  const blocked = convertBlockReason(prospect)
  const tone = avatarTone(prospect.company)
  const n = prospect.commentCount ?? 0

  return (
    <>
      {frame(<>
        {crumb(prospect.company)}

        <div className="bg-white border border-gray-200 rounded-3xl p-6 flex items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <div aria-hidden="true" className="w-14 h-14 rounded-full flex-none flex items-center justify-center font-bold text-sm"
                 style={{ background: tone.bg, color: tone.fg }}>
              {initials(prospect.company)}
            </div>
            <div className="min-w-0">
              <h1 className="m-0 text-[24px] font-bold leading-[1.45] break-words">{prospect.company}</h1>
              <div className="flex flex-wrap gap-2 mt-2">
                <span className="badge bg-teal-50 text-teal-800" title={prospect.categoryStatus === 'archived' ? 'Archived category' : undefined}>
                  {prospect.categoryName}
                </span>
                <StatusChip p={prospect} />
                <span className="badge bg-chip-grey-bg text-chip-grey">{n} {n === 1 ? 'comment' : 'comments'}</span>
              </div>
            </div>
          </div>
          <div className="flex gap-2.5 flex-none">
            <button type="button" onClick={goNextUntouched} disabled={nextBusy} className="btn-secondary"
                    title="Open the next prospect with no comments or follow-ups, in the current list order">
              {nextBusy ? 'Looking…' : 'Next untouched'}
            </button>
            <button type="button" onClick={() => setFollowOpen(true)} className="btn-secondary">Set follow-up</button>
            <button type="button" onClick={() => setConvertRows([prospect])} disabled={Boolean(blocked)}
                    title={blocked ?? 'Create a lead from this prospect'} className="btn-primary">Convert to lead</button>
          </div>
        </div>

        {(blocked || actionError || nextMsg) && (
          <p className="text-sm text-gray-500" role={actionError ? 'alert' : 'status'}>
            {actionError || nextMsg || `${blocked}.`}
          </p>
        )}

        <div className="grid grid-cols-[1fr_1.6fr] gap-4 items-start">
          <ProspectDetails prospect={prospect} onEdit={() => openEditModal(prospect)}
                           onDelete={isAdmin(user) ? () => setConfirmDelete(true) : undefined} />
          <ProspectComments prospectId={prospect.id} />
        </div>

        <div className="text-ds-12.5 text-gray-500">
          A prospect becomes a lead through Convert to lead. The comments stay with the prospect.
        </div>
      </>)}

      <ConfirmDialog open={confirmDelete} title={`Delete ${prospect.company}?`}
                     body="This removes the prospect and its comments. This cannot be undone."
                     confirmLabel="Delete prospect" busy={del.isPending}
                     onConfirm={handleDelete} onCancel={() => setConfirmDelete(false)} />
      {followOpen && (
        <AddActivityDialog initialKind="Call" canFollowUp onSave={followUp.saveActivity} onClose={() => setFollowOpen(false)} />
      )}
      <ProspectFormModal />
      <ConvertDialog rows={convertRows} onClose={() => setConvertRows(null)} />
    </>
  )
}

export default ProspectRecordPage
