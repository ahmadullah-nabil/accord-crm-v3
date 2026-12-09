// ─── Client terms tabs (step109, redrawn in step115b Batch 3) ────────────────
// The "Terms" and "Billing" tabs of the client page (design-reference/client-detail.html):
//   Terms   Commercial terms grid · Totals (Without VAT / VAT / With VAT) · Invoice schedule
//           (+ Apply price increase, Copy client message, terms history: real functions that stay)
//   Billing the payment details and the derived billing schedule (next 12 cycles, NOT invoices)
// `useClientTermsView` is the one place the terms, the price-review state and the calculator are worked out;
// the page header cards read it too, so the cards and the tabs can never disagree.
import React, { useMemo, useState } from 'react'
import { useConfirm } from '../../hooks/useConfirm.js'
import { useClientTerms, useTermsHistory, useApplyPriceIncrease } from '../../hooks/useCommercialTerms.js'
import { useAuthStore } from '../../stores/authStore.js'
import { termsFormFromTerms, termsCalcInput } from '../../lib/termsForm.js'
import { todayLocal } from '../../lib/dates.js'
import {
  taka, increasedPrice, billingSchedule, reviewState, pickTier, clientMessage, cycleAmount, isAmc, computeTerms,
} from '../../lib/commercialTerms.js'
import { termsCells, totalsRows, invoiceRows, num0, everyText, formatDate } from '../../lib/clientDetailView.js'
import { useHeadcountMonths } from '../../hooks/useHeadcountMonths.js'
import { HeadcountCard } from './HeadcountCard.jsx'
import { headcountForMonth, currentMonth } from '../../lib/headcount.js'

const ACTION_LABEL = { created: 'Terms created', edited: 'Terms edited', price_increase_applied: 'Price increase applied' }
const LINK = 'text-[13px] font-semibold text-teal-600 hover:text-[#095A4D] underline'

export function useClientTermsView(client) {
  const { data: terms, isLoading, isError, error: loadError, refetch } = useClientTerms(client.id)
  const { data: historyRaw } = useTermsHistory(client.id)
  const history = Array.isArray(historyRaw) ? historyRaw : []
  // step117a: per-employee terms bill rate x the headcount of each month (the last known entry carries forward).
  const { data: hcEntries = [] } = useHeadcountMonths(client.id)
  const today = todayLocal()

  const view = useMemo(() => {
    if (!terms || !Array.isArray(terms.tiers)) return null
    const per = isAmc(terms.recurringType) ? '/yr' : '/mo'
    const after = increasedPrice(terms.selectedPrice, terms.increasePercent)
    return {
      per, after, tier: pickTier(terms.tiers, terms.headcount),
      review: reviewState(terms.priceReviewDate, today),
      cycleNow: cycleAmount(terms.recurringType, terms.selectedPrice, terms.billingFrequencyMonths),
      cycleAfter: cycleAmount(terms.recurringType, after, terms.billingFrequencyMonths),
      schedule: billingSchedule(terms, 12),
    }
  }, [terms, today])

  // step114: the VAT figures, from the client's own contract term and dates (single source).
  const contract = { startDate: client.contractStartDate || terms?.startDate || '', termMonths: client.termMonths ?? null }
  const calc = useMemo(() => {
    if (!terms || !Array.isArray(terms.tiers) || !contract.termMonths) return null
    const hcFor = hcEntries.length ? (m) => headcountForMonth(hcEntries, m, client.headcount ?? terms.headcount) : undefined
    return computeTerms(termsCalcInput(termsFormFromTerms(terms), contract, today, hcFor))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terms, contract.startDate, contract.termMonths, today, hcEntries, client.headcount])

  const headcountNow = headcountForMonth(hcEntries, currentMonth(), client.headcount ?? terms?.headcount)
  return { terms, isLoading, isError, loadError, refetch, history, view, calc, today, headcountNow }
}

function Title({ children, right = null }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <div className="text-base font-bold text-gray-900">{children}</div>
      {right}
    </div>
  )
}

function NoTerms({ canEdit, onEditTerms }) {
  return (
    <div className="flex flex-col gap-3.5">
      <Title>Commercial terms</Title>
      <p className="text-gray-500 text-ds-13.5">No commercial terms yet.{canEdit ? ' Use “Add terms” to set the price tiers, lock and billing.' : ''}</p>
      {canEdit && <div><button type="button" className="btn-primary" onClick={onEditTerms}>Add terms</button></div>}
    </div>
  )
}

