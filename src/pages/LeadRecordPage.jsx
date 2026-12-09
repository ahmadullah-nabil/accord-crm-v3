// ─── LeadRecordPage ───────────────────────────────────────────────────────────
//
// step079. /leads/:id as a full-page master-detail view:
//
//   ┌ rail (280px, collapsible) ┬ header (fixed) ─────────────────────────────┐
//   │ search · New · lead list  │ one scroll container:                        │
//   │ prev / next               │   next follow-up line · details · History    │
//   └───────────────────────────┴──────────────────────────────────────────────┘
//
// Clicking a lead in the table (or search / command menu) lands here; the side
// panel is no longer used for leads. Browser back returns to the table, whose
// filters live in leadsStore and whose scroll position LeadsPage restores.
//
// DATA: the store is the source (as in step042). The rail reads the same
// filtered array the table shows, so changing lead refetches nothing. Timeline,
// meetings, tasks, emails and files come from the existing React Query hooks.
//
// Hook order: every hook is above the early returns below.

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Target, RefreshCw, ArrowLeft, Mail, Phone, Pencil, Trash2, TrendingUp, Plus, BadgeCheck } from 'lucide-react'

import { useLeadsStore }         from '../stores/leadsStore.js'
import { useLeadPermissions }    from '../hooks/usePermissions.js'
import { useTimeline }           from '../hooks/useTimeline.js'
import { useLeadMeetings }       from '../hooks/useMeetings.js'
import { useLeadTasks }          from '../hooks/useTasks.js'
import { useAttachments }        from '../hooks/useAttachments.js'
import { useSentEmails }         from '../hooks/useEmail.js'
import { useLeadActivityActions } from '../hooks/useLeadActivity.js'
import { useLeadPageKeys }       from '../hooks/useLeadPageKeys.js'
import { buildHistoryRows, nextFollowUp } from '../lib/leadActivity.js'
import { todayLocal }            from '../lib/dates.js'
import { hasValue }              from '../lib/hasValue.js'
import { sourceText }            from '../lib/leadValue.js'
import { PRIORITY_COLORS }       from '../stores/leadsStore.js'
import { LeadStatusChip, LeadStatusMenu } from '../components/leads/LeadStatus.jsx'
import { statusOf } from '../lib/leadStatus.js'
import { EmailComposer }         from '../components/email/EmailComposer.jsx'
import { getLeadById } from '../services/leadsService.js'
import { isConvertedLead } from '../lib/leadScope.js'
import { useClients } from '../hooks/useClients.js'
import { ConvertToClientButton } from '../components/clients/ConvertToClientButton.jsx'
import { LeadRail }              from '../components/leads/LeadRail.jsx'
import { LeadInfoBlock }         from '../components/leads/LeadInfoBlock.jsx'
import { NextFollowUpLine }      from '../components/leads/NextFollowUpLine.jsx'
import { LeadHistory }           from '../components/leads/LeadHistory.jsx'
import { AddActivityDialog }     from '../components/leads/AddActivityDialog.jsx'
import { OverflowMenu }          from '../components/ui/OverflowMenu.jsx'

// Modals live here too: row edit opens the task / meeting modals, and the rail's
// "New" opens the lead form. A modal whose page never mounted it does not appear.
import { LeadFormModal }      from '../components/leads/LeadFormModal.jsx'
import { MeetingFormModal }   from '../components/meetings/MeetingFormModal.jsx'
import { MeetingDetailPanel } from '../components/meetings/MeetingDetailPanel.jsx'
import { TaskFormModal }      from '../components/tasks/TaskFormModal.jsx'
import { TaskDetailPanel }    from '../components/tasks/TaskDetailPanel.jsx'
import { ErrorBoundary } from '../components/ui/ErrorBoundary.jsx'

const HIDE_KEY = 'accord.leadHistory.hideSystem'

function IconBtn({ onClick, href, label, danger, children }) {
  const cls = `p-2 rounded-md text-gray-500 transition-colors duration-120
               ${danger ? 'hover:text-red-500 hover:bg-red-50' : 'hover:text-teal-600 hover:bg-teal-50'}`
  return href !== undefined
    ? <a href={href} aria-label={label} title={label} className={cls}>{children}</a>
    : <button type="button" onClick={onClick} aria-label={label} title={label} className={cls}>{children}</button>
}

