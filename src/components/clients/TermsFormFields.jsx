// ─── TermsFormFields (step109) ───────────────────────────────────────────────
// The commercial-terms form body + live calculator, shared by the Lead → Client
// "Convert to client" dialog and the client page's Add / Edit terms dialog.
// Controlled: the parent owns `form` and the calculation (lib/commercialTerms).
import React from 'react'
import { Plus, Trash2, AlertTriangle } from 'lucide-react'
import { FormSection, FormRow, FormField } from '../ui/FormKit.jsx'
import { DateField } from '../ui/DateField.jsx'
import { SegmentedField } from '../ui/Segmented.jsx'
import { BILLING_PRESETS, taka, formatDate } from '../../lib/commercialTerms.js'

const digits = (v) => String(v).replace(/[^\d]/g, '')
const money  = (v) => String(v).replace(/[^\d.]/g, '')

export function TermsFormFields({ form, setForm, calc, hideStartDate = false, children }) {
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const setNum = (k, clean) => (e) => setForm((f) => ({ ...f, [k]: clean(e.target.value) }))
  const setTier = (i, k, v) => setForm((f) => ({ ...f, tiers: f.tiers.map((t, j) => (j === i ? { ...t, [k]: v } : t)) }))
  const addTier = () => setForm((f) => {
    const last = f.tiers.at(-1)
    return { ...f, tiers: [...f.tiers, { up_to: last ? Number(last.up_to || 0) + 50 : 50, price: last?.price ?? 0 }] }
  })
  const delTier = (i) => setForm((f) => ({ ...f, tiers: f.tiers.filter((_, j) => j !== i) }))
  const custom = !BILLING_PRESETS.includes(Number(form.billingFrequencyMonths))
  const pickedIdx = calc.tier ? [...form.tiers].sort((a, b) => a.up_to - b.up_to).findIndex((t) => Number(t.up_to) === calc.tier.up_to) : -1

  return (
    <div className="space-y-0">
      {children}

      <FormSection label="Recurring price by headcount">
        <SegmentedField label="Recurring type" value={form.recurringType} onChange={(v) => setForm((f) => ({ ...f, recurringType: v || f.recurringType }))}
          options={[['mmc', 'MMC (per month)'], ['amc', 'AMC (per year)']]} />
        <FormField label="Headcount" required hint="Picks the first tier whose limit is at least this number. It affects only the recurring price.">
          <input className="input-base tabular-nums" inputMode="numeric" value={form.headcount}
                 onChange={setNum('headcount', digits)} placeholder="Employees" />
        </FormField>

        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-xs text-gray-400">
            <span>Up to (employees)</span><span>Price ({form.recurringType === 'amc' ? 'per year' : 'per month'})</span><span />
          </div>
          {form.tiers.map((t, i) => (
            <div key={i} className={`grid grid-cols-[1fr_1fr_auto] gap-2 items-center ${i === pickedIdx ? 'ring-1 ring-teal-300 rounded-md' : ''}`}>
              <input className="input-base tabular-nums" inputMode="numeric" aria-label={`Tier ${i + 1} up to`}
                     value={t.up_to} onChange={(e) => setTier(i, 'up_to', digits(e.target.value))} />
              <input className="input-base tabular-nums" inputMode="decimal" aria-label={`Tier ${i + 1} price`}
                     value={t.price} onChange={(e) => setTier(i, 'price', money(e.target.value))} />
              <button type="button" className="min-h-9 px-2 text-gray-400 hover:text-red-600 disabled:opacity-30"
                      onClick={() => delTier(i)} disabled={form.tiers.length <= 1} aria-label={`Remove tier ${i + 1}`}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <button type="button" onClick={addTier} className="text-xs text-teal-700 hover:underline inline-flex items-center gap-1">
            <Plus size={12} /> Add tier
          </button>
        </div>

        <FormField label="One-time charge (OTC)" hint="A plain amount; it does not depend on headcount.">
          <input className="input-base tabular-nums" inputMode="decimal" value={form.otcAmount}
                 onChange={setNum('otcAmount', money)} />
        </FormField>
        {calc.warning && (
          <p className="flex items-start gap-1.5 text-xs text-amber-700 bg-amber-50 rounded-md px-2.5 py-2" role="alert">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" /> {calc.warning}
          </p>
        )}
      </FormSection>

      <FormSection label="Price lock and increase">
        <FormRow cols={hideStartDate ? 2 : 3}>
          {!hideStartDate && (
            <FormField label="Start date" required>
              <DateField value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
            </FormField>
          )}
          <FormField label="Price lock (months)" required>
            <input className="input-base tabular-nums" inputMode="numeric" value={form.lockMonths} onChange={setNum('lockMonths', digits)} />
          </FormField>
          <FormField label="Increase after the lock (%)" required hint="0 is allowed.">
            <input className="input-base tabular-nums" inputMode="decimal" value={form.increasePercent} onChange={setNum('increasePercent', money)} />
          </FormField>
        </FormRow>
      </FormSection>

      <FormSection label="Payment terms">
        <div>
          <label className="label-base">Billing frequency</label>
          <div className="flex flex-wrap items-center gap-2">
            {BILLING_PRESETS.map((m) => (
              <button key={m} type="button" onClick={() => setForm((f) => ({ ...f, billingFrequencyMonths: m }))}
                      className={`px-2.5 min-h-9 rounded-md text-xs border ${Number(form.billingFrequencyMonths) === m && !custom ? 'bg-teal-50 border-teal-300 text-teal-800' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                {m === 1 ? 'Monthly' : m === 12 ? 'Yearly' : `Every ${m} months`}
              </button>
            ))}
            <input className="input-base tabular-nums w-24" inputMode="numeric" placeholder="Custom" aria-label="Custom billing months"
                   value={custom ? form.billingFrequencyMonths : ''} onChange={setNum('billingFrequencyMonths', digits)} />
          </div>
        </div>
        <FormRow>
          <FormField label="Payment due within (days)">
            <input className="input-base tabular-nums" inputMode="numeric" value={form.paymentDueDays} onChange={setNum('paymentDueDays', digits)} />
          </FormField>
          <FormField label="Advance (%) — optional">
            <input className="input-base tabular-nums" inputMode="decimal" value={form.advancePercent} onChange={setNum('advancePercent', money)} />
          </FormField>
        </FormRow>
        <FormField label="Payment note">
          <textarea className="input-base" rows={2} value={form.paymentNote} onChange={set('paymentNote')} />
        </FormField>
      </FormSection>

      <CalculatorPanel calc={calc} form={form} />
    </div>
  )
}

function Line({ label, value, strong }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="text-gray-500">{label}</span>
      <span className={`tabular-nums text-right ${strong ? 'font-semibold text-gray-900' : 'text-gray-800'}`}>{value}</span>
    </div>
  )
}

export function CalculatorPanel({ calc, form }) {
  const per = calc.recurringType === 'amc' ? '/yr' : '/mo'
  const none = calc.selectedPrice === null
  return (
    <div className="mt-4 rounded-lg bg-gray-50 border border-gray-100 px-3 py-2 text-sm" aria-live="polite">
      <p className="text-xs uppercase tracking-wide text-gray-400 mb-1">Calculator</p>
      {none ? <p className="text-xs text-gray-500">Enter a headcount and at least one tier to see the numbers.</p> : (
        <div className="divide-y divide-gray-100">
          <Line label="Selected tier" value={`up to ${calc.tier.up_to} · ${taka(calc.tier.price)}${per}`} />
          <Line label="Recurring now" value={`${taka(calc.recurringNow)}${per}`} strong />
          <Line label="Recurring after the increase" value={`${taka(calc.recurringAfter)}${per}`} />
          <Line label={`Each bill now (${form.billingFrequencyMonths || '?'} mo)`} value={calc.cycleNow === null ? '—' : taka(calc.cycleNow)} />
          <Line label="Each bill after the increase" value={calc.cycleAfter === null ? '—' : taka(calc.cycleAfter)} />
          <Line label="Price review date (lock ends)" value={calc.reviewDate ? formatDate(calc.reviewDate) : '—'} />
          <Line label="First bill date" value={calc.firstBillDate ? formatDate(calc.firstBillDate) : '—'} />
          <Line label="Contract value for the lock period" value={calc.contractValue === null ? '—' : taka(calc.contractValue)} strong />
        </div>
      )}
      {calc.errors.length > 0 && !calc.warning && (
        <ul className="mt-2 text-xs text-red-600 space-y-0.5">{calc.errors.slice(0, 3).map((e) => <li key={e}>{e}</li>)}</ul>
      )}
    </div>
  )
}
