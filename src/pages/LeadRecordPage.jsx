// ─── LeadRecordPage ───────────────────────────────────────────────────────────
//
// step042. The first REAL record route in this CRM: /leads/:id.
//
// ┌─────────────────────────────────────────────────────────────────────────┐
// │ WHAT THIS CHANGES ABOUT THE APP                                         │
// ├─────────────────────────────────────────────────────────────────────────┤
// │ Until now every module showed a record as a slide-over driven by its     │
// │ store's openDetail(id). Nothing had a URL, so a lead could not be        │
// │ linked, bookmarked, opened in a new tab, or pasted into Slack.           │
// │                                                                          │
// │ This is the first route that owns a record. The panel is NOT replaced —  │
// │ both surfaces exist, both read the same definitions from                 │
// │ LeadRecordContent, and the panel's expand button navigates here.         │
// └─────────────────────────────────────────────────────────────────────────┘
//
// THE DATA SOURCE IS THE STORE, AND THAT HAS A CONSEQUENCE
// ───────────────────────────────────────────────────────
// leadsStore is its own cache: it loads every lead once via initialize() and
// holds them in an array. So on a COLD ARRIVAL — a pasted link, a new tab — the
// store is empty and this page has to initialize() before it can find the lead.
// That is why the loading state below distinguishes "still loading" from "loaded
// and genuinely absent". Rendering "not found" during the load would flash a
// wrong answer on every deep link.
//
// A per-record fetch would be better and is deliberately not done here: it means
// a getLeadById path, a second source of truth for one lead, and a decision
// about which wins when both are present. That belongs in the same batch that
// moves leads onto React Query, not in a UI batch.

import React, { useEffect, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Target, RefreshCw } from 'lucide-react'

import { useLeadsStore }         from '../stores/leadsStore.js'
import { useOpportunitiesStore } from '../stores/opportunitiesStore.js'
import { useLeadPermissions }    from '../hooks/usePermissions.js'
import { EmailComposer }         from '../components/email/EmailComposer.jsx'
import { LeadWorkspace, useRecordKeys } from '../components/leads/LeadWorkspace.jsx'

// Modals live here too, because they are opened from the tabs on this page and a
// modal whose page never mounted it simply does not appear.
import { LeadFormModal }      from '../components/leads/LeadFormModal.jsx'
import { MeetingFormModal }   from '../components/meetings/MeetingFormModal.jsx'
import { MeetingDetailPanel } from '../components/meetings/MeetingDetailPanel.jsx'
import { TaskFormModal }      from '../components/tasks/TaskFormModal.jsx'
import { TaskDetailPanel }    from '../components/tasks/TaskDetailPanel.jsx'
import { OppFormModal }       from '../components/opportunities/OppFormModal.jsx'

export function LeadRecordPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const {
    leads, isLoading, error, initialize,
    openEditModal, deleteLead, getFilteredLeads,
  } = useLeadsStore()

  // Cold arrival: the store may hold nothing yet. initialize() is a no-op when
  // unauthenticated and cheap when already populated.
  useEffect(() => { initialize() }, [initialize])

  const lead  = leads.find((l) => l.id === id) ?? null
  const perms = useLeadPermissions(lead)

  const [composerOpen, setComposerOpen] = React.useState(false)

  // Same filtered ordering the list and panel use, so walking records from here
  // matches what the user last saw on /leads.
  const ordered = getFilteredLeads()
  const nav = useMemo(() => {
    const index = ordered.findIndex((l) => l.id === id)
    if (index === -1) return null
    return {
      index,
      total: ordered.length,
      onPrev: () => index > 0 && navigate(`/leads/${ordered[index - 1].id}`),
      onNext: () => index < ordered.length - 1 && navigate(`/leads/${ordered[index + 1].id}`),
    }
  }, [ordered, id, navigate])

  // Hook order: this must stay above the early returns below.
  useRecordKeys({ active: Boolean(lead) && !composerOpen, onPrev: nav?.onPrev, onNext: nav?.onNext })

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
    if (confirm(`Delete lead "${lead.name}"?`)) {
      deleteLead(lead.id)
      // The record no longer exists, so this route no longer resolves.
      navigate('/leads')
    }
  }

  // ── Load failed ───────────────────────────────────────────────────────────
  if (error && !isLoading) {
    return (
      <CentredState
        title="Failed to load lead"
        detail={error}
        actionLabel="Retry"
        onAction={() => initialize()}
      />
    )
  }

  // ── Loaded, and this id is not among the leads the user can see ───────────
  // Only asserted once loading has finished AND the store holds something.
  // Otherwise a deep link would flash "not found" before the data lands.
  if (!lead && !isLoading && leads.length > 0) {
    return (
      <CentredState
        title="Lead not found"
        detail="It may have been deleted, or you may not have access to it."
        actionLabel="Back to leads"
        onAction={() => navigate('/leads')}
      />
    )
  }

  return (
    <>
      {/* step076: full width — compact info grid on top, activity area below,
          no side rail. Same LeadWorkspace the side panel renders. */}
      <div className="flex flex-col h-[calc(100vh-96px)] bg-white border border-gray-200
                      rounded-xl overflow-hidden">
        {lead ? (
          <LeadWorkspace
            variant="page"
            lead={lead}
            perms={perms}
            nav={nav}
            onBack={() => navigate('/leads')}
            onEmail={() => setComposerOpen(true)}
            onConvert={handleConvert}
            onEdit={() => openEditModal(lead.id)}
            onDelete={handleDelete}
          />
        ) : (
          <div className="flex-1 p-4 space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-4 bg-gray-100 rounded animate-pulse"
                   style={{ width: `${60 + (i % 3) * 12}%` }} />
            ))}
          </div>
        )}
      </div>

      <EmailComposer
        open={composerOpen && Boolean(lead)}
        onClose={() => setComposerOpen(false)}
        record={lead}
        relatedType="lead"
      />

      <LeadFormModal />
      <MeetingFormModal />
      <MeetingDetailPanel />
      <TaskFormModal />
      <TaskDetailPanel />
      <OppFormModal />
    </>
  )
}

function CentredState({ title, detail, actionLabel, onAction }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center gap-3">
      <div className="w-10 h-10 bg-red-500/10 rounded-lg flex items-center justify-center">
        <Target size={18} className="text-red-500" />
      </div>
      <div>
        <p className="text-sm font-medium text-gray-900 mb-0.5">{title}</p>
        <p className="text-xs text-gray-500 max-w-xs">{detail}</p>
      </div>
      <button onClick={onAction} className="btn-secondary">
        <RefreshCw size={13} /> {actionLabel}
      </button>
    </div>
  )
}

export default LeadRecordPage
