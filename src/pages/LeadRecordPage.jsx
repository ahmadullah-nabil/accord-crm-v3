// ─── LeadRecordPage ───────────────────────────────────────────────────────────
//
// step115b Batch 3. /leads/:id as the FULL PAGE drawn in design-reference/lead-detail.html:
//   breadcrumb · header card (name, chips, actions, Prospect → Lead → Client stepper) ·
//   three columns: About | next follow-up + History | Offer, Proposal, Status.
// (step079's rail + table layout is gone; the rail's lead list, prev/next and the History tabs are not drawn.)
//
// DATA is unchanged: the store (cold arrival initialises it), a direct fetch by id for a lead the list hides
// (a converted lead), and the same timeline / meetings / tasks / emails hooks. Back = the breadcrumb link or the
// browser Back button; the list's tab, filters and search live in leadsStore and are still there.
// Every hook is above the early returns.

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Pencil, Trash2, Mail } from 'lucide-react'

import { useLeadsStore }          from '../stores/leadsStore.js'
import { useLeadPermissions }     from '../hooks/usePermissions.js'
import { useTimeline }            from '../hooks/useTimeline.js'
import { useLeadMeetings }        from '../hooks/useMeetings.js'
import { useLeadTasks }           from '../hooks/useTasks.js'
import { useSentEmails }          from '../hooks/useEmail.js'
import { useLeadActivityActions } from '../hooks/useLeadActivity.js'
import { useLeadPageKeys }        from '../hooks/useLeadPageKeys.js'
import { useOrgModules }          from '../hooks/useOrgModules.js'
import { useMeetingsStore }       from '../stores/meetingsStore.js'
import { buildHistoryRows, nextFollowUp, formatShortDate } from '../lib/leadActivity.js'
import {
  historyRowsForPage, followUpHeadline, offerFields, companySubline, proposalVersionText, stepperSteps, PRIORITY_CHIP,
} from '../lib/leadDetail.js'
import { todayLocal }             from '../lib/dates.js'
import { hasValue, hasAmount }    from '../lib/hasValue.js'
import { sourceText }             from '../lib/leadValue.js'
import { statusOf, leadStatusLabel, leadStatusChip, LOST_REASONS } from '../lib/leadStatus.js'
import { getLeadById }            from '../services/leadsService.js'
import { isConvertedLead }        from '../lib/leadScope.js'
import { ConvertToClientButton }  from '../components/clients/ConvertToClientButton.jsx'
import { LeadTimeline }           from '../components/leads/LeadTimeline.jsx'
import { LeadStatusCard }         from '../components/leads/LeadStatusCard.jsx'
import { AddActivityDialog }      from '../components/leads/AddActivityDialog.jsx'
import { EmailComposer }          from '../components/email/EmailComposer.jsx'
import { OverflowMenu }           from '../components/ui/OverflowMenu.jsx'
import { DetailPage }             from '../components/ui/DetailPage.jsx'
import { LoadingCard, ErrorCard, NotFoundCard } from '../components/ui/StateCards.jsx'
import { ErrorBoundary }          from '../components/ui/ErrorBoundary.jsx'
import { useConfirm } from '../hooks/useConfirm.js'
import { deleteLeadAsk } from '../lib/confirmCore.js'
import { toast } from '../stores/toastStore.js'

// Modals live here too: Edit opens the lead form, New meeting the meeting form. A modal whose page never
// mounted it does not appear.
import { MeetingFormModal } from '../components/meetings/MeetingFormModal.jsx'
import { TaskFormModal }    from '../components/tasks/TaskFormModal.jsx'

const CRUMB = { label: 'Leads', to: '/leads' }
const LABEL = 'text-ds-12.5 text-gray-500'
const LINK = 'text-[13px] font-semibold text-teal-700 underline hover:text-teal-800'
const CARD = 'bg-white border border-gray-200 rounded-3xl p-[22px] flex flex-col'

function Field({ label, children }) {
  return (
    <div className="min-w-0">
      <div className={LABEL}>{label}</div>
      <div className="font-semibold break-words">{children}</div>
    </div>
  )
}

