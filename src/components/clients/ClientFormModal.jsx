// ─── ClientFormModal (step086, rebuilt step114) ──────────────────────────────
//
// ADD client (manual, no lead involved): the same required client fields and the same
// commercial-terms section as the convert dialog, nothing prefilled, plus optional
// contacts and commitments. Saving calls create_client_with_terms: client + terms +
// contacts + commitments + reminders in ONE transaction (a failure leaves nothing behind).
//
// EDIT client: the client fields only (company, assigned manager, contract dates and term,
// modules, notes). Terms are edited from the client page ("Edit terms").
//
// REQUIRED to save: company name, assigned manager, signing date, contract start date, term
// (no default), contract end date, modules; for Add also headcount and pricing.
// Removed: client group, visit, registered PF/GF, fund management, signing ceremony,
// payment status and the opportunity link. The old columns stay in the database.
//
// Keyboard: Enter in a single-line input does NOT submit; Ctrl/Cmd+Enter does; Esc / X / backdrop
// ask before discarding only if something changed.

import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useClientsStore } from '../../stores/clientsStore.js'
import { useClients, useUpdateClient } from '../../hooks/useClients.js'
import { useCreateClientWithTerms } from '../../hooks/useCommercialTerms.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError, BlockedHint } from '../ui/FormKit.jsx'
import { TermsFormFields } from './TermsFormFields.jsx'
import { ClientCoreFields } from './ClientCoreFields.jsx'
import { ClientDraftLists } from './ClientDraftLists.jsx'
import { todayLocal } from '../../lib/dates.js'
import { computeTerms, buildTermsReminders } from '../../lib/commercialTerms.js'
import { emptyTermsForm, termsCalcInput, termsFormProblems } from '../../lib/termsForm.js'
import { emptyCore, coreFromClient, coreProblems, coreRpc, coreUpdate, termMonthsOf } from '../../lib/clientCore.js'

export function ClientFormModal() {
  const { addModalOpen, editModalOpen, closeAddModal, closeEditModal, selectedClientId } = useClientsStore()
  const navigate = useNavigate()
  const { data: all = [] } = useClients()
  const createM = useCreateClientWithTerms()
  const updateM = useUpdateClient()
  const { members } = useAssignableMembers()
  const { splitModules } = useOrgModules()
  const today = todayLocal()

  const isOpen = addModalOpen || editModalOpen
  const isEdit = editModalOpen
  const existing = isEdit ? all.find((c) => c.id === selectedClientId) ?? null : null

  const [core, setCore] = useState(emptyCore)
  const [form, setForm] = useState(emptyTermsForm)
  const [contacts, setContacts] = useState([])
  const [commitments, setCommitments] = useState([])
  const [submitError, setSubmitError] = useState('')
  const initial = useRef('')
  const inFlight = useRef(false)

  useEffect(() => {
    if (!isOpen) return
    const c = isEdit && existing ? coreFromClient(existing, splitModules) : emptyCore()
    setCore(c); setForm(emptyTermsForm()); setContacts([]); setCommitments([])
    initial.current = JSON.stringify({ c, f: emptyTermsForm(), a: [], b: [] })
    inFlight.current = false
    setSubmitError('')
    createM.reset(); updateM.reset()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, existing?.id])

  const dirty = JSON.stringify({ c: core, f: form, a: contacts, b: commitments }) !== initial.current
  const close = () => { isEdit ? closeEditModal() : closeAddModal() }
  const requestClose = () => {
    if (dirty && !window.confirm('Discard your changes?')) return
    close()
  }
  const isPending = createM.isPending || updateM.isPending

  const contract = { startDate: core.startDate, termMonths: termMonthsOf(core), endDate: core.endDate }
  const calc = useMemo(() => computeTerms(termsCalcInput(form, contract, today)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, core.startDate, core.termChoice, core.termCustom, today])
  const coreErrors = coreProblems(core)
  const blocked = Object.values(coreErrors)[0]
    || (isEdit ? '' : (calc.errors[0] || termsFormProblems(form)[0] || (!calc.ok ? calc.warnings[0] : '')))
    || ''

  const handleSubmit = (e) => {
    e?.preventDefault?.()
    if (inFlight.current || isPending) return
    setSubmitError('')
    if (blocked) { document.getElementById('client-name')?.focus(); return }
    inFlight.current = true
    const opts = {
      onError: (err) => { inFlight.current = false; setSubmitError(err?.message ?? 'Could not save the client.') },
    }
    if (isEdit && existing) {
      updateM.mutate({ id: existing.id, ...coreUpdate(core, members) }, { ...opts, onSuccess: close })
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
        const id = res?.client_id
        close()
        if (typeof id === 'string' && id) navigate(`/clients/${id}`)
      },
    })
  }

  // Enter in a single-line input must not submit by accident; Ctrl/Cmd+Enter does.
  const onKeyDown = (e) => {
    if (e.key !== 'Enter') return
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); handleSubmit(); return }
    if (e.target.tagName === 'INPUT') e.preventDefault()
  }

  return (
    <Modal
      open={isOpen}
      onClose={requestClose}
      title={isEdit ? 'Edit client' : 'Add client'}
      size="lg"
      footer={
        <>
          <button type="button" onClick={requestClose} disabled={isPending} className="btn-secondary mr-auto">Cancel</button>
          <BlockedHint reason={blocked} />
          <button type="submit" form="client-form" className="btn-primary" disabled={isPending || Boolean(blocked)} title={blocked || undefined}>
            {isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Create client'}
          </button>
        </>
      }
    >
      <form id="client-form" noValidate onSubmit={handleSubmit} onKeyDown={onKeyDown} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          {submitError && <div className="mb-3"><FormError>{submitError}</FormError></div>}
          <ClientCoreFields core={core} setCore={setCore} errors={coreErrors} />
          {!isEdit && (
            <>
              <TermsFormFields form={form} setForm={setForm} calc={calc} contract={contract} />
              <ClientDraftLists contacts={contacts} setContacts={setContacts} commitments={commitments} setCommitments={setCommitments} />
            </>
          )}
        </ModalBody>
      </form>
    </Modal>
  )
}

export default ClientFormModal
