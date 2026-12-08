// ─── BulkSetStatus (step099) ──────────────────────────────────────────────────
// "Set status" in the Leads selection bar. Opens the five-status menu, then updates
// the selected leads in chunks (same runner as bulk delete, lib/bulkDelete.js) through
// the leads service. Only leads this person may edit are sent; the rest are listed as
// "not allowed". The database still decides per row (RLS): rows it did not update come
// back as failed. Failed rows stay selected, everything else is deselected, lists and
// counts refresh. The result is reported through onNote (the table shows it, so it
// survives the selection bar unmounting).
import React, { useState } from 'react'
import { Tag } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useActiveOrg } from '../../hooks/useOrganizations.js'
import { useLeadsStore } from '../../stores/leadsStore.js'
import { LeadStatusMenu } from './LeadStatus.jsx'
import { leadStatusLabel } from '../../lib/leadStatus.js'
import { idsSource, runBulkDelete, summarize } from '../../lib/bulkDelete.js'
import { patchLeadsStatusChunk } from '../../services/leadsService.js'

const nameOf = (l) => l.company || l.name || 'Unnamed lead'

export function BulkSetStatus({ rows, clear, keepOnly, canEditRow, onNote }) {
  const { orgId } = useActiveOrg()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(null)   // { done, total } while running

  const allowed = canEditRow ? rows.filter(canEditRow) : rows
  if (allowed.length === 0) return null      // hidden, not disabled, when nothing is editable
  const blocked = rows.filter((r) => !allowed.includes(r))

  const run = async (status) => {
    const items = allowed.map((r) => ({ id: r.id, name: nameOf(r) }))
    setBusy({ done: 0, total: items.length })
    const res = await runBulkDelete({
      source: idsSource(items),
      deleteChunk: (ids) => patchLeadsStatusChunk(orgId, ids, status),
      total: items.length,
      preFailed: blocked.map((r) => ({ id: r.id, name: nameOf(r), reason: 'You are not allowed to edit this lead' })),
      failReason: 'Not updated — the database did not change this lead (it may have been removed, or you may not be allowed to edit it)',
      onProgress: ({ done, total }) => setBusy({ done, total }),
    })
    setBusy(null)
    if (res.deleted.length) {
      const ok = new Set(res.deleted)
      useLeadsStore.setState((s) => ({ leads: s.leads.map((l) => (ok.has(l.id) ? { ...l, status } : l)) }))
      ;[['leads'], ['dashboard'], ['analytics']].forEach((k) => qc.invalidateQueries({ queryKey: k }))
    }
    const clean = res.failed.length === 0 && res.notAttempted === 0
    const text = clean
      ? `Status set to ${leadStatusLabel(status)} for ${res.deleted.length} ${res.deleted.length === 1 ? 'lead' : 'leads'}.`
      : summarize(res, 'leads', 'Updated', 'updated')
    onNote?.({ tone: clean ? 'ok' : 'warn', text, failed: res.failed })
    if (clean) clear()
    else keepOnly?.(res.failed.map((f) => f.id))   // failed rows stay selected
  }

  return busy ? (
    <span role="status" className="text-xs tnum">Updating {busy.done} of {busy.total}…</span>
  ) : (
    <span>
      <LeadStatusMenu
        label={`Set status for ${allowed.length} selected ${allowed.length === 1 ? 'lead' : 'leads'}`}
        onPick={run} align="right"
        triggerClassName="inline-flex items-center gap-1.5 px-2 min-h-8 rounded-lg text-sm font-medium text-teal-700 hover:bg-teal-100"
      >
        <Tag size={14} aria-hidden="true" /> Set status
      </LeadStatusMenu>
    </span>
  )
}

export default BulkSetStatus
