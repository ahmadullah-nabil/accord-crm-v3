// ─── Offboard / Reactivate dialogs, the Offboarded banner and the renewal note (step117b) ────────────────────
// design-reference/offboard-dialog.html and clients-ending-soon.html. The database does the work (migration 058, one transaction
// each: offboard_client / reactivate_client). This file only collects the answers and shows the result.
//   OffboardDialog     Date they left, Recorded by, Reason (fixed list), Note (required when the reason is Other)
//   ReactivateDialog   Contract start, Term, Contract end (calculated, read only), Note
//   OffboardedBanner   reason, date, who, note, Reactivate button, "editing is off until reactivated"
//   RenewalNote        amber "Contract ended on <date>, renewal not recorded" + Record renewal
import React, { useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { DateField } from '../ui/DateField.jsx'
import { FormField, FormError } from '../ui/FormKit.jsx'
import { PillRadio, SelectInput } from './FormParts.jsx'
import { useAuthStore } from '../../stores/authStore.js'
import { useOffboardClient, useReactivateClient } from '../../hooks/useClientOffboarding.js'
import { todayLocal } from '../../lib/dates.js'
import { contractEndDate, formatDate } from '../../lib/commercialTerms.js'
import { OFFBOARD_REASONS, NOTE_REQUIRED_REASON, offboardProblems } from '../../lib/clientOffboarding.js'
import { termMonthsOf } from '../../lib/clientCore.js'

const AREA = 'input-base resize-none py-2.5 min-h-[80px] leading-snug'

export function OffboardDialog({ client, onClose }) {
  const user = useAuthStore((s) => s.user)
  const today = todayLocal()
  const mut = useOffboardClient()
  const [reason, setReason] = useState('')
  const [leftOn, setLeftOn] = useState(today)
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const [error, setError] = useState('')
  const problems = offboardProblems({ reason, leftOn, note, today })

  const submit = (e) => {
    e?.preventDefault()
    if (mut.isPending) return
    if (problems.length) { setTried(true); return }
    setError('')
    mut.mutate({ clientId: client.id, reason, leftOn, note: note.trim() }, {
      onSuccess: () => onClose?.(true),
      onError: (err) => setError(err?.message ?? 'Could not offboard the client.'),
    })
  }
  const noteRequired = reason === NOTE_REQUIRED_REASON

  return (
    <Modal open onClose={mut.isPending ? undefined : () => onClose?.(false)} size="form"
      title={`Offboard ${client.name || 'this client'}`}
      subtitle="Use this when a client leaves. Delete is only for clients added by mistake."
      footer={<>
        <button type="button" className="btn-secondary" onClick={() => onClose?.(false)} disabled={mut.isPending}>Cancel</button>
        <button type="submit" form="offboard-form" disabled={mut.isPending}
                className="inline-flex items-center justify-center px-[18px] min-h-11 rounded-xl text-white font-semibold text-sm bg-chip-red hover:bg-[#8F1C12] disabled:opacity-50">
          {mut.isPending ? 'Offboarding…' : 'Offboard client'}
        </button>
      </>}>
      <form id="offboard-form" noValidate onSubmit={submit} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          <div className="flex flex-col gap-4">
            {error && <FormError>{error}</FormError>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Date they left" required submitTried={tried}
                         error={tried && !leftOn ? 'Enter the date the client left.' : (tried && leftOn > today ? 'The date cannot be after today.' : '')}
                         hint="The date it actually ended. It can be earlier than today.">
                <DateField value={leftOn} max={today} onChange={(e) => setLeftOn(e.target.value)} />
              </FormField>
              <FormField label="Recorded by" hint={`Today, ${formatDate(today)}`}>
                <div className="input-base flex items-center text-gray-700" aria-readonly="true">{user?.name || '—'}</div>
              </FormField>
            </div>
            <FormField label="Reason" required submitTried={tried} error={tried && !reason ? 'Choose why the client left.' : ''}>
              <PillRadio label="Reason for leaving" options={OFFBOARD_REASONS.map((r) => [r, r])} value={reason} onChange={setReason} />
            </FormField>
            <FormField label={<>Note{!noteRequired && <span className="font-normal text-gray-500"> optional</span>}</>} required={noteRequired} submitTried={tried}
                       error={tried && noteRequired && !note.trim() ? 'Say what the other reason was.' : ''}
                       hint={noteRequired ? 'Required for Other.' : undefined}>
              <textarea className={AREA} rows={3} value={note} onChange={(e) => setNote(e.target.value)}
                        placeholder="Anything worth remembering, for example who they moved to" aria-label="Note" />
            </FormField>
            <div className="bg-gray-50 rounded-[10px] p-3.5 text-ds-13.5 flex flex-col gap-1">
              <b>What happens</b>
              <div>The client moves to the Offboarded tab. Its history, terms, contacts and documents stay.</div>
              <div>Open reminders and tasks for this client are closed with the note &ldquo;client offboarded&rdquo;.</div>
              <div>You can reactivate it later.</div>
            </div>
          </div>
        </ModalBody>
      </form>
    </Modal>
  )
}

export function ReactivateDialog({ client, onClose }) {
  const mut = useReactivateClient()
  const [start, setStart] = useState('')
  const [termChoice, setTermChoice] = useState('')
  const [termCustom, setTermCustom] = useState('')
  const [note, setNote] = useState('')
  const [tried, setTried] = useState(false)
  const [error, setError] = useState('')
  const months = termMonthsOf({ termChoice, termCustom })
  const end = start && months ? contractEndDate(start, months) : ''

  const problems = [!start && 'start', !months && 'term'].filter(Boolean)
  const submit = (e) => {
    e?.preventDefault()
    if (mut.isPending) return
    if (problems.length) { setTried(true); return }
    setError('')
    mut.mutate({ clientId: client.id, contractStart: start, term: months, note: note.trim() }, {
      onSuccess: () => onClose?.(true),
      onError: (err) => setError(err?.message ?? 'Could not reactivate the client.'),
    })
  }

  return (
    <Modal open onClose={mut.isPending ? undefined : () => onClose?.(false)} size="form"
      title={`Reactivate ${client.name || 'this client'}`}
      footer={<>
        <button type="button" className="btn-secondary" onClick={() => onClose?.(false)} disabled={mut.isPending}>Cancel</button>
        <button type="submit" form="reactivate-form" className="btn-primary px-[18px]" disabled={mut.isPending}>
          {mut.isPending ? 'Reactivating…' : 'Reactivate client'}
        </button>
      </>}>
      <form id="reactivate-form" noValidate onSubmit={submit} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          <div className="flex flex-col gap-4">
            {error && <FormError>{error}</FormError>}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField label="Contract start" required submitTried={tried} error={tried && !start ? 'Enter the new contract start date.' : ''}>
                <DateField value={start} onChange={(e) => setStart(e.target.value)} />
              </FormField>
              <FormField label="Term" required submitTried={tried} error={tried && !months ? (termChoice === 'custom' ? 'Enter the term in months (1 to 120).' : 'Choose the contract term.') : ''}>
                <div className="w-full flex flex-col gap-2">
                  <SelectInput id="reactivate-term" value={termChoice} onChange={(e) => setTermChoice(e.target.value)}>
                    <option value="">Choose a term</option>
                    <option value="12">12 months</option><option value="24">24 months</option><option value="36">36 months</option>
                    <option value="custom">Custom…</option>
                  </SelectInput>
                  {termChoice === 'custom' && (
                    <input className="input-base tabular-nums" inputMode="numeric" placeholder="Months" aria-label="Custom term in months"
                           value={termCustom} onChange={(e) => setTermCustom(e.target.value.replace(/[^\d]/g, ''))} />
                  )}
                </div>
              </FormField>
              <FormField label="Contract end" hint="Start + term, minus one day.">
                <div className="input-base flex items-center text-gray-700" aria-readonly="true" data-testid="reactivate-end">
                  {end ? formatDate(end) : 'Calculated'}
                </div>
              </FormField>
            </div>
            <FormField label={<>Note <span className="font-normal text-gray-500">optional</span></>}>
              <textarea className={AREA} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why they came back" aria-label="Note" />
            </FormField>
            <div className="text-ds-12.5 text-gray-500">
              The offboarding stays in the history. Reminders restart from the new contract dates. The last commercial terms are carried
              over as a new version from the new start; the one-time charge is not repeated.
            </div>
          </div>
        </ModalBody>
      </form>
    </Modal>
  )
}

export function OffboardedBanner({ client, offboarding, canReactivate, onReactivate }) {
  return (
    <section aria-label="Offboarded" className="bg-white border border-gray-200 rounded-3xl p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-2 items-center flex-wrap">
          <span className="badge leading-[1.45] bg-chip-grey-bg text-chip-grey">Offboarded</span>
          {offboarding?.reason && <span className="badge leading-[1.45] bg-chip-amber-bg text-chip-amber">{offboarding.reason}</span>}
        </div>
        {canReactivate && <button type="button" className="btn-secondary" onClick={onReactivate}>Reactivate</button>}
      </div>
      {offboarding ? (
        <div className="bg-gray-50 rounded-[10px] px-3.5 py-3 text-ds-13.5">
          Left on <b>{formatDate(offboarding.leftOn)}</b>.{' '}
          Recorded by {offboarding.by || 'a team member'} on {formatDate(String(offboarding.createdAt).slice(0, 10))}.
          {offboarding.note && <div className="text-gray-500 mt-0.5">{offboarding.note}</div>}
        </div>
      ) : (
        <div className="bg-gray-50 rounded-[10px] px-3.5 py-3 text-ds-13.5 text-gray-500">{client.name || 'This client'} is offboarded.</div>
      )}
      <div className="text-ds-12.5 text-gray-500">
        Everything below stays visible: terms, contacts, commitments, documents and history. Editing is turned off until it is reactivated.
      </div>
    </section>
  )
}

export function RenewalNote({ endDate, canRecord, onRecord }) {
  return (
    <div role="status" className="flex items-center justify-between gap-3 flex-wrap rounded-[10px] border border-[#F0D9A8] bg-[#FFF8EC] px-4 py-3 text-ds-13.5 text-gray-900">
      <p><strong>Contract ended on {formatDate(endDate)}, renewal not recorded.</strong> The client stays Active until you record the renewal or offboard it.</p>
      {canRecord && <button type="button" onClick={onRecord} className="btn-primary whitespace-nowrap">Record renewal</button>}
    </div>
  )
}

