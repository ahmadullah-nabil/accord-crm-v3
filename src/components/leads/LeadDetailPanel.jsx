// ─── LeadDetailPanel ──────────────────────────────────────────────────────────
//
// step042. The one-long-scroll panel is now a tabbed record surface.
//
// WHAT CHANGED
// ────────────
// Before: a 400px panel with eight stacked <Section> blocks — Contact, Deal,
// Assignee, Tags, Notes, Meetings, Tasks, Files — plus a timeline at the bottom.
// Reaching the timeline meant scrolling past every field every time.
//
// Now: fields live in collapsible groups at the top, and everything RELATED to
// the lead (timeline, tasks, meetings, files, emails) is a tab. Same data, same
// hooks, same stores. The field definitions and the tab list come from
// LeadRecordContent, which the full record page also uses — so the two surfaces
// cannot disagree.
//
// RECORD NAVIGATION WALKS THE FILTERED LIST
// ─────────────────────────────────────────
// The up/down arrows step through getFilteredLeads(), not every lead in the
// table. If the arrows walked the unfiltered set they would navigate into rows
// the user cannot see behind the panel, and "3 of 7" would contradict the seven
// rows on screen.
//
// EVERY PERMISSION GATE IS CARRIED OVER UNCHANGED. Email is deliberately NOT
// gated: the send goes from the user's own mailbox, so there is no privilege to
// escalate. Convert, Edit and Delete are gated exactly as before.

import React, { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'

import { useLeadsStore }        from '../../stores/leadsStore.js'
import { useOpportunitiesStore } from '../../stores/opportunitiesStore.js'
import { useLeadPermissions }   from '../../hooks/usePermissions.js'
import { EmailComposer }        from '../email/EmailComposer.jsx'
import { LeadWorkspace, useRecordKeys } from './LeadWorkspace.jsx'

// step076: the panel body is LeadWorkspace (header, compact info grid, activity
// area) — the same component the record page renders. The panel is wider
// (720px, full width on small screens) and Esc / ↑ / ↓ work while it is open.
export function LeadDetailPanel() {
  const navigate = useNavigate()
  const {
    leads, selectedLeadId, detailPanelOpen,
    closeDetail, openDetail, openEditModal, deleteLead, getFilteredLeads,
  } = useLeadsStore()

  const lead  = leads.find((l) => l.id === selectedLeadId) ?? null
  const perms = useLeadPermissions(lead)

  const [composerOpen, setComposerOpen] = React.useState(false)

  // The visible, filtered order: the arrows must not walk into rows hidden
  // behind the panel, and "3/7" must match the rows on screen.
  const ordered = getFilteredLeads()
  const nav = useMemo(() => {
    const index = ordered.findIndex((l) => l.id === selectedLeadId)
    if (index === -1) return null
    return {
      index,
      total: ordered.length,
      onPrev: () => index > 0 && openDetail(ordered[index - 1].id),
      onNext: () => index < ordered.length - 1 && openDetail(ordered[index + 1].id),
    }
  }, [ordered, selectedLeadId, openDetail])

  const open = detailPanelOpen && Boolean(lead)
  useRecordKeys({ active: open && !composerOpen, onClose: closeDetail, onPrev: nav?.onPrev, onNext: nav?.onNext })

  const handleConvert = () => {
    if (!lead) return
    useOpportunitiesStore.getState().openAddModalWithPrefill({
      name:         `${lead.company} — Opportunity`,
      company:      lead.company,
      contactName:  lead.name,
      email:        lead.email,
      phone:        lead.phone,
      assignee:     lead.assignee,
      value:        String(lead.value || ''),
      sourceLeadId: lead.id,
      stage:        'Qualified',
      probability:  30,
    })
  }

  const handleDelete = () => {
    if (!lead) return
    if (confirm(`Delete lead "${lead.name || lead.company}"?`)) {
      deleteLead(lead.id)
      closeDetail()
    }
  }

  return (
    <>
      {open && <div className="fixed inset-0 bg-black/20 z-30" onClick={closeDetail} />}
      <div
        className={`fixed inset-y-0 right-0 z-40 w-[720px] max-w-full bg-white shadow-card-lg
                    flex flex-col transition-transform duration-200 ease-out
                    ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {open && (
          <LeadWorkspace
            variant="panel"
            lead={lead}
            perms={perms}
            nav={nav}
            onClose={closeDetail}
            onExpand={() => { closeDetail(); navigate(`/leads/${lead.id}`) }}
            onEmail={() => setComposerOpen(true)}
            onConvert={handleConvert}
            onEdit={() => openEditModal(lead.id)}
            onDelete={handleDelete}
            onConvertedToClient={closeDetail}
          />
        )}
      </div>

      <EmailComposer
        open={composerOpen && Boolean(lead)}
        onClose={() => setComposerOpen(false)}
        record={lead}
        relatedType="lead"
      />
    </>
  )
}

export default LeadDetailPanel