function LoadState({ tv }) {
  if (tv.isLoading) return <div className="h-4 w-40 bg-gray-100 rounded-md animate-pulse" aria-busy="true" />
  return (
    <div role="alert" className="flex flex-col gap-2">
      <p className="text-chip-red text-ds-13.5">Could not load the commercial terms: {tv.loadError?.message ?? 'unknown error'}</p>
      <div><button type="button" className="btn-secondary" onClick={() => tv.refetch()}>Retry</button></div>
    </div>
  )
}

export function TermsTab({ client, canEdit, tv, onEditTerms }) {
  const user = useAuthStore((s) => s.user)
  const apply = useApplyPriceIncrease()
  const ask = useConfirm()
  const [msg, setMsg] = useState(null)          // editable draft
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [showAll, setShowAll] = useState(false)
  const { terms, view, calc, history } = tv

  if (tv.isLoading || tv.isError) return <LoadState tv={tv} />
  if (!terms || !view) return <NoTerms canEdit={canEdit} onEditTerms={onEditTerms} />

  const isAdmin = user?.role === 'Admin'
  const canApply = Boolean(canEdit && (view.review.days <= 0 || isAdmin))
  const onApply = async () => {
    if (!(await ask({ tone: 'normal', title: `Apply the +${terms.increasePercent}% increase now?`, body: `The recurring price becomes ${taka(view.after)}${view.per}.`, confirmLabel: 'Apply increase' }))) return
    setError('')
    apply.mutate(client.id, { onError: (e) => setError(e?.message ?? 'Could not apply the increase.') })
  }
  const openMessage = () => setMsg(clientMessage({
    clientName: client.name || 'Client', companyName: client.name, reviewDate: terms.priceReviewDate,
    newPrice: view.after, recurringType: terms.recurringType,
  }))
  const copy = async () => {
    try { await navigator.clipboard.writeText(msg); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { /* clipboard blocked */ }
  }

  const totals = totalsRows({ calc, termMonths: client.termMonths })
  const invoices = invoiceRows(calc)
  const shown = showAll ? invoices : invoices.slice(0, 4)

  return (
    <div className="flex flex-col gap-[26px]">
      <div className="flex flex-col gap-3.5">
        <Title>Commercial terms</Title>
        {error && <p className="text-xs text-chip-red" role="alert">{error}</p>}
        <div className="grid grid-cols-2 gap-x-7 gap-y-4">
          {termsCells(terms, { headcountNow: tv.headcountNow }).map((c) => (
            <div key={c.label}>
              <div className="text-ds-12.5 text-gray-500">{c.label}</div>
              <div className="font-semibold">{c.value}</div>
            </div>
          ))}
        </div>
      </div>

      <HeadcountCard client={client} terms={terms} canEdit={canEdit} />

      {msg !== null && (
        <div>
          <label className="label-base">Message to the client (edit before copying — nothing is sent)</label>
          <textarea className="input-base font-mono text-xs" rows={8} value={msg} onChange={(e) => setMsg(e.target.value)} />
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn-primary min-h-9" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
            <button type="button" className="btn-secondary min-h-9" onClick={() => setMsg(null)}>Close</button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <Title>Totals (BDT)</Title>
        {totals.length > 0 ? (
          <div className="border border-gray-200 rounded-[10px] overflow-hidden text-ds-13.5">
            <div className="grid grid-cols-[1.7fr_1fr_1fr_1fr] px-4 py-2.5 bg-gray-50 text-gray-500 font-semibold text-ds-12.5">
              <div /><div className="text-right">Without VAT</div><div className="text-right">VAT</div><div className="text-right">With VAT</div>
            </div>
            {totals.map((r) => (
              <div key={r.label} className={`grid grid-cols-[1.7fr_1fr_1fr_1fr] px-4 py-3 border-t border-gray-200 ${r.strong ? 'bg-[#F7FBFA] font-bold' : ''}`}>
                <div>{r.label}</div><div className="text-right">{r.net}</div><div className="text-right">{r.vat}</div><div className="text-right">{r.gross}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-ds-12.5 text-gray-500">Set the contract term and dates on the client (Edit client) to see the VAT totals.</p>
        )}
        {calc?.notes.map((n) => <p key={n} className="text-ds-12.5 text-gray-500">{n}</p>)}
        {calc?.warnings.map((w) => <p key={w} role="alert" className="text-ds-12.5 text-chip-amber">{w}</p>)}
      </div>

      {invoices.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <Title right={<span className="text-ds-12.5 text-gray-500 font-normal">{invoices.length} invoices in total</span>}>Invoice schedule</Title>
          <div className="border border-gray-200 rounded-[10px] overflow-hidden text-ds-13.5 [&_.badge]:!inline">
            {shown.map((r, i) => (
              <div key={r.key} className={`grid grid-cols-[1fr_1.3fr_1fr_1fr] px-4 py-3 items-center ${i ? 'border-t border-gray-200' : ''}`}>
                <div className="font-semibold">{r.date}</div>
                <div className="text-gray-500">{r.covers}</div>
                <div className="text-right">{r.amount}</div>
                <div className="text-right">
                  <span className={`badge ${r.state === 'Invoiced' ? 'bg-chip-green-bg text-chip-green' : 'bg-chip-grey-bg text-chip-grey'}`}>{r.state}</span>
                </div>
              </div>
            ))}
          </div>
          {invoices.length > 4 && (
            <div>
              <button type="button" className={LINK} onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Show fewer invoices' : `Show the other ${invoices.length - 4} invoices`}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex gap-4">
        {canApply && <button type="button" className={LINK} onClick={onApply} disabled={apply.isPending}>{apply.isPending ? 'Applying…' : 'Apply price increase'}</button>}
        <button type="button" className={LINK} onClick={openMessage}>Copy client message</button>
      </div>

      {history.length > 0 && (
        <details className="text-ds-13.5">
          <summary className="cursor-pointer text-gray-600">Terms history ({history.length})</summary>
          <ul className="mt-1 space-y-1 text-xs text-gray-600">
            {history.map((h) => (
              <li key={h.id}>
                <span className="text-gray-900">{ACTION_LABEL[h.action] ?? h.action}</span> · {h.actor || 'someone'} · {formatDate(String(h.createdAt).slice(0, 10))}
                {h.newValues && <> · {taka(h.newValues.selected_price)}{h.newValues.recurring_type === 'amc' ? '/yr' : '/mo'}, lock {h.newValues.lock_months} mo, +{h.newValues.increase_percent}%</>}
                {h.oldValues && <> (was {taka(h.oldValues.selected_price)}, lock {h.oldValues.lock_months} mo, +{h.oldValues.increase_percent}%)</>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

export function BillingTab({ canEdit, tv, onEditTerms }) {
  const { terms, view } = tv
  const [showAll, setShowAll] = useState(false)
  if (tv.isLoading || tv.isError) return <LoadState tv={tv} />
  if (!terms || !view) return <NoTerms canEdit={canEdit} onEditTerms={onEditTerms} />
  const timing = terms.billingTiming === 'advance' ? ' in advance' : terms.billingTiming === 'arrears' ? ' in arrears' : ''
  const cells = [
    ['Billing frequency', `${everyText(terms.billingFrequencyMonths).replace(/^./, (c) => c.toUpperCase())}${timing}`],
    ['Payment due', `Within ${terms.paymentDueDays} days`],
    ['Per cycle', `${taka(view.cycleNow)} → ${taka(view.cycleAfter)} after the increase`],
    ['Advance', terms.advancePercent == null ? '—' : `${terms.advancePercent}%`],
    ['Price lock', `${terms.lockMonths} months`],
    ['Price review date', formatDate(terms.priceReviewDate)],
    ...(terms.paymentNote ? [['Note', terms.paymentNote]] : []),
  ]
  const rows = showAll ? view.schedule : view.schedule.slice(0, 4)
  return (
    <div className="flex flex-col gap-[26px]">
      <div className="flex flex-col gap-3.5">
        <Title>Billing</Title>
        <div className="grid grid-cols-2 gap-x-7 gap-y-4">
          {cells.map(([l, v]) => (
            <div key={l}><div className="text-ds-12.5 text-gray-500">{l}</div><div className="font-semibold whitespace-pre-wrap">{v}</div></div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2.5">
        <Title right={<span className="text-ds-12.5 text-gray-500 font-normal">next 12 cycles, derived, not invoices</span>}>Billing schedule</Title>
        <div className="border border-gray-200 rounded-[10px] overflow-hidden text-ds-13.5">
          {rows.map((r, i) => (
            <div key={r.index} className={`grid grid-cols-[1fr_1.3fr_1fr_1fr] px-4 py-3 items-center ${i ? 'border-t border-gray-200' : ''} ${r.changes ? 'bg-chip-amber-bg' : ''}`}>
              <div className="font-semibold">{formatDate(r.start)}</div>
              <div className="text-gray-500">{formatDate(r.start)} – {formatDate(r.end)}</div>
              <div className="text-right">{num0(r.amount)}{r.changes && <span className="block text-ds-12.5 text-chip-amber">new price from here</span>}</div>
              <div className="text-right text-gray-500">Due {formatDate(r.dueDate)}</div>
            </div>
          ))}
        </div>
        {view.schedule.length > 4 && (
          <div><button type="button" className={LINK} onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show fewer cycles' : `Show the other ${view.schedule.length - 4} cycles`}
          </button></div>
        )}
      </div>
    </div>
  )
}