export function LeadRecordPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const ask = useConfirm()

  const { leads, isLoading, error, initialize, deleteLead, setLeadStatus } = useLeadsStore()

  // Cold arrival (pasted link, refresh): the store may be empty.
  useEffect(() => { if (useLeadsStore.getState().leads.length === 0) initialize() }, [initialize])

  // A converted lead is not in the store (the Leads list hides it) but its own page opens by direct link.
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
  const lead = storeLead ?? directLead
  const converted = isConvertedLead(lead)
  const basePerms = useLeadPermissions(lead)
  // A converted lead is read-only: no edit, no status change, no convert.
  const perms = converted ? { ...basePerms, canEdit: false, canConvert: false } : basePerms

  const [composerOpen, setComposerOpen] = useState(false)
  const [dialogKind, setDialogKind]     = useState(null)     // null | 'Note' | 'Call'
  const [highlightId, setHighlightId]   = useState(null)

  const { data: events = [] }   = useTimeline('lead', lead?.id ?? null)
  const { data: meetings = [] } = useLeadMeetings(lead?.id ?? null)
  const { data: tasks = [] }    = useLeadTasks(lead?.id ?? null)
  const { data: emails = [] }   = useSentEmails('lead', lead?.id ?? null)
  const actions = useLeadActivityActions(lead)
  const openMeetingWithPrefill = useMeetingsStore((s) => s.openAddModalWithPrefill)
  const { splitModules } = useOrgModules()

  const today = todayLocal()
  const rows = useMemo(() => buildHistoryRows({ events, meetings, tasks, emails, today }), [events, meetings, tasks, emails, today])
  const next = useMemo(() => nextFollowUp(tasks, today), [tasks, today])
  const pageRows = useMemo(() => historyRowsForPage(rows, next?.id ?? null), [rows, next])

  useLeadPageKeys({ active: Boolean(lead) && !composerOpen && !dialogKind, onBack: () => navigate('/leads') })

  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const flash = (rowId) => {
    if (!rowId) return
    setHighlightId(rowId)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setHighlightId(null), 2500)
  }

  const handleDelete = async () => {
    if (!lead) return
    const a = await ask(deleteLeadAsk(lead.company || lead.name))
    if (a === 'alt') { setLeadStatus(lead.id, 'lost', { lostReason: null, lostReasonNote: null }); return }
    if (a) {
      const done = deleteLead(lead.id)
      navigate('/leads')
      // A refused delete says why and returns to the lead.
      done.then((res) => {
        if (res && !res.ok) { toast.error(`The lead was not deleted: ${res.message}`); navigate(`/leads/${lead.id}`) }
      })
    }
  }

  // ── States (states.html) ──
  if (error && !isLoading && !lead) {
    return (
      <DetailPage crumb={CRUMB} name="Lead">
        <ErrorCard title="We could not load this lead" onRetry={() => initialize()} />
      </DetailPage>
    )
  }
  if (!lead && !isLoading && directDone) {
    return (
      <DetailPage crumb={CRUMB} name="Lead">
        <NotFoundCard title="This lead was not found" actionLabel="Back to leads" onAction={() => navigate('/leads')} />
      </DetailPage>
    )
  }
  if (!lead) {
    return (
      <DetailPage crumb={CRUMB} name="Lead">
        <LoadingCard />
      </DetailPage>
    )
  }

  const title = lead.company || lead.name || 'Unnamed lead'
  const status = statusOf(lead)
  const src = sourceText(lead)
  const manager = lead.assignedManagerName || lead.assignee
  const meta = [hasValue(src) && `Source: ${src}`, hasValue(manager) && `Assigned manager: ${manager}`].filter(Boolean).join(' · ')
  const pri = PRIORITY_CHIP[lead.priority]
  const steps = stepperSteps(converted)

  const { known, custom } = splitModules(lead.modules ?? [])
  const interested = [...known, ...custom]
  const scope = hasValue(lead.scopeOfCustomization) ? lead.scopeOfCustomization.trim() : ''
  const sub = companySubline(lead)
  const hasContact = [lead.name, lead.designation, lead.phone, lead.email].some(hasValue)
  const offer = offerFields(lead)
  const version = proposalVersionText(lead.proposalVersion)
  const sent = formatShortDate(lead.proposalSentDate)

  const lostReason = (LOST_REASONS.find(([v]) => v === lead.lostReason) ?? [])[1]
  const lostLine = (status === 'lost' || status === 'unlikely') && (lostReason || hasValue(lead.lostReasonNote))
    ? `Reason: ${[lostReason, hasValue(lead.lostReasonNote) && lead.lostReasonNote].filter(Boolean).join(', ')}`
    : ''

  const newMeeting = () => openMeetingWithPrefill({
    relatedType: 'Lead', relatedId: lead.id,
    relatedLabel: `${lead.name || ''}${lead.name && lead.company ? ' — ' : ''}${lead.company || ''}`,
    // step116: the lead is invited only if we have their email; a name alone cannot receive an invitation.
    attendees: hasValue(lead.email) ? [{ kind: 'external', email: lead.email, name: lead.name || '' }] : [],
    title: `Meeting — ${lead.company || lead.name}`,
  })

  const menu = [
    perms.canEdit && { label: 'Edit lead', icon: Pencil, onClick: () => navigate(`/leads/${lead.id}/edit`) },
    hasValue(lead.email) && { label: 'Email lead', icon: Mail, onClick: () => setComposerOpen(true) },
    perms.canDelete && { label: 'Delete lead', icon: Trash2, danger: true, onClick: handleDelete },
  ]

  return (
    <>
      <DetailPage crumb={CRUMB} name={title}>
        {/* Header card */}
        <div className="bg-white border border-gray-200 rounded-[14px] px-7 py-6 flex flex-col gap-[22px]">
          <div className="flex justify-between items-center gap-6">
            <div className="flex flex-col gap-2 min-w-0">
              <h1 className="m-0 text-[28px] leading-[1.2] font-bold break-words">{title}</h1>
              <div className="flex gap-2 items-center flex-wrap">
                <span className={`badge leading-[1.45] ${leadStatusChip(status)}`}>{leadStatusLabel(status)}</span>
                {pri && <span className={`badge leading-[1.45] ${pri.cls}`}>{pri.text}</span>}
                {meta && <span className="text-[13px] text-gray-500">{meta}</span>}
              </div>
            </div>
            <div className="flex gap-2.5 flex-none items-center">
              {perms.canSchedule && (
                <button type="button" className="btn-secondary" onClick={() => setDialogKind('Call')}>Log follow-up</button>
              )}
              <button type="button" className="btn-secondary" onClick={newMeeting}>New meeting</button>
              {converted
                ? lead.convertedClientId && (
                  <button type="button" className="btn-primary px-5" onClick={() => navigate(`/clients/${lead.convertedClientId}`)}>Open client</button>
                )
                : perms.canConvert && <ConvertToClientButton lead={lead} plain className="btn-primary px-5" />}
              {menu.some(Boolean) && <OverflowMenu items={menu} />}
            </div>
          </div>

          <div className="flex items-center" aria-label="Progress">
            {steps.map((s, i) => (
              <React.Fragment key={s.n}>
                {i > 0 && <div className={`flex-1 h-0.5 mx-3.5 ${s.state === 'todo' ? 'bg-gray-200' : 'bg-teal-600'}`} />}
                <div className="flex items-center gap-2.5">
                  {/* the design's bordered circles are 28px PLUS a 2px border (content-box), so 32px outside */}
                  <div className={`rounded-full font-bold text-[13px] flex items-center justify-center
                    ${s.state === 'done' ? 'w-7 h-7 bg-teal-600 text-white'
                      : s.state === 'here' ? 'w-8 h-8 bg-white border-2 border-teal-600 text-teal-600'
                      : 'w-8 h-8 bg-white border-2 border-gray-300 text-gray-500'}`}>{s.n}</div>
                  <div className={`${s.state === 'here' ? 'font-bold' : 'font-semibold'} ${s.state === 'todo' ? 'text-gray-500' : ''}`}>{s.name}</div>
                  <div className="text-ds-12.5 text-gray-500">{s.hint}</div>
                </div>
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="flex gap-5 items-start">
          {/* About */}
          <div className={`${CARD} w-[300px] flex-none gap-5`}>
            <div className="text-[15px] font-bold">About</div>
            {(hasValue(lead.company) || sub) && (
              <div>
                <div className={LABEL}>Company</div>
                <div className="font-semibold break-words">{lead.company}</div>
                {sub && <div className="text-[13px] text-gray-500">{sub}</div>}
              </div>
            )}
            {hasAmount(lead.headcount) && (
              <div>
                <div className={LABEL}>Headcount</div>
                <div className="font-semibold">{Number(lead.headcount).toLocaleString('en-US')} employees</div>
              </div>
            )}
            {hasContact && (
              <div className="border-t border-gray-200 pt-[18px]">
                <div className={LABEL}>Contact</div>
                {hasValue(lead.name) && <div className="font-semibold break-words">{lead.name}</div>}
                {hasValue(lead.designation) && <div className="text-[13px] text-gray-500">{lead.designation}</div>}
                {hasValue(lead.phone) && <div className="text-[13px] mt-1.5"><a href={`tel:${lead.phone}`}>{lead.phone}</a></div>}
                {hasValue(lead.email) && <div className="text-[13px] break-all"><a href={`mailto:${lead.email}`}>{lead.email}</a></div>}
              </div>
            )}
            {(interested.length > 0 || scope) && (
              <div className="border-t border-gray-200 pt-[18px]">
                <div className={LABEL}>Interested in</div>
                {interested.length > 0 && (
                  <div className="flex gap-1.5 flex-wrap mt-1.5">
                    {known.map((m) => <span key={m} className="inline-block px-[9px] py-[3px] rounded-full text-xs font-semibold bg-chip-grey-bg text-chip-grey">{m}</span>)}
                    {custom.map((m) => (
                      <span key={m} title="Not a standard module"
                            className="inline-block px-[9px] py-[3px] rounded-full text-xs font-semibold bg-chip-grey-bg text-chip-grey">{m}</span>
                    ))}
                  </div>
                )}
                {scope && <div className="text-[13px] text-gray-500 mt-2 whitespace-pre-wrap break-words">Scope of customization: {scope}</div>}
              </div>
            )}
          </div>

          {/* Middle */}
          <div className="flex-1 min-w-0 flex flex-col gap-4">
            {next && (
              <div className={`rounded-3xl px-5 py-4 flex justify-between items-center gap-4 border
                ${next.overdue ? 'bg-[#FFF8F7] border-[#F3C7C2]' : 'bg-white border-gray-200'}`}>
                <div className="min-w-0">
                  <div className={`text-ds-12.5 font-semibold ${next.overdue ? 'text-chip-red' : 'text-gray-500'}`}>{followUpHeadline(next, today)}</div>
                  <div className="font-semibold text-[15px] break-words">{next.task.title}</div>
                  <div className="text-ds-12.5 text-gray-500">Due {formatShortDate(next.due)}</div>
                </div>
                <button type="button" className="btn-secondary flex-none min-h-10 px-3.5 text-[13px]" onClick={() => navigate(`/tasks/${next.id}`)}>Open task</button>
              </div>
            )}

            <div className={`${CARD} gap-4`}>
              <div className="flex justify-between items-center">
                <div className="text-[15px] font-bold">History</div>
                <div className="flex gap-4">
                  <button type="button" className={LINK} onClick={() => setDialogKind('Note')}>Add note</button>
                  {perms.canSchedule && <button type="button" className={LINK} onClick={() => setDialogKind('Call')}>Log follow-up</button>}
                </div>
              </div>
              <button type="button" onClick={() => setDialogKind('Note')}
                      className="border border-gray-300 rounded-[10px] px-4 py-3.5 text-gray-500 text-left bg-white">
                Write a note about this lead
              </button>
              <ErrorBoundary name="lead-history" compact title="The history could not be shown.">
                {pageRows.length > 0
                  ? <LeadTimeline rows={pageRows} highlightId={highlightId} />
                  : <p className="text-ds-13.5 text-gray-500">Nothing has happened with this lead yet.</p>}
              </ErrorBoundary>
            </div>
          </div>

          {/* Right */}
          <div className="w-[340px] flex-none flex flex-col gap-4">
            <div className={`${CARD} gap-3.5`}>
              <div className="flex justify-between items-center">
                <div className="text-[15px] font-bold">Offer</div>
                {perms.canEdit && <button type="button" className={LINK} onClick={() => navigate(`/leads/${lead.id}/edit`)}>Edit</button>}
              </div>
              {offer.length > 0 ? (
                <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
                  {offer.map(([k, v]) => <Field key={k} label={k}>{v}</Field>)}
                </div>
              ) : <div className="text-ds-13.5 text-gray-500">No offer details yet.</div>}
            </div>

            <div className={`${CARD} gap-3`}>
              <div className="text-[15px] font-bold">Proposal</div>
              {version || sent ? (
                <div className="flex justify-between">
                  <Field label="Version">{version || '—'}</Field>
                  <Field label="Sent">{sent || '—'}</Field>
                </div>
              ) : <div className="text-ds-13.5 text-gray-500">No proposal recorded yet.</div>}
              {perms.canEdit && (
                <button type="button" className={`${LINK} text-left`} onClick={() => navigate(`/leads/${lead.id}/edit`)}>Record a new version</button>
              )}
            </div>

            <LeadStatusCard current={status} canEdit={Boolean(perms.canEdit)} lostLine={lostLine}
                            onPick={(k, extra) => setLeadStatus(lead.id, k, extra)} />
          </div>
        </div>
      </DetailPage>

      {dialogKind && (
        <AddActivityDialog
          initialKind={dialogKind}
          canFollowUp={Boolean(perms.canSchedule)}
          onSave={actions.saveActivity}
          onClose={(entryId) => { setDialogKind(null); flash(entryId) }}
        />
      )}

      <EmailComposer open={composerOpen} onClose={() => setComposerOpen(false)} record={lead} relatedType="lead" />

      <MeetingFormModal />
      <TaskFormModal />
    </>
  )
}

export default LeadRecordPage
