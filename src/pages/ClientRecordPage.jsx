// ─── ClientRecordPage ─────────────────────────────────────────────────────────
//
// step085. /clients/:id as a full-page master-detail view — the same pattern as
// the lead page (LeadRecordPage), built from the same parts:
//
//   ┌ rail (280px, collapsible) ┬ header (fixed) ─────────────────────────────┐
//   │ search · New · client list│ one scroll container:                        │
//   │ prev / next               │   next follow-up line · details · History    │
//   └───────────────────────────┴──────────────────────────────────────────────┘
//
// Shared with the lead page: RecordRail, DetailsCard, Pair/ClampedRow,
// NextFollowUpLine, LeadHistory (props: recordId / relatedType / noun),
// AddActivityDialog, useRecordActivityActions, useLeadPageKeys.
//
// DATA: useClients() is the source (the same cache the table reads); the rail
// shows the table's filtered, sorted order from clientsStore, so changing client
// refetches nothing. History comes from the existing hooks, keyed on 'client'.
//
// WHAT WORKS FOR A CLIENT WITHOUT A SCHEMA CHANGE (investigated in step085):
//   tasks / meetings   related_type is free text → 'Client'. Works.
//   attachments        related_type is free text → 'client'. Works.
//   activities         entity_type is free text → 'client' is WRITTEN fine, but
//                      the SELECT policy (013) has no 'client' branch, so only
//                      Admin/AGM can read those rows back. Add-activity is
//                      therefore offered to Admin/AGM only; nobody is asked to
//                      write something they cannot see. (Needs an RLS change.)
//   emails             email_messages.related_type CHECK allows lead / contact /
//                      opportunity only → no client emails; the Emails tab shows
//                      "Email" entries logged through Add activity.
//
// Hook order: every hook is above the early returns below.

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { BadgeCheck, RefreshCw, ArrowLeft, Pencil, Trash2, Plus, ExternalLink } from 'lucide-react'

import { useClients, useDeleteClient } from '../hooks/useClients.js'
import { useClientsStore }       from '../stores/clientsStore.js'
import { useClientPermissions, useIsSuperUser } from '../hooks/usePermissions.js'
import { useTimeline }           from '../hooks/useTimeline.js'
import { useClientMeetings }     from '../hooks/useMeetings.js'
import { useClientTasks }        from '../hooks/useTasks.js'
import { useAttachments }        from '../hooks/useAttachments.js'
import { useRecordActivityActions } from '../hooks/useLeadActivity.js'
import { useLeadPageKeys }       from '../hooks/useLeadPageKeys.js'
import { buildHistoryRows, nextFollowUp } from '../lib/leadActivity.js'
import { clientSubtitle }        from '../lib/clientDetails.js'
import { statusColor, paymentStatusColor } from '../lib/clientsData.js'
import { todayLocal }            from '../lib/dates.js'
import { hasValue }              from '../lib/hasValue.js'
import { ClientRail }            from '../components/clients/ClientRail.jsx'
import { ClientInfoBlock }       from '../components/clients/ClientInfoBlock.jsx'
import { ErrorBoundary } from '../components/ui/ErrorBoundary.jsx'
import { ClientTermsSection }    from '../components/clients/ClientTermsSection.jsx'
import { ClientExtraSections }   from '../components/clients/ClientExtraSections.jsx'
import { NextFollowUpLine }      from '../components/leads/NextFollowUpLine.jsx'
import { LeadHistory }           from '../components/leads/LeadHistory.jsx'
import { AddActivityDialog }     from '../components/leads/AddActivityDialog.jsx'
import { OverflowMenu }          from '../components/ui/OverflowMenu.jsx'

// Modals live here too: a task / meeting row opens its edit modal, and the
// rail's "New" opens the client form.
import { ClientFormModal }    from '../components/clients/ClientFormModal.jsx'
import { MeetingFormModal }   from '../components/meetings/MeetingFormModal.jsx'
import { MeetingDetailPanel } from '../components/meetings/MeetingDetailPanel.jsx'
import { TaskFormModal }      from '../components/tasks/TaskFormModal.jsx'
import { TaskDetailPanel }    from '../components/tasks/TaskDetailPanel.jsx'

