// ─── ProspectsTable ───────────────────────────────────────────────────────────
// step095. Columns come from lib/prospectColumns.jsx and the user's choice (the
// "Columns" panel in the toolbar, kept in the prospects store). Header, cells and
// skeleton all read the same visible list. The rows are ONE server page. The whole
// row opens the prospect page; the company name is a real link, the phone cell
// copies. Convert, Edit, Link and Delete live in the row menu.
import React from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink, Pencil, Trash2, UserPlus, Link2, Unlink } from 'lucide-react'
import { Skeleton } from '../ui/Skeleton.jsx'
import { EmptyState } from '../ui/EmptyState.jsx'
import { RowActionsMenu } from '../ui/DataTable.jsx'
import { useProspectsStore } from '../../stores/prospectsStore.js'
import { PROSPECT_COLUMNS, visibleColumns, tableMinWidth } from '../../lib/prospectColumns.jsx'
import { convertBlockReason } from '../../lib/prospectsData.js'

const TH = 'sticky top-0 bg-gray-50 px-3 py-1.5 font-medium text-gray-500 whitespace-nowrap'
const alignCls = (c) => (c.align === 'right' ? 'text-right' : 'text-left')

export function ProspectsTable({
  rows, isLoading, onEdit, onConvert, onLink, onUnlink, onDelete, canDelete,
  selected, onSelectedChange, highlightId, empty, rowsPerSkeleton = 8,
}) {
  const navigate = useNavigate()
  const columnMap = useProspectsStore((st) => st.columns)
  const cols = visibleColumns(columnMap, PROSPECT_COLUMNS)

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
            {cols.map((c) => <Skeleton key={c.key} className={`h-3 ${c.skel}`} />)}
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
        <table className="w-full table-fixed text-sm border-collapse" style={{ minWidth: tableMinWidth(cols) }}>
          <colgroup>
            <col style={{ width: '2.25rem' }} />
            {cols.map((c) => <col key={c.key} style={{ width: c.width }} />)}
            <col />
            <col style={{ width: '2.5rem' }} />
          </colgroup>
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="sticky top-0 bg-gray-50 border-r border-gray-100 px-2">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all rows on this page"
                       className="w-3.5 h-3.5 rounded-sm border-gray-300 cursor-pointer align-middle accent-teal-600" />
              </th>
              {cols.map((c) => <th key={c.key} className={`${TH} ${alignCls(c)}`}>{c.label}</th>)}
              <th className="sticky top-0 bg-gray-50" aria-hidden="true" />
              <th className="sticky top-0 bg-gray-50"><span className="sr-only">Actions</span></th>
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
                  {cols.map((c) => (
                    <td key={c.key} className={`px-3 py-1.5 border-r border-gray-100 align-top ${alignCls(c)} ${c.nowrap ? 'whitespace-nowrap' : ''}`}>
                      {c.render(p)}
                    </td>
                  ))}
                  <td />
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
