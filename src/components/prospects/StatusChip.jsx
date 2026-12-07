// ─── StatusChip ───────────────────────────────────────────────────────────────
// step089. Untouched / Lead / Client chip. A Lead or Client chip links to that
// record's page when there is one (it stops the click so a table row's own
// "open" does not also fire).
import React from 'react'
import { Link } from 'react-router-dom'
import { STATUS_BADGE, STATUS_LABEL, statusTooltip } from '../../lib/prospectsData.js'

export function statusHref(p) {
  if (p.status === 'client' && p.clientId) return `/clients/${p.clientId}`
  if (p.status === 'lead' && p.leadId) return `/leads/${p.leadId}`
  return null
}

export function StatusChip({ p }) {
  const cls = `badge ${STATUS_BADGE[p.status] ?? STATUS_BADGE.prospect}`
  const label = STATUS_LABEL[p.status] ?? 'Untouched'
  const to = statusHref(p)
  if (!to) return <span className={cls} title={statusTooltip(p)}>{label}</span>
  return (
    <Link to={to} className={`${cls} hover:underline`} title={`${statusTooltip(p)} — open`}
          onClick={(e) => e.stopPropagation()}>
      {label}
    </Link>
  )
}

export default StatusChip
