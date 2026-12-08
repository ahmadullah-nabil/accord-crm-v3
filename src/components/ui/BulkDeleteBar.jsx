// ─── BulkDeleteBar ────────────────────────────────────────────────────────────
// step097. The selection bar + dialog for the DataTable lists (Leads, Contacts,
// Opportunities). "N selected", a Delete action (HIDDEN — not disabled — when none of
// the selected records may be deleted by this person) and Clear selection. The delete
// runs through the same chunked flow as every other list (lib/bulkDelete.js) and the
// same table + RLS as the single delete.
import React, { useState, useRef } from 'react'
import { Trash2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useActiveOrg } from '../../hooks/useOrganizations.js'
import { useLeadsStore } from '../../stores/leadsStore.js'
import { BulkDeleteDialog } from './BulkDeleteDialog.jsx'
import { idsSource, runBulkDelete } from '../../lib/bulkDelete.js'
import { deleteLeadsChunk, deleteContactsChunk, deleteOpportunitiesChunk } from '../../services/bulkDeleteService.js'
import { exportLeads, exportContacts, exportOpportunities } from '../../services/exportService.js'

const COMMON_AFTER = [['dashboard'], ['analytics'], ['timeline']]

// One entry per module. canDelete rules are NOT here: the page passes `canDeleteRow`
// (the same permission check as its single Delete), and the database re-checks every row.
export const BULK_MODULES = {
  leads: {
    plural: 'leads', nameOf: (l) => l.company || l.name || 'Unnamed lead',
    alsoRemoved: 'Only the lead records are removed. Tasks, meetings and files that mention them are kept, and clients or prospects linked to them lose the link.',
    deleteChunk: deleteLeadsChunk, exportFn: exportLeads,
    after: (ids, qc) => {
      const gone = new Set(ids)
      useLeadsStore.setState((s) => ({ leads: s.leads.filter((l) => !gone.has(l.id)) }))
      ;[['leads'], ['clients'], ['prospects'], ...COMMON_AFTER].forEach((k) => qc.invalidateQueries({ queryKey: k }))
    },
  },
  contacts: {
    plural: 'contacts', nameOf: (c) => c.name || 'Unnamed contact',
    alsoRemoved: 'Only the contact records are removed. Leads or clients created from them are kept.',
    deleteChunk: deleteContactsChunk, exportFn: exportContacts,
    after: (ids, qc) => {
      const gone = new Set(ids)
      qc.setQueryData(['contacts'], (old) => (Array.isArray(old) ? old.filter((c) => !gone.has(c.id)) : old))
      ;[['contacts'], ['clients'], ...COMMON_AFTER].forEach((k) => qc.invalidateQueries({ queryKey: k }))
    },
  },
  opportunities: {
    plural: 'opportunities', nameOf: (o) => [o.title, o.company].filter(Boolean).join(' — ') || 'Untitled deal',
    alsoRemoved: 'Only the opportunity records are removed. Tasks and meetings that mention them are kept, and clients linked to them lose the link.',
    deleteChunk: deleteOpportunitiesChunk, exportFn: exportOpportunities,
    after: (ids, qc) => {
      const gone = new Set(ids)
      qc.setQueryData(['opportunities'], (old) => (Array.isArray(old) ? old.filter((o) => !gone.has(o.id)) : old))
      ;[['opportunities'], ['clients'], ...COMMON_AFTER].forEach((k) => qc.invalidateQueries({ queryKey: k }))
    },
  },
}

export function BulkDeleteBar({ module, rows, clear, canDeleteRow, extra = null }) {
  const cfg = BULK_MODULES[module]
  const { orgId } = useActiveOrg()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const doneClean = useRef(false)

  const allowed = canDeleteRow ? rows.filter(canDeleteRow) : rows
  const blocked = rows.filter((r) => !allowed.includes(r))
  const items = allowed.map((r) => ({ id: r.id, name: cfg.nameOf(r) }))

  const onRun = ({ onProgress }) => runBulkDelete({
    source: idsSource(items),
    deleteChunk: (ids) => cfg.deleteChunk(orgId, ids),
    total: items.length,
    preFailed: blocked.map((r) => ({ id: r.id, name: cfg.nameOf(r), reason: 'You are not allowed to delete this record' })),
    onProgress,
  })
  const onFinished = (res) => {
    if (res.deleted.length) cfg.after(res.deleted, qc)
    // Not cleared here: clearing unmounts this bar and the dialog with it, and the
    // "Deleted N" result would never be seen. The selection clears when the dialog closes.
    doneClean.current = res.failed.length === 0 && !res.stopped && res.notAttempted === 0
  }
  const onClose = () => { setOpen(false); if (doneClean.current) { doneClean.current = false; clear() } }

  return (
    <>
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-teal-100 bg-teal-50 text-sm text-teal-700">
        <span className="font-medium tnum">{rows.length} selected</span>
        <div className="ml-auto flex items-center gap-2">
          {extra}
          {allowed.length > 0 && (
            <button type="button" onClick={() => setOpen(true)} aria-label={`Delete ${allowed.length} selected ${cfg.plural}`}
                    className="inline-flex items-center gap-1.5 px-2 min-h-8 rounded-lg text-sm font-medium text-red-700 hover:bg-red-50">
              <Trash2 size={14} aria-hidden="true" /> Delete
            </button>
          )}
          <button type="button" onClick={clear} className="text-xs text-gray-500 hover:text-gray-900">
            Clear selection
          </button>
        </div>
      </div>
      <BulkDeleteDialog
        open={open} plural={cfg.plural} count={items.length} names={items.map((i) => i.name)}
        alsoRemoved={cfg.alsoRemoved} blockedCount={blocked.length}
        exportFn={() => cfg.exportFn(allowed)}
        onRun={onRun} onFinished={onFinished} onClose={onClose}
      />
    </>
  )
}

export default BulkDeleteBar
