// ─── ClientTermsSection (step109) ────────────────────────────────────────────
// "Commercial terms" on the Client page: current terms, price-review state, the
// derived billing schedule (next 12 cycles, NOT invoices), the terms history,
// Edit / Add terms, Apply price increase and "Copy client message".
import React, { useMemo, useState } from 'react'
import { Pencil, Copy, Check, TrendingUp } from 'lucide-react'
import { TermsModal } from './TermsModal.jsx'
import { CalculatorPanel } from './TermsFormFields.jsx'
import { termsFormFromTerms, termsCalcInput } from '../../lib/termsForm.js'
import { useClientTerms, useTermsHistory, useApplyPriceIncrease } from '../../hooks/useCommercialTerms.js'
import { useAuthStore } from '../../stores/authStore.js'
import { todayLocal } from '../../lib/dates.js'
import {
  taka, formatDate, increasedPrice, billingSchedule, reviewState, pickTier, clientMessage, cycleAmount, isAmc, computeTerms,
} from '../../lib/commercialTerms.js'

function Row({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="text-gray-500">{label}</span>
      <span className="text-gray-900 text-right tabular-nums">{children}</span>
    </div>
  )
}

const ACTION_LABEL = { created: 'Terms created', edited: 'Terms edited', price_increase_applied: 'Price increase applied' }

