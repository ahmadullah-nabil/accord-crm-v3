// ─── ClientRecordPage ─────────────────────────────────────────────────────────
// /clients/:id as the FULL PAGE drawn in design-reference/client-detail.html (step115b, Batch 3):
//   breadcrumb + New meeting / Add note / Edit terms
//   header card · four stat cards
//   [ tabs: Overview · Terms · Billing · Commitments (n) · Documents (n) · History ] | [ right column cards ]
//
// DATA: useClient(id) fetches this one row, so a pasted link or a refresh works without the list. "Not found"
// comes from the database error (PGRST116), a deleted id and an id behind RLS therefore both end on the
// plain not-found card with a link back to Clients. The tab is kept in the URL (?tab=) so a refresh
// and a shared link land on the same tab; the Clients list keeps its own tab, filters and search in its store.
//
// WHAT STAYS FROM STEP 114 (same hooks, same permissions): commercial terms with the Without VAT / VAT / With VAT
// totals, price increase, contacts, commitments, documents (upload + download), extras, notes, history,
// assigned manager with Change. Edit client / Delete client moved to the Overview tab.
//
// Activities are readable by Admin/AGM only (RLS 013 has no 'client' branch), so "Add note" is offered to them only.
//
// Hook order: every hook is above the early returns; the part that needs a loaded client is its own component.
import React, { useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'

import { useClient, useDeleteClient } from '../hooks/useClients.js'
import { useClientOffboardings, useClientDeleteAllowed } from '../hooks/useClientOffboarding.js'
import { useConfirm } from '../hooks/useConfirm.js'
import { useMeetingsStore }      from '../stores/meetingsStore.js'
import { useClientPermissions, useIsSuperUser } from '../hooks/usePermissions.js'
import { useTimeline }           from '../hooks/useTimeline.js'
import { useClientMeetings }     from '../hooks/useMeetings.js'
import { useClientTasks }        from '../hooks/useTasks.js'
import { useAttachments }        from '../hooks/useAttachments.js'
import { useClientChildren, useClientDocuments } from '../hooks/useClientChildren.js'
import { useRecordActivityActions } from '../hooks/useLeadActivity.js'
import { buildHistoryRows, nextFollowUp } from '../lib/leadActivity.js'
import { clientDetails }         from '../lib/clientDetails.js'
import { statCards }             from '../lib/clientDetailView.js'
import { todayLocal }            from '../lib/dates.js'
import { isOffboarded, effectiveContractEnd, renewalNotRecorded, renewalStart } from '../lib/clientOffboarding.js'

import { DetailPage }            from '../components/ui/DetailPage.jsx'
import { ErrorBoundary }         from '../components/ui/ErrorBoundary.jsx'
import { UnauthorizedState }     from '../components/ui/UnauthorizedState.jsx'
import { LoadingCard, NotFoundCard, ErrorCard } from '../components/ui/StateCards.jsx'
import { HeaderCard, StatCards, ManagerCard, ModulesCard } from '../components/clients/ClientDetailParts.jsx'
import { useClientTermsView, TermsTab, BillingTab } from '../components/clients/ClientTermsSection.jsx'
import {
  ContactsCard, OpenCommitmentsCard, CommitmentsTab, DocumentsTab, ExtrasSection, NotesSection,
} from '../components/clients/ClientExtraSections.jsx'
import { NextFollowUpLine }      from '../components/leads/NextFollowUpLine.jsx'
import { LeadHistory }           from '../components/leads/LeadHistory.jsx'
import { AddActivityDialog }     from '../components/leads/AddActivityDialog.jsx'
import { TermsModal }            from '../components/clients/TermsModal.jsx'
import { OffboardDialog, ReactivateDialog, OffboardedBanner, RenewalNote } from '../components/clients/OffboardDialogs.jsx'
import { ClientFormGate }        from '../components/clients/ClientFormGate.jsx'
import { TaskFormModal }         from '../components/tasks/TaskFormModal.jsx'

// Same key as the lead page: "hide system updates" is one preference.
const HIDE_KEY = 'accord.leadHistory.hideSystem'
const TAB_KEYS = ['overview', 'terms', 'billing', 'commitments', 'documents', 'history']
const LINK = 'text-[13px] font-semibold text-teal-600 hover:text-[#095A4D] underline'

export function ClientRecordPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: client, isLoading, isError, error, refetch } = useClient(id)
  const back = () => navigate('/clients')

  if (isError && error?.isUnauthorized) {
    return <DetailPage crumb={{ label: 'Clients', to: '/clients' }} name="Client"><UnauthorizedState message={error.message} onRetry={refetch} /></DetailPage>
  }
  if (isError && error?.isNotFound) {
    return (
      <DetailPage crumb={{ label: 'Clients', to: '/clients' }} name="Not found">
        <NotFoundCard className="max-w-[420px] mx-auto mt-10" title="This client was not found" actionLabel="Back to clients" onAction={back} />
      </DetailPage>
    )
  }
  if (isError) {
    return (
      <DetailPage crumb={{ label: 'Clients', to: '/clients' }} name="Client">
        <ErrorCard className="max-w-[420px] mx-auto mt-10" title="We could not load this client" onRetry={() => refetch()} />
      </DetailPage>
    )
  }
  if (isLoading || !client) {
    return <DetailPage crumb={{ label: 'Clients', to: '/clients' }} name="Loading…"><LoadingCard /></DetailPage>
  }
  return <ClientDetail client={client} />
}

