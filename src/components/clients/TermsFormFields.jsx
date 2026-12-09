// ─── TermsFormFields (step109, rewritten step114) ────────────────────────────
// The commercial-terms form body + live VAT calculator, shared by the convert
// dialog, the manual "Add client" form and the client page's Add / Edit terms dialog.
// Controlled: the parent owns `form` and the calculation (lib/commercialTerms.computeTerms).
// The contract term and start/end dates live on the CLIENT (single source); they are
// shown here read-only.
import React from 'react'
import { Plus, Trash2, AlertTriangle } from 'lucide-react'
import { FormSection, FormRow, FormField } from '../ui/FormKit.jsx'
import { DateField } from '../ui/DateField.jsx'
import { SegmentedField } from '../ui/Segmented.jsx'
import { BILLING_PRESETS, taka, formatDate } from '../../lib/commercialTerms.js'

const digits = (v) => String(v).replace(/[^\d]/g, '')
const money  = (v) => String(v).replace(/[^\d.]/g, '')
const fmt = (n) => (Number.isFinite(Number(n)) ? Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—')

function Check({ label, checked, onChange, hint }) {
  return (
    <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
      <input type="checkbox" className="mt-1" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}{hint && <span className="block text-xs text-gray-400">{hint}</span>}</span>
    </label>
  )
}