export function ClientTermsSection({ client, canEdit }) {
  const user = useAuthStore((s) => s.user)
  const { data: terms, isLoading, isError, error: loadError, refetch } = useClientTerms(client.id)
  const { data: historyRaw } = useTermsHistory(client.id)
  const history = Array.isArray(historyRaw) ? historyRaw : []
  const apply = useApplyPriceIncrease()
  const [modal, setModal] = useState(false)
  const [msg, setMsg] = useState(null)         // editable draft
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const today = todayLocal()

  const view = useMemo(() => {
    if (!terms) return null
    if (!Array.isArray(terms.tiers)) return null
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
    return computeTerms(termsCalcInput(termsFormFromTerms(terms), contract, today))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terms, contract.startDate, contract.termMonths, today])

  if (isLoading) return <section className="px-4 py-3 border-b border-gray-100"><div className="h-4 w-40 bg-gray-100 rounded animate-pulse" /></section>
  if (isError) {
    return (
      <section className="px-4 py-3 border-b border-gray-100" aria-label="Commercial terms">
        <h2 className="text-sm font-semibold text-gray-900 mb-1">Commercial terms</h2>
        <p className="text-sm text-red-600" role="alert">Could not load the commercial terms: {loadError?.message ?? 'unknown error'}</p>
        <button type="button" className="btn-secondary min-h-9 mt-2" onClick={() => refetch()}>Retry</button>
      </section>
    )
  }

  const isAdmin = user?.role === 'Admin'
  const reviewTone = !view ? '' : view.review.state === 'passed' ? 'text-red-600 font-medium'
    : view.review.state === 'soon' ? 'text-amber-700 font-medium' : ''
  const daysText = !view ? '' : view.review.days < 0 ? `${Math.abs(view.review.days)} days ago — not applied yet`
    : view.review.days === 0 ? 'today' : `in ${view.review.days} days`
  const canApply = Boolean(canEdit && terms && view && (view.review.days <= 0 || isAdmin))

  const onApply = () => {
    if (!window.confirm(`Apply the +${terms.increasePercent}% increase now? The recurring price becomes ${taka(view.after)}${view.per}.`)) return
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

  return (
    <section className="px-4 py-3 border-b border-gray-100" aria-label="Commercial terms">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="text-sm font-semibold text-gray-900">Commercial terms</h2>
        <div className="flex items-center gap-1">
          {terms && canApply && (
            <button type="button" onClick={onApply} disabled={apply.isPending} className="btn-secondary min-h-9">
              <TrendingUp size={14} /> {apply.isPending ? 'Applying…' : 'Apply price increase'}
            </button>
          )}
          {terms && view && (
            <button type="button" onClick={openMessage} className="btn-secondary min-h-9"><Copy size={14} /> Copy client message</button>
          )}
          {canEdit && (
            <button type="button" onClick={() => setModal(true)} className="btn-secondary min-h-9">
              <Pencil size={14} /> {terms ? 'Edit terms' : 'Add terms'}
            </button>
          )}
        </div>
      </div>
      {error && <p className="text-xs text-red-600 mb-2" role="alert">{error}</p>}

      {!terms || !view ? (
        <p className="text-sm text-gray-500">No commercial terms yet.{canEdit ? ' Use “Add terms” to set the price tiers, lock and billing.' : ''}</p>
      ) : (
        <div className="space-y-4 text-sm">
          <div className="grid gap-x-8 grid-cols-1 md:grid-cols-2">
            <div className="divide-y divide-gray-50">
              <Row label="Headcount">{terms.headcount}</Row>
              <Row label="Tier">{view.tier ? `up to ${view.tier.up_to} · ${taka(view.tier.price)}${view.per}` : '—'}</Row>
              {terms.pricingMode === 'per_employee' && <Row label="Pricing">{taka(terms.ratePerEmployee)} per employee per month</Row>}
              <Row label="Billing timing">{terms.billingTiming === 'advance' ? 'In advance' : terms.billingTiming === 'arrears' ? 'In arrears' : '—'}</Row>
              <Row label="Recurring now">{taka(terms.selectedPrice)}{view.per} ({isAmc(terms.recurringType) ? 'AMC' : 'MMC'})</Row>
              <Row label={`After the +${terms.increasePercent}% increase`}>{taka(view.after)}{view.per}</Row>
              <Row label="One-time charge">{taka(terms.otcAmount)}</Row>
              <Row label="Start date">{formatDate(terms.startDate)}</Row>
            </div>
            <div className="divide-y divide-gray-50">
              <Row label="Price lock">{terms.lockMonths} months</Row>
              <Row label="Price review date"><span className={reviewTone}>{formatDate(terms.priceReviewDate)} · {daysText}</span></Row>
              <Row label="Billing">every {terms.billingFrequencyMonths} month(s) · {taka(view.cycleNow)} → {taka(view.cycleAfter)}</Row>
              <Row label="Payment due">within {terms.paymentDueDays} days</Row>
              <Row label="Advance">{terms.advancePercent == null ? '—' : `${terms.advancePercent}%`}</Row>
              {terms.paymentNote && <Row label="Note"><span className="text-left whitespace-pre-wrap">{terms.paymentNote}</span></Row>}
            </div>
          </div>

          <div>
            <p className="text-xs uppercase tracking-wide text-gray-400 mb-1">Whole contract term · Without VAT and With VAT</p>
            {calc
              ? <CalculatorPanel calc={calc} />
              : <p className="text-xs text-gray-500">Set the contract term and dates on the client (Edit client) to see the VAT totals.</p>}
          </div>

          {msg !== null && (
            <div>
              <label className="label-base">Message to the client (edit before copying — nothing is sent)</label>
              <textarea className="input-base font-mono text-xs" rows={8} value={msg} onChange={(e) => setMsg(e.target.value)} />
              <div className="mt-1 flex gap-2">
                <button type="button" className="btn-primary min-h-9" onClick={copy}>{copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}</button>
                <button type="button" className="btn-secondary min-h-9" onClick={() => setMsg(null)}>Close</button>
              </div>
            </div>
          )}

          <div>
            <p className="text-xs uppercase tracking-wide text-gray-400 mb-1">Billing schedule · next 12 cycles (derived, not invoices)</p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="text-left text-gray-400">
                  <th className="py-1 pr-3 font-normal">#</th><th className="pr-3 font-normal">Bill date</th>
                  <th className="pr-3 font-normal">Period</th><th className="pr-3 font-normal">Due</th><th className="text-right font-normal">Amount</th>
                </tr></thead>
                <tbody>
                  {view.schedule.map((r) => (
                    <tr key={r.index} className={`border-t border-gray-50 ${r.changes ? 'bg-amber-50' : ''}`}>
                      <td className="py-1 pr-3 tabular-nums">{r.index}</td>
                      <td className="pr-3">{formatDate(r.start)}</td>
                      <td className="pr-3">{formatDate(r.start)} – {formatDate(r.end)}</td>
                      <td className="pr-3">{formatDate(r.dueDate)}</td>
                      <td className="text-right tabular-nums">
                        {taka(r.amount)}{r.changes && <span className="ml-2 text-amber-700">new price from here</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {history.length > 0 && (
        <details className="mt-3 text-sm">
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

      {modal && <TermsModal open client={client} terms={terms ?? null} onClose={() => setModal(false)} />}
    </section>
  )
}

export default ClientTermsSection