function ClientDetail({ client }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = TAB_KEYS.includes(params.get('tab')) ? params.get('tab') : 'terms'     // the design opens on Terms
  const setTab = (k) => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', k); return n }, { replace: true })

  const openMeeting   = useMeetingsStore((s) => s.openAddModalWithPrefill)
  const del = useDeleteClient()
  const ask = useConfirm()
  const perms  = useClientPermissions(client)
  // step117b: an offboarded client is read-only until it is reactivated.
  const offboarded = isOffboarded(client)
  const mayWrite = Boolean(perms.canEdit)
  const canEdit = mayWrite && !offboarded
  const canLog = useIsSuperUser() && !offboarded      // activities are readable by Admin/AGM only
  const { data: offboardings = [] } = useClientOffboardings(client.id)
  const openOffboarding = offboardings.find((o) => !o.reactivatedAt) ?? null
  const { data: deleteAllowed = false } = useClientDeleteAllowed(client.id)   // the database's own rule: Admin, < 14 days, never offboarded

  const [termsOpen, setTermsOpen]     = useState(false)
  const [dialogOpen, setDialogOpen]   = useState(false)
  const [offboardOpen, setOffboardOpen] = useState(false)
  const [reactivateOpen, setReactivateOpen] = useState(false)
  const [renewOpen, setRenewOpen] = useState(false)
  const [highlightId, setHighlightId] = useState(null)
  const [hideSystem, setHideSystem]   = useState(() => {
    try { return localStorage.getItem(HIDE_KEY) === '1' } catch { return false }
  })
  const setHide = (v) => {
    setHideSystem(v)
    try { localStorage.setItem(HIDE_KEY, v ? '1' : '0') } catch { /* private mode */ }
  }

  const tv = useClientTermsView(client)
  const { data: commitments = [] } = useClientChildren('commitments', client.id)
  const { data: documents = [] }   = useClientDocuments(client.id)

  // History sources — existing hooks.
  const { data: events = [] }   = useTimeline('client', client.id)
  const { data: meetings = [] } = useClientMeetings(client.id)
  const { data: tasks = [] }    = useClientTasks(client.id)
  const { data: files = [] }    = useAttachments('client', client.id)
  const actions = useRecordActivityActions({
    record: client, entityType: 'client', relatedType: 'Client', label: client.name || '',
    shortName: client.name || 'client', assignee: client.managerName || client.assignee || '',
  })
  const today = todayLocal()
  const rows = useMemo(() => buildHistoryRows({ events, meetings, tasks, emails: [], today }), [events, meetings, tasks, today])
  const next = useMemo(() => nextFollowUp(tasks, today), [tasks, today])

  // step117b: the contract end the app works with (a recorded renewal moves it), and whether a renewal is missing.
  const eff = useMemo(() => ({ ...client, termsStartDate: tv.terms?.startDate ?? null, termsLockMonths: tv.terms?.lockMonths ?? null }), [client, tv.terms])
  const endDate = effectiveContractEnd(eff)
  const needsRenewal = renewalNotRecorded(eff, today)
  // "Record renewal" in the Contracts ending soon list lands here with ?renew=1; open the dialog once the terms have loaded.
  useEffect(() => {
    if (params.get('renew') !== '1' || tv.isLoading) return
    if (canEdit) setRenewOpen(true)
    setParams((p) => { const n = new URLSearchParams(p); n.delete('renew'); return n }, { replace: true })
  }, [params, tv.isLoading, canEdit, setParams])

  const cards = useMemo(
    () => statCards({ terms: tv.terms ?? null, calc: tv.calc, client, today }),
    [tv.terms, tv.calc, client, today],
  )

  const flash = (rowId) => {
    if (!rowId) return
    setHighlightId(rowId)
    setTimeout(() => setHighlightId(null), 2500)
  }
  const newMeeting = () => openMeeting({
    relatedType: 'Client', relatedId: client.id, relatedLabel: client.name, title: `Meeting — ${client.name || 'client'}`,
  })
  const onDelete = async () => {
    const ok = await ask({
      title: `Delete ${client.name || 'this client'}?`, confirmLabel: 'Delete client', typeToConfirm: true,
      body: 'This is for a client added by mistake. It removes the client, its terms, contacts, commitments and documents. The original lead returns to the Leads list. This cannot be undone.',
    })
    if (ok) del.mutate(client.id, { onSuccess: () => navigate('/clients') })
  }

  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'terms', label: 'Terms' },
    { key: 'billing', label: 'Billing' },
    { key: 'commitments', label: `Commitments (${commitments.length})` },
    { key: 'documents', label: `Documents (${documents.length})` },
    { key: 'history', label: 'History' },
  ]

  return (
    <>
      <DetailPage
        crumb={{ label: 'Clients', to: '/clients' }}
        name={client.name || 'Unnamed client'}
        actions={(
          <div className="flex gap-2.5 flex-wrap">
            {!offboarded && <button type="button" className="btn-secondary" onClick={newMeeting}>New meeting</button>}
            {canLog && <button type="button" className="btn-secondary" onClick={() => setDialogOpen(true)}>Add note</button>}
            {canEdit && <button type="button" className="btn-primary" onClick={() => setTermsOpen(true)}>{tv.terms ? 'Edit terms' : 'Add terms'}</button>}
          </div>
        )}
      >
        <HeaderCard client={client} today={today} />
        {offboarded && <OffboardedBanner client={client} offboarding={openOffboarding} canReactivate={mayWrite} onReactivate={() => setReactivateOpen(true)} />}
        {needsRenewal && <RenewalNote endDate={endDate} canRecord={canEdit} onRecord={() => setRenewOpen(true)} />}
        <StatCards cards={cards} />

        <div className="flex flex-col xl:flex-row gap-5 xl:items-start">
          <div className="flex-1 min-w-0 bg-white border border-gray-200 rounded-3xl">
            <div role="tablist" className="flex gap-7 px-6 border-b border-gray-200 overflow-x-auto">
              {tabs.map((t) => (
                <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                        className={`bg-transparent py-4 text-sm leading-[normal] ${tab === t.key ? 'text-teal-600 font-semibold border-b-2 border-teal-600' : 'text-gray-500 font-medium hover:text-gray-900'}`}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="p-6" role="tabpanel">
              <ErrorBoundary name={`client-${tab}`} compact title="This tab could not be shown.">
                {tab === 'overview' && (
                  <OverviewTab client={client} canEdit={canEdit} canDelete={deleteAllowed} canOffboard={canEdit}
                               onEdit={() => navigate(`/clients/${client.id}/edit`)} onDelete={onDelete} onOffboard={() => setOffboardOpen(true)} onOpenLead={() => navigate(`/leads/${client.leadId}`)} />
                )}
                {tab === 'terms' && <TermsTab client={client} canEdit={canEdit} tv={tv} onEditTerms={() => setTermsOpen(true)} />}
                {tab === 'billing' && <BillingTab canEdit={canEdit} tv={tv} onEditTerms={() => setTermsOpen(true)} />}
                {tab === 'commitments' && <CommitmentsTab clientId={client.id} canEdit={canEdit} />}
                {tab === 'documents' && <DocumentsTab clientId={client.id} canEdit={canEdit} canDelete={Boolean(perms.canDelete) && !offboarded} />}
                {tab === 'history' && (
                  <div className="-m-6">
                    <NextFollowUpLine next={next} canEdit={canEdit}
                      onDone={async () => { await actions.markDone(next) }} onReschedule={(d) => actions.reschedule(next, d)} />
                    <LeadHistory
                      lead={client} recordId={client.id} relatedType="client" noun="client" canAdd={canLog}
                      rows={rows} fileCount={files.length} hideSystem={hideSystem} onToggleSystem={setHide}
                      highlightId={highlightId} onAdd={() => setDialogOpen(true)}
                    />
                  </div>
                )}
              </ErrorBoundary>
            </div>
          </div>

          <div className="w-full xl:w-[340px] flex flex-col gap-4 flex-none">
            <ManagerCard client={client} canEdit={canEdit} />
            <ErrorBoundary name="client-contacts" compact title="Contacts could not be shown."><ContactsCard clientId={client.id} canEdit={canEdit} /></ErrorBoundary>
            <ModulesCard client={client} />
            <OpenCommitmentsCard clientId={client.id} />
          </div>
        </div>
      </DetailPage>

      {termsOpen && <TermsModal open client={client} terms={tv.terms ?? null} onClose={() => setTermsOpen(false)} />}
      {renewOpen && <TermsModal open client={client} terms={tv.terms ?? null} renewal={{ start: renewalStart(endDate) }} onClose={() => setRenewOpen(false)} />}
      {offboardOpen && <OffboardDialog client={client} onClose={() => setOffboardOpen(false)} />}
      {reactivateOpen && <ReactivateDialog client={client} onClose={() => setReactivateOpen(false)} />}
      {dialogOpen && (
        <AddActivityDialog
          canFollowUp={canEdit} initialKind="Note" onSave={actions.saveActivity} recordType="Client" recordName={client.name}
          onClose={(entryId) => { setDialogOpen(false); flash(entryId) }}
        />
      )}
      <ClientFormGate />
      <TaskFormModal />
    </>
  )
}

// Overview: nothing is drawn for this tab in the design. It holds what the old page showed above the terms: the client's
// details (only fields that have a value), then extras and notes, then the Edit / Delete / origin-lead links.
function OverviewTab({ client, canEdit, canDelete, canOffboard, onEdit, onDelete, onOffboard, onOpenLead }) {
  const { groups } = clientDetails(client)
  return (
    <div className="flex flex-col gap-[26px]">
      <section className="flex flex-col gap-3.5" aria-label="Client details">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-bold text-gray-900">Client details</h2>
          <span className="flex gap-4">
            {client.leadId && <button type="button" className={LINK} onClick={onOpenLead} title="Open the lead this client was converted from">Origin lead</button>}
            {canEdit && <button type="button" className={LINK} onClick={onEdit}>Edit client</button>}
          </span>
        </div>
        {groups.length === 0 && <p className="text-ds-13.5 text-gray-500">No details yet.</p>}
        {groups.map((g) => (
          <div key={g.key} className="flex flex-col gap-2.5">
            <div className="text-[13px] font-bold">{g.title}</div>
            <div className="grid grid-cols-2 gap-x-7 gap-y-4">
              {g.items.map((it) => (
                <div key={it.key}>
                  <div className="text-ds-12.5 text-gray-500">{it.label}</div>
                  <div className={`font-semibold ${it.mono ? 'tnum' : ''}`}>{it.value}{it.hint && <span className="text-ds-12.5 font-normal text-gray-500"> · {it.hint}</span>}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
      <ErrorBoundary name="client-extras" compact title="Extras could not be shown."><ExtrasSection clientId={client.id} canEdit={canEdit} /></ErrorBoundary>
      <NotesSection client={client} canEdit={canEdit} />
      {(canOffboard || canDelete) && (
        <div className="border-t border-gray-200 pt-4 flex gap-5 flex-wrap items-center">
          {canOffboard && <button type="button" className="text-[13px] font-semibold text-chip-red hover:underline" onClick={onOffboard}>Offboard client</button>}
          {canDelete && <button type="button" className="text-[13px] font-semibold text-chip-red hover:underline" onClick={onDelete}>Delete client</button>}
        </div>
      )}
    </div>
  )
}

export default ClientRecordPage
