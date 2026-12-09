// ─── ClientFormPage (step115b Batch 4) ───────────────────────────────────────────────────────────────────
// /clients/new and /clients/:id/edit as a FULL PAGE (design-reference/client-form.html). It replaces ClientFormModal.
// The save logic is the modal's, unchanged:
//   NEW   create_client_with_terms (client + terms + contacts + commitments + reminders in ONE transaction).
//   EDIT  the client fields only (company, manager, contract dates and term, modules, notes); terms are edited from the client page.
// REQUIRED: company name, assigned manager, signing date, contract start, term (no default), contract end, modules; for NEW also
// headcount and pricing. The end date follows start + term minus one day until it is edited by hand (lib/clientCore.js).
// Errors show NEXT TO their field (red text + red border) once the field was left or Create was pressed.
// Enter in a single-line input does not submit; Ctrl/Cmd+Enter does. Cancel returns to where the person came from.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useClient, useUpdateClient } from '../hooks/useClients.js'
import { useCreateClientWithTerms } from '../hooks/useCommercialTerms.js'
import { useAssignableMembers } from '../hooks/useTeam.js'
import { useReturnTo } from '../hooks/useReturnTo.js'
import { FormError, FormField } from '../components/ui/FormKit.jsx'
import { LoadingCard, NotFoundCard, ErrorCard } from '../components/ui/StateCards.jsx'
import { CompanyCard, AccountCard, ContractCard } from '../components/clients/ClientCoreFields.jsx'
import { TermsCards, TotalsCard, ExtrasEditor } from '../components/clients/TermsFormFields.jsx'
import { ClientDraftLists } from '../components/clients/ClientDraftLists.jsx'
import { FormCard } from '../components/clients/FormParts.jsx'
import { useOrgModules } from '../hooks/useOrgModules.js'
import { todayLocal } from '../lib/dates.js'
import { computeTerms, buildTermsReminders } from '../lib/commercialTerms.js'
import { emptyTermsForm, termsCalcInput, termsFormProblems } from '../lib/termsForm.js'
import { termsFieldErrors } from '../lib/termsFieldErrors.js'
import { emptyCore, coreFromClient, coreProblems, coreRpc, coreUpdate, termMonthsOf } from '../lib/clientCore.js'
import { useConfirm } from '../hooks/useConfirm.js'
import { UNSAVED_CHANGES } from '../lib/confirmCore.js'

function Crumb({ name }) {
  return (
    <div className="text-[13px] text-gray-500">
      <Link to="/clients" className="font-semibold text-teal-700">Clients</Link> / {name}
    </div>
  )
}

export function ClientFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const goBack = useReturnTo('/clients')
  const { data: client, isLoading, isError, error, refetch } = useClient(id)

  if (!id) return <ClientFormBody key="new" />
  if (isError && error?.isNotFound) {
    return (
      <div className="flex flex-col gap-4"><Crumb name="Edit client" />
        <NotFoundCard title="This client was not found" actionLabel="Back to clients" onAction={() => navigate('/clients')} /></div>
    )
  }
  if (isError) return <div className="flex flex-col gap-4"><Crumb name="Edit client" /><ErrorCard title="We could not load this client" onRetry={() => refetch()} /></div>
  if (isLoading || !client) return <div className="flex flex-col gap-4"><Crumb name="Edit client" /><LoadingCard /></div>
  return <ClientFormBody key={client.id} client={client} goBack={goBack} />
}