export function LeadRecordPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const { leads, isLoading, error, initialize, openEditModal, openAddModal, deleteLead, getFilteredLeads, setLeadStatus } = useLeadsStore()

  // Cold arrival (pasted link, new tab): the store may be empty. When it already
  // holds leads (we came from the table) there is nothing to fetch.
  useEffect(() => { if (useLeadsStore.getState().leads.length === 0) initialize() }, [initialize])

  // step113: a converted lead is no longer in the store (the Leads section hides it),
  // but its own page still opens by direct link — fetched by id, never filtered.
  const storeLead = leads.find((l) => l.id === id) ?? null
  const [direct, setDirect] = useState({ id: null, lead: null, done: false })
  useEffect(() => {
    if (storeLead || isLoading || !id) return undefined
    let alive = true
    getLeadById(id)
      .then((row) => { if (alive) setDirect({ id, lead: row, done: true }) })
      .catch(() => { if (alive) setDirect({ id, lead: null, done: true }) })
    return () => { alive = false }
  }, [id, storeLead, isLoading])
  const directLead = direct.id === id ? direct.lead : null
  const directDone = direct.id === id && direct.done
  const lead  = storeLead ?? directLead
  const converted = isConvertedLead(lead)
  const { data: allClients = [] } = useClients()
  const convertedClient = converted ? (allClients.find((c) => c.id === lead.convertedClientId) ?? null) : null
  const basePerms = useLeadPermissions(lead)
  // A converted lead is read-only: no edit, no status change, no convert.
  const perms = converted ? { ...basePerms, canEdit: false, canConvert: false } : basePerms

  const [composerOpen, setComposerOpen] = useState(false)
  const [dialogOpen, setDialogOpen]     = useState(false)
  const [highlightId, setHighlightId]   = useState(null)
  const [hideSystem, setHideSystem]     = useState(() => {
    try { return localStorage.getItem(HIDE_KEY) === '1' } catch { return false }
  })
  const setHide = (v) => {
    setHideSystem(v)
    try { localStorage.setItem(HIDE_KEY, v ? '1' : '0') } catch { /* private mode */ }
  }

  // History sources — all existing hooks, all cheap when the id is null.
  const { data: events = [] }   = useTimeline('lead', lead?.id ?? null)
  const { data: meetings = [] } = useLeadMeetings(lead?.id ?? null)
  const { data: tasks = [] }    = useLeadTasks(lead?.id ?? null)
  const { data: files = [] }    = useAttachments('lead', lead?.id ?? null)
  const { data: emails = [] }   = useSentEmails('lead', lead?.id ?? null)
  const actions = useLeadActivityActions(lead)

  const today = todayLocal()
  const rows = useMemo(
    () => buildHistoryRows({ events, meetings, tasks, emails, today }),
    [events, meetings, tasks, emails, today],
  )
  const next = useMemo(() => nextFollowUp(tasks, today), [tasks, today])

  // Same filtered, sorted array the table shows.
  const ordered = getFilteredLeads()
  const index = ordered.findIndex((l) => l.id === id)
  const goto = (to) => navigate(`/leads/${to}`)
  const onPrev = index > 0 ? () => goto(ordered[index - 1].id) : undefined
  const onNext = index >= 0 && index < ordered.length - 1 ? () => goto(ordered[index + 1].id) : undefined

  useLeadPageKeys({
    active: Boolean(lead) && !composerOpen,
    onBack: () => navigate('/leads'), onPrev, onNext,
  })

  // The brief "new row" highlight.
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const flash = (rowId) => {
    if (!rowId) return
    setHighlightId(rowId)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setHighlightId(null), 2500)
  }


  const handleDelete = () => {
    if (!lead) return
    if (window.confirm(`Delete lead "${lead.company || lead.name}"?`)) {
      const after = onNext ? ordered[index + 1].id : onPrev ? ordered[index - 1].id : null
      const done = deleteLead(lead.id)
      navigate(after ? `/leads/${after}` : '/leads')
      // step100: a refused delete used to vanish silently; now it says why and returns to the lead.
      done.then((res) => {
        if (res && !res.ok) { window.alert(`The lead was not deleted: ${res.message}`); navigate(`/leads/${lead.id}`) }
      })
    }
  }

  if (error && !isLoading) {
    return <CentredState title="Failed to load lead" detail={error} actionLabel="Retry" onAction={() => initialize()} />
  }
  if (!lead && !isLoading && directDone) {
    return (
      <CentredState title="Lead not found"
        detail="It may have been deleted, or you may not have access to it."
        actionLabel="Back to leads" onAction={() => navigate('/leads')} />
    )
  }

  const sub = [lead?.name, lead?.designation].filter(hasValue)
  const src = lead ? sourceText(lead) : ''

  return (
    <>
      <div className="flex h-full min-h-[28rem] bg-white border border-gray-200 rounded-xl overflow-hidden">
        <LeadRail
          leads={ordered} selectedId={id} onSelect={goto} onNew={openAddModal}
          onPrev={onPrev} onNext={onNext} canPrev={Boolean(onPrev)} canNext={Boolean(onNext)}
        />

        <section className="flex-1 min-w-0 flex flex-col min-h-0">
          {lead ? (
            <>
              {/* Header — fixed */}
              <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3 border-b border-gray-100 flex-shrink-0">
                <div className="flex items-start gap-2 min-w-0">
                  <IconBtn onClick={() => navigate('/leads')} label="Back to leads"><ArrowLeft size={16} /></IconBtn>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h1 className="font-display font-semibold text-gray-900 text-h2 truncate max-w-full">
                        {lead.company || lead.name || 'Unnamed lead'}
                      </h1>
                      {hasValue(lead.priority) && (
                        <span className={`badge ${PRIORITY_COLORS[lead.priority] || 'bg-gray-100 text-gray-600'}`}>{lead.priority}</span>
                      )}
                      {/* step099: status chip; one click opens the five-status menu (no confirmation). */}
                      {perms.canEdit
                        ? <LeadStatusMenu current={statusOf(lead)} onPick={(k) => setLeadStatus(lead.id, k)} />
                        : <LeadStatusChip status={statusOf(lead)} />}
                      {hasValue(src) && <span className="badge bg-gray-100 text-gray-600 max-w-[18rem] truncate" title={src}>{src}</span>}
                    </div>
                    {sub.length > 0 && <p className="text-sm text-gray-500 truncate">{sub.join(' · ')}</p>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1 justify-end">
                  {perms.canEdit && <IconBtn onClick={() => openEditModal(lead.id)} label="Edit lead"><Pencil size={16} /></IconBtn>}
                  {hasValue(lead.email) && <IconBtn onClick={() => setComposerOpen(true)} label={`Email ${lead.name || lead.company}`}><Mail size={16} /></IconBtn>}
                  {hasValue(lead.phone) && <IconBtn href={`tel:${lead.phone}`} label={`Call ${lead.phone}`}><Phone size={16} /></IconBtn>}
                  {perms.canConvert && !converted && <ConvertToClientButton lead={lead} />}
                  {/* step091: rarely used / destructive actions live in the "…" menu, with words. */}
                  <OverflowMenu items={[
                    perms.canDelete && { label: 'Delete lead', icon: Trash2, danger: true, onClick: handleDelete },
                  ]} />
                  <button type="button" onClick={() => setDialogOpen(true)} className="btn-primary min-h-10 ml-1">
                    <Plus size={15} /> Add activity
                  </button>
                </div>
              </header>

              {converted && (
                <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-emerald-50 border-b border-emerald-100 text-sm text-emerald-800 flex-shrink-0" role="status">
                  <BadgeCheck size={14} />
                  <span>
                    Converted to client{' '}
                    <strong className="font-semibold">{convertedClient?.name || 'this client'}</strong>
                  </span>
                  <button type="button" onClick={() => navigate(`/clients/${lead.convertedClientId}`)}
                          className="underline font-medium hover:text-emerald-900 min-h-9 px-1">
                    Open client
                  </button>
                </div>
              )}

              {/* One scroll container for everything below the header */}
              <div className="flex-1 min-h-0 overflow-y-auto">
                <NextFollowUpLine
                  next={next} canEdit={Boolean(perms.canSchedule)}
                  onDone={async () => { await actions.markDone(next) }}
                  onReschedule={(d) => actions.reschedule(next, d)}
                />
                <LeadInfoBlock lead={lead} />
                <ErrorBoundary name="lead-history" compact title="The history could not be shown.">
                <LeadHistory
                  lead={lead} rows={rows} fileCount={files.length}
                  hideSystem={hideSystem} onToggleSystem={setHide}
                  highlightId={highlightId} onAdd={() => setDialogOpen(true)}
                />
                </ErrorBoundary>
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

      {dialogOpen && lead && (
        <AddActivityDialog
          canFollowUp={Boolean(perms.canSchedule)}
          onSave={actions.saveActivity}
          onClose={(entryId) => { setDialogOpen(false); flash(entryId) }}
        />
      )}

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
