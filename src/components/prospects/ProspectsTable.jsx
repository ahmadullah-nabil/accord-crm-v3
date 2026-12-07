// ─── ProspectsTable ───────────────────────────────────────────────────────────
// step089 (was step087's table with inline "See more"). The rows are ONE server
// page. The whole row opens the prospect page; the company name is a real link
// (keyboard focus, Enter, middle-click / open in new tab). Convert, Edit, Link
// and Delete live in the row menu. Columns: Company (contact muted beneath, only
// if present) · Category · Status · Comments (count, only above zero) · Last
// activity. Sorting is the toolbar's Sort select — one way to sort, not two.
import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MessageSquare, ExternalLink, Pencil, Trash2, UserPlus, Link2, Unlink } from 'lucide-react'
import { Skeleton } from '../ui/Skeleton.jsx'
import { EmptyState } from '../ui/EmptyState.jsx'
import { RowActionsMenu } from '../ui/DataTable.jsx'
import { StatusChip } from './StatusChip.jsx'
import { convertBlockReason, lastActivityOf } from '../../lib/prospectsData.js'
import { relativeTime, exactDateTime } from '../../lib/relativeTime.js'

const TH = 'sticky top-0 bg-gray-50 px-3 py-1.5 text-left font-medium text-gray-500 whitespace-nowrap'

function LastActivity({ p }) {
  // step090: ONLY a real comment / follow-up time. Never the import or creation time.
  const at = lastActivityOf(p)
  if (at) return <span className="text-gray-600 tnum" title={`Last activity ${exactDateTime(at)}`}>{relativeTime(at)}</span>
  return <span className="text-gray-300" title="No comments or follow-ups yet">—</span>
}

/** Contact name and phone on ONE muted line, only the parts that exist. */
function contactLine(p) {
  return [p.contactName, p.contactPhone].filter(Boolean).join(' · ')
}

export function ProspectsTable({
  rows, isLoading, onEdit, onConvert, onLink, onUnlink, onDelete, canDelete,
  selected, onSelectedChange, highlightId, empty, rowsPerSkeleton = 8,
}) {
  const navigate = useNavigate()

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id))
  const toggleAll = () => onSelectedChange(allSelected ? new Set() : new Set(rows.map((r) => r.id)))
  const toggleOne = (id) => {
    const n = new Set(selected); n.has(id) ? n.delete(id) : n.add(id); onSelectedChange(n)
  }

  if (isLoading) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden" aria-busy="true" aria-label="Loading prospects">
        <div className="h-8 bg-gray-50 border-b border-gray-200" />
        {Array.from({ length: rowsPerSkeleton }).map((_, r) => (
          <div key={r} className="flex items-center gap-3 px-3 h-[34px] border-b border-gray-100">
            <Skeleton className="w-3.5 h-3.5 flex-shrink-0" />
            <Skeleton className="h-3 w-48" /><Skeleton className="h-3 w-20" /><Skeleton className="h-3 w-16" />
          </div>
        ))}
      </div>
    )
  }

  if (rows.length === 0) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <EmptyState icon={empty.icon} title={empty.title} description={empty.description} action={empty.action} />
      </div>
    )
  }

  // A click anywhere on the row opens it — except on the controls inside it.
  const openRow = (e, p) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    if (e.target.closest('a, button, input, label, [role="menu"]')) return
    navigate(`/prospects/${p.id}`)
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="w-[36px] sticky top-0 bg-gray-50 border-r border-gray-100 px-2">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all rows on this page"
                       className="w-3.5 h-3.5 rounded-sm border-gray-300 cursor-pointer align-middle accent-teal-600" />
              </th>
              <th className={TH}>Company</th>
              <th className={TH}>Category</th>
              <th className={`${TH} w-[7rem]`}>Status</th>
              <th className={`${TH} w-[6rem]`}>Comments</th>
              <th className={`${TH} w-[8rem]`}>Last activity</th>
              <th className="w-[40px] sticky top-0 bg-gray-50"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const isSel = selected.has(p.id)
              const blocked = convertBlockReason(p)
              const actions = [
                { label: 'Open', icon: ExternalLink, onClick: () => navigate(`/prospects/${p.id}`) },
                { label: 'Convert to lead', icon: UserPlus, onClick: () => onConvert([p]), disabled: Boolean(blocked), title: blocked ?? 'Create a lead from this prospect' },
                { label: 'Edit', icon: Pencil, onClick: () => onEdit(p) },
                { label: 'Link to client…', icon: Link2, onClick: () => onLink(p, 'client') },
                { label: 'Link to lead…', icon: Link2, onClick: () => onLink(p, 'lead') },
                ...(p.clientMatch === 'linked' ? [{ label: 'Unlink client', icon: Unlink, onClick: () => onUnlink(p, 'client') }] : []),
                ...(p.leadMatch === 'linked' ? [{ label: 'Unlink lead', icon: Unlink, onClick: () => onUnlink(p, 'lead') }] : []),
                ...(canDelete ? [{ label: 'Delete', icon: Trash2, danger: true, onClick: () => onDelete(p) }] : []),
              ]
              return (
                <tr key={p.id} onClick={(e) => openRow(e, p)}
                    className={`border-b border-gray-100 group cursor-pointer transition-colors duration-500
                      ${p.id === highlightId ? 'bg-teal-50' : isSel ? 'bg-teal-500/5' : 'hover:bg-gray-50'}`}>
                  <td className="border-r border-gray-100 px-2">
                    <input type="checkbox" checked={isSel} onChange={() => toggleOne(p.id)} aria-label={`Select ${p.company}`}
                           className="w-3.5 h-3.5 rounded-sm border-gray-300 cursor-pointer align-middle accent-teal-600" />
                  </td>
                  <td className="px-3 py-1.5 border-r border-gray-100 max-w-[24rem]">
                    <Link to={`/prospects/${p.id}`} className="block font-medium text-gray-900 truncate hover:text-teal-700 hover:underline">
                      {p.company}
                    </Link>
                    {contactLine(p) && <p className="text-xs text-gray-500 truncate tnum" title={contactLine(p)}>{contactLine(p)}</p>}
                  </td>
                  <td className="px-3 py-1.5 border-r border-gray-100">
                    <span className="badge bg-gray-100 text-gray-600" title={p.categoryStatus === 'archived' ? 'Archived category' : undefined}>
                      {p.categoryName}
                    </span>
                  </td>
                  <td className="px-3 py-1.5 border-r border-gray-100"><StatusChip p={p} /></td>
                  <td className="px-3 py-1.5 border-r border-gray-100">
                    {p.commentCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-gray-600 tnum" title={`${p.commentCount} comment${p.commentCount === 1 ? '' : 's'}`}>
                        <MessageSquare size={12} className="text-gray-400" aria-hidden="true" />
                        {p.commentCount}
                        <span className="sr-only"> comments</span>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 border-r border-gray-100 whitespace-nowrap"><LastActivity p={p} /></td>
                  <td><RowActionsMenu actions={actions} label={`Actions for ${p.company}`} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default ProspectsTable