function ClientFormBody({ client = null, goBack: goBackProp }) {
  const navigate = useNavigate()
  const ask = useConfirm()
  const fallbackBack = useReturnTo('/clients')
  const goBack = goBackProp || fallbackBack
  const isEdit = Boolean(client)
  const createM = useCreateClientWithTerms()
  const updateM = useUpdateClient()
  const { members } = useAssignableMembers()
  const { splitModules } = useOrgModules()
  const today = todayLocal()

  const [core, setCore] = useState(() => (isEdit ? coreFromClient(client, splitModules) : emptyCore()))
  const [form, setForm] = useState(emptyTermsForm)
  const [contacts, setContacts] = useState([])
  const [commitments, setCommitments] = useState([])
  const [submitError, setSubmitError] = useState('')
  const [tried, setTried] = useState(0)          // how many times Create / Save was pressed
  const initial = useRef(null)
  const inFlight = useRef(false)
  const formRef = useRef(null)
  if (initial.current === null) initial.current = JSON.stringify({ c: core, f: form, a: [], b: [] })

  const dirty = JSON.stringify({ c: core, f: form, a: contacts, b: commitments }) !== initial.current
  const isPending = createM.isPending || updateM.isPending

  const contract = { startDate: core.startDate, termMonths: termMonthsOf(core), endDate: core.endDate }
  const calc = useMemo(() => computeTerms(termsCalcInput(form, contract, today)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, core.startDate, core.termChoice, core.termCustom, today])
  const coreErrors = coreProblems(core)
  const termMessages = isEdit ? [] : [...calc.errors, ...termsFormProblems(form), ...(!calc.ok && calc.warnings[0] ? [calc.warnings[0]] : [])]
  const { byField: termErrors, general } = termsFieldErrors(termMessages)
  // The same gate as the modal had: the first core problem, else the first terms/calculator problem.
  const blocked = Object.values(coreErrors)[0] || termMessages[0] || ''
  const submitTried = tried > 0

  // After a blocked press, bring the first field with an error into view.
  useEffect(() => {
    if (!tried) return undefined
    const t = setTimeout(() => {
      const el = formRef.current?.querySelector('[aria-invalid="true"]')
      if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); (el.matches('input,select,textarea,button') ? el : el.querySelector('input,select,button'))?.focus({ preventScroll: true }) }
    }, 30)
    return () => clearTimeout(t)
  }, [tried])

  const cancel = async () => {
    if (dirty && !(await ask(UNSAVED_CHANGES))) return
    goBack()
  }

  const handleSubmit = (e) => {
    e?.preventDefault?.()
    if (inFlight.current || isPending) return
    setSubmitError('')
    if (blocked) { setTried((n) => n + 1); return }
    inFlight.current = true
    const opts = {
      onError: (err) => { inFlight.current = false; setSubmitError(err?.message ?? 'Could not save the client.') },
    }
    if (isEdit) {
      updateM.mutate({ id: client.id, ...coreUpdate(core, members) }, { ...opts, onSuccess: () => goBack() })
      return
    }
    createM.mutate({
      client: coreRpc(core), form, contract,
      contacts: contacts.filter((c) => c.name.trim()),
      commitments: commitments.filter((c) => c.text.trim()).map((c) => ({ text: c.text, due_date: c.due_date || null })),
      reminders: buildTermsReminders({
        clientName: core.name.trim(), startDate: core.startDate, lockMonths: form.lockMonths, increasePercent: form.increasePercent,
        toBeAgreed: form.priceStepToBeAgreed, contractEnd: core.endDate, today,
      }),
    }, {
      ...opts,
      onSuccess: (res) => {
        const newId = res?.client_id
        navigate(typeof newId === 'string' && newId ? `/clients/${newId}` : '/clients', { replace: true })
      },
    })
  }

  // Enter in a single-line input must not submit by accident; Ctrl/Cmd+Enter does.
  const onKeyDown = (e) => {
    if (e.key !== 'Enter') return
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); handleSubmit(); return }
    if (e.target.tagName === 'INPUT') e.preventDefault()
  }

  const title = isEdit ? 'Edit client' : 'New client'
  const submitLabel = isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Create client'
  const buttons = (
    <div className="flex gap-2.5">
      <button type="button" onClick={cancel} disabled={isPending} className="btn-secondary">Cancel</button>
      <button type="submit" disabled={isPending} className="btn-primary px-[18px]">{submitLabel}</button>
    </div>
  )

  const headcountField = isEdit ? null : (
    <FormField label="Headcount" required error={termErrors.headcount} submitTried={submitTried}>
      <input className="input-base tabular-nums" inputMode="numeric" value={form.headcount}
             onChange={(e) => setForm((f) => ({ ...f, headcount: e.target.value.replace(/[^\d]/g, '') }))} />
    </FormField>
  )

  return (
    <form ref={formRef} noValidate onSubmit={handleSubmit} onKeyDown={onKeyDown} className="flex flex-col gap-4">
      <Crumb name={title} />
      <div className="flex justify-between items-center">
        <h1 className="m-0 text-2xl font-bold">{title}</h1>
        {buttons}
      </div>
      {submitError && <FormError>{submitError}</FormError>}

      <CompanyCard core={core} setCore={setCore} errors={coreErrors} submitTried={submitTried} />
      <AccountCard core={core} setCore={setCore} errors={coreErrors} submitTried={submitTried} headcount={headcountField} />
      <ContractCard core={core} setCore={setCore} errors={coreErrors} submitTried={submitTried} />

      {!isEdit && (
        <>
          <TermsCards form={form} setForm={setForm} errors={termErrors} submitTried={submitTried} />
          <TotalsCard calc={calc} contract={contract} form={form} />
          <ClientDraftLists contacts={contacts} setContacts={setContacts} commitments={commitments} setCommitments={setCommitments} />
          <p className="text-ds-12.5 text-gray-500 -mt-2">Add documents on the client page after saving.</p>
        </>
      )}

      <FormCard title={isEdit ? 'Notes' : 'Extras and notes'} optional={!isEdit}>
        {!isEdit && (
          <>
            <div className="text-gray-500">Informational items, not in any total.</div>
            <ExtrasEditor form={form} setForm={setForm} />
          </>
        )}
        <FormField label="Notes">
          <textarea className="input-base min-h-20 resize-y" rows={3} placeholder="Internal notes" value={core.notes}
                    onChange={(e) => setCore((c) => ({ ...c, notes: e.target.value }))} />
        </FormField>
      </FormCard>

      {general.length > 0 && submitTried && <FormError>{general[0]}</FormError>}
      <div className="flex justify-end items-center gap-2.5 pt-3.5 pb-1.5">{buttons}</div>
    </form>
  )
}

export default ClientFormPage