// Same key as the lead page: "hide system updates" is one preference.
const HIDE_KEY = 'accord.leadHistory.hideSystem'

function IconBtn({ onClick, href, label, danger, children }) {
  const cls = `p-2 rounded-md text-gray-500 transition-colors duration-120
               ${danger ? 'hover:text-red-500 hover:bg-red-50' : 'hover:text-teal-600 hover:bg-teal-50'}`
  return href !== undefined
    ? <a href={href} aria-label={label} title={label} className={cls}>{children}</a>
    : <button type="button" onClick={onClick} aria-label={label} title={label} className={cls}>{children}</button>
}

export function ClientRecordPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const { data: all = [], isLoading, isError, error, refetch } = useClients()
  const openEditModal = useClientsStore((s) => s.openEditModal)
  const openAddModal  = useClientsStore((s) => s.openAddModal)
  const applyFilters  = useClientsStore((s) => s.applyFilters)
  // Re-derive the rail when any filter or the sort changes.
  useClientsStore((s) => [
    s.searchQuery, s.statusFilter, s.groupFilter, s.pricingFilter, s.moduleFilter,
    s.paymentFilter, s.assigneeFilter, s.reviewFilter, s.sortField, s.sortDir,
  ].join('|'))
  const del = useDeleteClient()

  const client = all.find((c) => c.id === id) ?? null
  const perms  = useClientPermissions(client)
  const canLog = useIsSuperUser()      // see the header: activities are readable by Admin/AGM only

  const [dialogOpen, setDialogOpen]   = useState(false)
  const [highlightId, setHighlightId] = useState(null)
  const [hideSystem, setHideSystem]   = useState(() => {
    try { return localStorage.getItem(HIDE_KEY) === '1' } catch { return false }
  })
  const setHide = (v) => {
    setHideSystem(v)
    try { localStorage.setItem(HIDE_KEY, v ? '1' : '0') } catch { /* private mode */ }
  }

  // History sources — existing hooks, all cheap when the id is null.
  const { data: events = [] }   = useTimeline('client', client?.id ?? null)
  const { data: meetings = [] } = useClientMeetings(client?.id ?? null)
  const { data: tasks = [] }    = useClientTasks(client?.id ?? null)
  const { data: files = [] }    = useAttachments('client', client?.id ?? null)
  const actions = useRecordActivityActions({
    record:      client,
    entityType:  'client',
    relatedType: 'Client',
    label:       client?.name || '',
    shortName:   client?.name || 'client',
    assignee:    client?.managerName || client?.assignee || '',
  })

  const today = todayLocal()
  const rows = useMemo(
    () => buildHistoryRows({ events, meetings, tasks, emails: [], today }),
    [events, meetings, tasks, today],
  )
  const next = useMemo(() => nextFollowUp(tasks, today), [tasks, today])

  // Same filtered, sorted array the table shows.
  const ordered = applyFilters(all)
  const index = ordered.findIndex((c) => c.id === id)
  const goto = (to) => navigate(`/clients/${to}`)
  const onPrev = index > 0 ? () => goto(ordered[index - 1].id) : undefined
  const onNext = index >= 0 && index < ordered.length - 1 ? () => goto(ordered[index + 1].id) : undefined

  useLeadPageKeys({ active: Boolean(client), onBack: () => navigate('/clients'), onPrev, onNext })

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
    if (!client) return
    if (window.confirm(`Delete client "${client.name || 'Unnamed client'}"?`)) {
      const after = onNext ? ordered[index + 1].id : onPrev ? ordered[index - 1].id : null
      del.mutate(client.id)
      navigate(after ? `/clients/${after}` : '/clients')
    }
  }

  if (isError) {
    return <CentredState title="Failed to load client" detail={error?.message} actionLabel="Retry" onAction={() => refetch()} />
  }
  if (!client && !isLoading) {
    return (
      <CentredState title="Client not found"
        detail="It may have been deleted, or you may not have access to it."
        actionLabel="Back to clients" onAction={() => navigate('/clients')} />
    )
  }

  const sub = client ? clientSubtitle(client) : ''

  return (
    <>
      <div className="flex h-full min-h-[28rem] bg-white border border-gray-200 rounded-xl overflow-hidden">
        <ClientRail
          clients={ordered} selectedId={id} onSelect={goto} onNew={openAddModal}
          onPrev={onPrev} onNext={onNext} canPrev={Boolean(onPrev)} canNext={Boolean(onNext)}
        />

        <section className="flex-1 min-w-0 flex flex-col min-h-0">
          {client ? (
            <>
              {/* Header — fixed */}
              <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3 border-b border-gray-100 flex-shrink-0">
                <div className="flex items-start gap-2 min-w-0">
                  <IconBtn onClick={() => navigate('/clients')} label="Back to clients"><ArrowLeft size={16} /></IconBtn>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h1 className="font-display font-semibold text-gray-900 text-h2 truncate max-w-full">
                        {client.name || 'Unnamed client'}
                      </h1>
                      {hasValue(client.status) && <span className={`badge ${statusColor(client.status)}`}>{client.status}</span>}
                      {hasValue(client.paymentStatus) && (
                        <span className={`badge ${paymentStatusColor(client.paymentStatus)}`}>{client.paymentStatus}</span>
                      )}
                    </div>
                    {sub && <p className="text-sm text-gray-500 truncate">{sub}</p>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1 justify-end">
                  {perms.canEdit && <IconBtn onClick={() => openEditModal(client.id)} label="Edit client"><Pencil size={16} /></IconBtn>}
                  {client.leadId && (
                    <button type="button" onClick={() => navigate(`/leads/${client.leadId}`)} title="Open the lead this client was converted from"
                      className="flex items-center gap-1 px-2.5 min-h-9 rounded-md text-sm font-medium text-gray-600 hover:text-teal-700 hover:bg-teal-50 transition-colors duration-120">
                      <ExternalLink size={14} /> Origin lead
                    </button>
                  )}
                  <OverflowMenu items={[
                    perms.canDelete && { label: 'Delete client', icon: Trash2, danger: true, onClick: handleDelete },
                  ]} />
                  {canLog && (
                    <button type="button" onClick={() => setDialogOpen(true)} className="btn-primary min-h-10 ml-1">
                      <Plus size={15} /> Add activity
                    </button>
                  )}
                </div>
              </header>

              {/* One scroll container for everything below the header */}
              <div className="flex-1 min-h-0 overflow-y-auto">
                <NextFollowUpLine
                  next={next} canEdit={Boolean(perms.canEdit)}
                  onDone={async () => { await actions.markDone(next) }}
                  onReschedule={(d) => actions.reschedule(next, d)}
                />
                <ClientInfoBlock client={client} />
                <ErrorBoundary name="client-terms" compact title="The commercial terms could not be shown.">
                  <ClientTermsSection client={client} canEdit={Boolean(perms.canEdit)} />
                </ErrorBoundary>
                <ErrorBoundary name="client-extras" compact title="Contacts, commitments and documents could not be shown.">
                  <ClientExtraSections client={client} canEdit={Boolean(perms.canEdit)} canDelete={Boolean(perms.canDelete)} />
                </ErrorBoundary>
                <LeadHistory
                  lead={client} recordId={client.id} relatedType="client" noun="client" canAdd={canLog}
                  rows={rows} fileCount={files.length}
                  hideSystem={hideSystem} onToggleSystem={setHide}
                  highlightId={highlightId} onAdd={() => setDialogOpen(true)}
                />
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

      {dialogOpen && client && (
        <AddActivityDialog
          canFollowUp={Boolean(perms.canEdit)}
          onSave={actions.saveActivity}
          onClose={(entryId) => { setDialogOpen(false); flash(entryId) }}
        />
      )}

      <ClientFormModal />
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
        <BadgeCheck size={18} className="text-red-500" />
      </div>
      <div>
        <p className="text-sm font-medium text-gray-900 mb-0.5">{title}</p>
        {detail && <p className="text-xs text-gray-500 max-w-xs">{detail}</p>}
      </div>
      <button onClick={onAction} className="btn-secondary">
        <RefreshCw size={13} /> {actionLabel}
      </button>
    </div>
  )
}

export default ClientRecordPage