export function TermsFormFields({ form, setForm, calc, contract, contractNote, children }) {
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const setBool = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))
  const setNum = (k, clean) => (e) => setForm((f) => ({ ...f, [k]: clean(e.target.value) }))
  const setTier = (i, k, v) => setForm((f) => ({ ...f, tiers: f.tiers.map((t, j) => (j === i ? { ...t, [k]: v } : t)) }))
  const addTier = () => setForm((f) => {
    const last = f.tiers.at(-1)
    return { ...f, tiers: [...f.tiers, { up_to: last ? Number(last.up_to || 0) + 50 : 50, price: last?.price ?? 0 }] }
  })
  const delTier = (i) => setForm((f) => ({ ...f, tiers: f.tiers.filter((_, j) => j !== i) }))
  const setPlan = (i, k, v) => setForm((f) => ({ ...f, otcPlan: f.otcPlan.map((p, j) => (j === i ? { ...p, [k]: v } : p)) }))
  const setExtra = (i, k, v) => setForm((f) => ({ ...f, extras: f.extras.map((p, j) => (j === i ? { ...p, [k]: v } : p)) }))
  const custom = !BILLING_PRESETS.includes(Number(form.billingFrequencyMonths))
  const perEmployee = form.pricingMode === 'per_employee'
  const per = form.recurringType === 'amc' ? 'per year' : 'per month'

  return (
    <div className="space-y-0">
      {children}

      <FormSection label="Contract (from the client)">
        <p className="text-sm text-gray-700">
          {contract?.startDate ? <>Starts <strong>{formatDate(contract.startDate)}</strong></> : 'No start date yet'}
          {contract?.termMonths ? <> · term <strong>{contract.termMonths} months</strong></> : ''}
          {contract?.endDate ? <> · ends <strong>{formatDate(contract.endDate)}</strong></> : ''}
        </p>
        {contractNote}
      </FormSection>

      <FormSection label="Pricing">
        <SegmentedField label="Pricing mode" value={form.pricingMode}
          onChange={(v) => setForm((f) => ({ ...f, pricingMode: v || f.pricingMode, tiers: v === 'flat_tier' && !f.tiers.length ? [{ up_to: f.headcount, price: '' }] : f.tiers }))}
          options={[['flat_tier', 'Flat price (tier table)'], ['per_employee', 'Per employee']]} />
        <SegmentedField label="Recurring type" value={form.recurringType} onChange={(v) => setForm((f) => ({ ...f, recurringType: v || f.recurringType }))}
          options={[['mmc', 'Monthly'], ['amc', 'Annual']]} />
        <FormField label="Headcount" required hint={perEmployee ? 'Rate × headcount gives the recurring price.' : 'Picks the first tier whose limit is at least this number. It affects only the recurring price.'}>
          <input className="input-base tabular-nums" inputMode="numeric" value={form.headcount}
                 onChange={setNum('headcount', digits)} placeholder="Employees" />
        </FormField>

        {perEmployee ? (
          <>
            <FormRow>
              <FormField label="Rate per employee per month" required>
                <input className="input-base tabular-nums" inputMode="decimal" value={form.ratePerEmployee} onChange={setNum('ratePerEmployee', money)} />
              </FormField>
              <FormField label="Employee cap (optional)">
                <input className="input-base tabular-nums" inputMode="numeric" value={form.employeeCap} onChange={setNum('employeeCap', digits)} />
              </FormField>
            </FormRow>
            <Check label="Going above the cap revises the price" checked={form.overageRevisesPrice} onChange={setBool('overageRevisesPrice')} />
          </>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-xs text-gray-400">
              <span>Up to (employees)</span><span>Price ({per})</span><span />
            </div>
            {form.tiers.map((t, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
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
            <p className="text-xs text-gray-400">The tier table sets the recurring fee only. One tier is fine.</p>
          </div>
        )}
      </FormSection>

      <FormSection label="One-time fee">
        <Check label="One-time fee waived" checked={form.otcWaived} onChange={setBool('otcWaived')} />
        {!form.otcWaived && (
          <>
            <FormField label="One-time fee (Without VAT)">
              <input className="input-base tabular-nums" inputMode="decimal" value={form.otcAmount} onChange={setNum('otcAmount', money)} />
            </FormField>
            <Check label="Pay in instalments" checked={form.otcPlanOn}
                   onChange={(v) => setForm((f) => ({ ...f, otcPlanOn: v, otcPlan: v && !f.otcPlan.length ? [{ label: 'On signing', percent: '50', due_date: '' }, { label: 'On go-live', percent: '50', due_date: '' }] : f.otcPlan }))} />
            {form.otcPlanOn && (
              <div className="space-y-2">
                {form.otcPlan.map((p, i) => (
                  <div key={i} className="grid grid-cols-[1.4fr_0.7fr_1fr_auto] gap-2 items-center">
                    <input className="input-base" aria-label={`Instalment ${i + 1} label`} placeholder="Label" value={p.label} onChange={(e) => setPlan(i, 'label', e.target.value)} />
                    <input className="input-base tabular-nums" aria-label={`Instalment ${i + 1} percent`} placeholder="%" inputMode="decimal" value={p.percent} onChange={(e) => setPlan(i, 'percent', money(e.target.value))} />
                    <DateField value={p.due_date} onChange={(e) => setPlan(i, 'due_date', e.target.value)} />
                    <button type="button" className="min-h-9 px-2 text-gray-400 hover:text-red-600" aria-label={`Remove instalment ${i + 1}`}
                            onClick={() => setForm((f) => ({ ...f, otcPlan: f.otcPlan.filter((_, j) => j !== i) }))}><Trash2 size={14} /></button>
                  </div>
                ))}
                <button type="button" className="text-xs text-teal-700 hover:underline inline-flex items-center gap-1"
                        onClick={() => setForm((f) => ({ ...f, otcPlan: [...f.otcPlan, { label: '', percent: '', due_date: '' }] }))}><Plus size={12} /> Add instalment</button>
                <p className="text-xs text-gray-400">The percentages must total 100.</p>
              </div>
            )}
          </>
        )}
      </FormSection>

      <FormSection label="Billing">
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
        <SegmentedField label="Billing timing" value={form.billingTiming} clearable
          onChange={(v) => setForm((f) => ({ ...f, billingTiming: v || '' }))}
          options={[['advance', 'In advance'], ['arrears', 'In arrears']]} />
        <FormRow>
          <FormField label="Billing starts after (months)" hint="0 = from the contract start.">
            <input className="input-base tabular-nums" inputMode="numeric" value={form.billingStartOffsetMonths} onChange={setNum('billingStartOffsetMonths', digits)} />
          </FormField>
          <FormField label="Payment due within (days)">
            <input className="input-base tabular-nums" inputMode="numeric" value={form.paymentDueDays} onChange={setNum('paymentDueDays', digits)} />
          </FormField>
        </FormRow>
        <FormField label="Advance share of an invoice (%) — optional" hint="How much of each invoice is paid up front. Whether the invoice is raised in advance is the timing above.">
          <input className="input-base tabular-nums" inputMode="decimal" value={form.advancePercent} onChange={setNum('advancePercent', money)} />
        </FormField>
        <FormField label="Payment note">
          <textarea className="input-base" rows={2} value={form.paymentNote} onChange={set('paymentNote')} />
        </FormField>
      </FormSection>

      <FormSection label="Price lock and increase">
        <FormRow>
          <FormField label="Price lock (months)" required>
            <input className="input-base tabular-nums" inputMode="numeric" value={form.lockMonths} onChange={setNum('lockMonths', digits)} />
          </FormField>
          <FormField label="Increase after the lock (%)" required hint="0 is allowed.">
            <input className="input-base tabular-nums" inputMode="decimal" value={form.increasePercent} onChange={setNum('increasePercent', money)} />
          </FormField>
        </FormRow>
        <Check label="Repeat the increase" checked={form.priceStepRepeat} onChange={setBool('priceStepRepeat')} />
        {form.priceStepRepeat && (
          <FormField label="Repeat every (months)">
            <input className="input-base tabular-nums" inputMode="numeric" value={form.priceStepEveryMonths} onChange={setNum('priceStepEveryMonths', digits)} />
          </FormField>
        )}
        <Check label="Increase to be agreed" checked={form.priceStepToBeAgreed} onChange={setBool('priceStepToBeAgreed')}
               hint="Totals stay at the current price and say the increase is not included." />
      </FormSection>

      <FormSection label="Renewal and notice">
        <SegmentedField label="Renewal" value={form.renewalMode} onChange={(v) => setForm((f) => ({ ...f, renewalMode: v || f.renewalMode }))}
          options={[['mutual', 'By mutual agreement'], ['auto', 'Automatic']]} />
        <FormRow>
          <FormField label="Notice to terminate (days)">
            <input className="input-base tabular-nums" inputMode="numeric" value={form.noticeTerminationDays} onChange={setNum('noticeTerminationDays', digits)} />
          </FormField>
          <FormField label="Notice for breach (days)">
            <input className="input-base tabular-nums" inputMode="numeric" value={form.noticeBreachDays} onChange={setNum('noticeBreachDays', digits)} />
          </FormField>
        </FormRow>
      </FormSection>

      <FormSection label="VAT and managed support">
        <FormRow>
          <FormField label="VAT on software (%)">
            <input className="input-base tabular-nums" inputMode="decimal" value={form.vatSoftwarePercent} onChange={setNum('vatSoftwarePercent', money)} />
          </FormField>
          <FormField label="ITES VAT exemption">
            <select className="input-base" value={form.itesExempt} onChange={set('itesExempt')}>
              <option value="">— Unknown</option><option value="true">Exempt</option><option value="false">Not exempt</option>
            </select>
          </FormField>
        </FormRow>
        <Check label="Managed support" checked={form.managedSupportEnabled} onChange={setBool('managedSupportEnabled')} />
        {form.managedSupportEnabled && (
          <FormRow>
            <FormField label="Managed support fee (Without VAT)">
              <input className="input-base tabular-nums" inputMode="decimal" value={form.managedSupportFee} onChange={setNum('managedSupportFee', money)} />
            </FormField>
            <FormField label="Fee basis">
              <select className="input-base" value={form.managedSupportBasis} onChange={set('managedSupportBasis')}>
                <option value="monthly">Per month</option><option value="annual">Per year</option>
              </select>
            </FormField>
            <FormField label="VAT on managed support (%)">
              <input className="input-base tabular-nums" inputMode="decimal" value={form.vatManagedPercent} onChange={setNum('vatManagedPercent', money)} />
            </FormField>
          </FormRow>
        )}
      </FormSection>

      <FormSection label="Extras (informational, not in any total)">
        {form.extras.map((x, i) => (
          <div key={i} className="grid grid-cols-[1.4fr_0.8fr_0.8fr_1.2fr_auto] gap-2 items-center">
            <input className="input-base" aria-label={`Extra ${i + 1} item`} placeholder="Item" value={x.item} onChange={(e) => setExtra(i, 'item', e.target.value)} />
            <input className="input-base tabular-nums" aria-label={`Extra ${i + 1} price`} placeholder="Price" inputMode="decimal" value={x.price} onChange={(e) => setExtra(i, 'price', money(e.target.value))} />
            <input className="input-base" aria-label={`Extra ${i + 1} basis`} placeholder="Basis" value={x.basis} onChange={(e) => setExtra(i, 'basis', e.target.value)} />
            <input className="input-base" aria-label={`Extra ${i + 1} note`} placeholder="Note" value={x.note} onChange={(e) => setExtra(i, 'note', e.target.value)} />
            <button type="button" className="min-h-9 px-2 text-gray-400 hover:text-red-600" aria-label={`Remove extra ${i + 1}`}
                    onClick={() => setForm((f) => ({ ...f, extras: f.extras.filter((_, j) => j !== i) }))}><Trash2 size={14} /></button>
          </div>
        ))}
        <button type="button" className="text-xs text-teal-700 hover:underline inline-flex items-center gap-1"
                onClick={() => setForm((f) => ({ ...f, extras: [...f.extras, { item: '', price: '', basis: '', note: '' }] }))}><Plus size={12} /> Add extra</button>
      </FormSection>

      <CalculatorPanel calc={calc} />
    </div>
  )
}

function Row({ label, line, strong }) {
  return (
    <tr className={strong ? 'font-semibold text-gray-900' : 'text-gray-700'}>
      <td className="py-1 pr-3 text-gray-500 font-normal">{label}</td>
      <td className="py-1 px-2 text-right tabular-nums">{fmt(line.net)}</td>
      <td className="py-1 px-2 text-right tabular-nums">{fmt(line.vat)}</td>
      <td className="py-1 pl-2 text-right tabular-nums">{fmt(line.gross)}</td>
    </tr>
  )
}

/** Live figures: Without VAT / VAT / With VAT, the managed support line, the whole term and the invoice schedule. */
export function CalculatorPanel({ calc, compact = false }) {
  const none = calc.selectedPrice === null
  const per = calc.recurringType === 'amc' ? '/yr' : '/mo'
  return (
    <div className="mt-4 rounded-lg bg-gray-50 border border-gray-100 px-3 py-2 text-sm" aria-live="polite">
      <p className="text-xs uppercase tracking-wide text-gray-400 mb-1">Calculator</p>
      {none ? <p className="text-xs text-gray-500">Enter the headcount and the pricing to see the numbers.</p> : (
        <>
          <p className="text-xs text-gray-500 mb-1">Recurring price: <span className="font-medium text-gray-800 tabular-nums">{taka(calc.selectedPrice)}{per}</span> (Without VAT)</p>
          <table className="w-full text-xs">
            <thead><tr className="text-gray-400"><th className="text-left font-normal" /><th className="text-right font-normal px-2">Without VAT</th><th className="text-right font-normal px-2">VAT</th><th className="text-right font-normal pl-2">With VAT</th></tr></thead>
            <tbody>
              <Row label="One-time fee" line={calc.oneTime} />
              {calc.plan.map((p, i) => <Row key={i} label={`  ${p.label || `Instalment ${i + 1}`} (${p.percent}%)`} line={p} />)}
              <Row label="Subscription, per invoice" line={calc.perInvoice} />
              {calc.managed && <Row label={`Managed support, per month`} line={calc.managed.perMonth} />}
              {calc.managed && <Row label="Managed support, whole term" line={calc.managedTerm} />}
              <Row label="Whole contract term" line={calc.term} strong />
            </tbody>
          </table>
        </>
      )}
      {calc.notes.map((n) => <p key={n} className="mt-2 text-xs text-gray-600">{n}</p>)}
      {calc.warnings.map((w) => (
        <p key={w} className="mt-2 flex items-start gap-1.5 text-xs text-amber-700 bg-amber-50 rounded-md px-2.5 py-2" role="alert">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" /> {w}
        </p>
      ))}
      {calc.errors.length > 0 && <ul className="mt-2 text-xs text-red-600 space-y-0.5">{calc.errors.slice(0, 3).map((e) => <li key={e}>{e}</li>)}</ul>}
      {!compact && calc.invoices.length > 0 && (
        <details className="mt-3">
          <summary className="text-xs text-teal-700 cursor-pointer">Invoice schedule ({calc.invoices.length} invoices)</summary>
          <table className="w-full text-xs mt-1">
            <thead><tr className="text-gray-400"><th className="text-left font-normal">Date</th><th className="text-left font-normal">Period</th><th className="text-right font-normal">With VAT</th><th className="text-right font-normal">Status</th></tr></thead>
            <tbody>
              {calc.invoices.map((v) => (
                <tr key={v.index} className="text-gray-700">
                  <td className="py-0.5">{formatDate(v.date)}</td>
                  <td className="py-0.5">{formatDate(v.periodStart)} – {formatDate(v.periodEnd)}</td>
                  <td className="py-0.5 text-right tabular-nums">{fmt(v.total.gross)}</td>
                  <td className="py-0.5 text-right">{v.state === 'invoiced' ? 'Invoiced' : 'Scheduled'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  )
}
