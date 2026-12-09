// ─── TermsFormFields (step109, rewritten step114, redrawn step115b Batch 4) ──────────────────────────────
// The commercial-terms form body + live VAT calculator, shared by the convert flow, the manual "New client" page
// and the client page's Add / Edit terms dialog. Controlled: the parent owns `form` and the calculation
// (lib/commercialTerms.computeTerms). NOTHING about the fields, their values or the rules changed: only how they are drawn,
// as the cards of design-reference/client-form.html and terms-dialog.html.
//   TermsCards   Pricing · One-time payment plan · Billing · Term, renewal and notice · VAT
//   TotalsCard   "Totals (BDT)": Without VAT / VAT / With VAT, from the calculator
//   ExtrasEditor informational extras (client form only; the terms dialog keeps them untouched in its state)
// The contract term and start/end dates live on the CLIENT (single source) and are not edited here.
import React, { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { FormField } from '../ui/FormKit.jsx'
import { DateField } from '../ui/DateField.jsx'
import { FormCard, Grid, SelectInput, PillRadio, TextAction, fmtMoney } from './FormParts.jsx'
import { BILLING_PRESETS } from '../../lib/commercialTerms.js'

const digits = (v) => String(v).replace(/[^\d]/g, '')
const money  = (v) => String(v).replace(/[^\d.]/g, '')

function Toggle({ label, checked, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 border rounded-xl text-ds-13.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500
              ${checked ? 'border-teal-600 bg-teal-50 font-semibold text-teal-800' : 'border-gray-300 bg-white font-medium text-gray-700'}`}>
      <span aria-hidden="true" className={`w-4 h-4 rounded border-[1.5px] box-border ${checked ? 'border-teal-600 bg-teal-600' : 'border-faint bg-white'}`} />
      {label}
    </button>
  )
}

/** A number with its unit after it, drawn like the design's "30 to terminate" box. */
function SuffixInput({ suffix, label, value, onChange }) {
  return (
    <div className="input-base flex items-center gap-2 focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/20">
      <input className="w-10 min-w-0 bg-transparent outline-none tabular-nums" inputMode="numeric" aria-label={label} value={value} onChange={onChange} />
      <span className="text-gray-700 whitespace-nowrap">{suffix}</span>
    </div>
  )
}

export function TermsCards({ form, setForm, errors = {}, submitTried = false }) {
  const [editPlan, setEditPlan] = useState(false)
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
  const perEmployee = form.pricingMode === 'per_employee'
  const per = form.recurringType === 'amc' ? 'Yearly' : 'Monthly'
  const freq = Number(form.billingFrequencyMonths)
  const customFreq = !BILLING_PRESETS.includes(freq)
  const payHow = form.otcWaived ? 'waived' : form.otcPlanOn ? 'instalments' : 'one'
  const tp = submitTried

  const setPayHow = (v) => setForm((f) => {
    if (v === 'waived') return { ...f, otcWaived: true, otcPlanOn: false }
    if (v === 'instalments') {
      return { ...f, otcWaived: false, otcPlanOn: true,
        otcPlan: f.otcPlan.length ? f.otcPlan : [{ label: 'On signing', percent: '50', due_date: '' }, { label: 'On go-live', percent: '50', due_date: '' }] }
    }
    return { ...f, otcWaived: false, otcPlanOn: false }
  })

  return (
    <>
      <FormCard title="Pricing">
        <div>
          <label className="label-base">Pricing mode</label>
          <PillRadio label="Pricing mode" value={form.pricingMode}
            onChange={(v) => setForm((f) => ({ ...f, pricingMode: v || f.pricingMode, tiers: v === 'flat_tier' && !f.tiers.length ? [{ up_to: f.headcount, price: '' }] : f.tiers }))}
            options={[['flat_tier', 'Flat tier'], ['per_employee', 'Per employee']]} />
        </div>

        <Grid cols={3}>
          <FormField label="Headcount" required error={errors.headcount} submitTried={tp}>
            <input id="terms-headcount" className="input-base tabular-nums" inputMode="numeric" value={form.headcount} onChange={setNum('headcount', digits)} />
          </FormField>
          <FormField label="Employee cap" hint="Optional" error={errors.cap} submitTried={tp}>
            <input className="input-base tabular-nums" inputMode="numeric" value={form.employeeCap} onChange={setNum('employeeCap', digits)} />
          </FormField>
          <FormField label="Over the cap">
            <SelectInput value={String(form.overageRevisesPrice)} onChange={(e) => setBool('overageRevisesPrice')(e.target.value === 'true')}>
              <option value="true">Price is revised</option>
              <option value="false">Price stays the same</option>
            </SelectInput>
          </FormField>
        </Grid>

        {perEmployee ? (
          <Grid cols={3}>
            <FormField label="Rate per employee per month" required error={errors.rate} submitTried={tp}>
              <input className="input-base tabular-nums" inputMode="decimal" value={form.ratePerEmployee} onChange={setNum('ratePerEmployee', money)} />
            </FormField>
          </Grid>
        ) : (
          <>
            <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden">
              <div className="grid grid-cols-[1fr_1fr_1fr_40px] px-5 py-3 bg-gray-50 text-ds-12.5 font-semibold text-gray-500">
                <div>Up to employees</div><div>{per} (BDT)</div><div>Per employee</div><div />
              </div>
              {form.tiers.map((t, i) => {
                const up = Number(t.up_to), pr = Number(t.price)
                return (
                  <div key={i} className="grid grid-cols-[1fr_1fr_1fr_40px] gap-3 items-center px-5 py-2 border-t border-gray-200">
                    <input className="input-base tabular-nums" inputMode="numeric" aria-label={`Tier ${i + 1} up to`}
                           value={t.up_to} onChange={(e) => setTier(i, 'up_to', digits(e.target.value))} />
                    <input className="input-base tabular-nums" inputMode="decimal" aria-label={`Tier ${i + 1} price`}
                           value={t.price} onChange={(e) => setTier(i, 'price', money(e.target.value))} />
                    <div className="tnum text-gray-700">{up > 0 && Number.isFinite(pr) && t.price !== '' ? fmtMoney(Math.round(pr / up)) : '—'}</div>
                    <button type="button" className="min-h-9 px-2 text-gray-500 hover:text-chip-red disabled:opacity-30"
                            onClick={() => delTier(i)} disabled={form.tiers.length <= 1} aria-label={`Remove tier ${i + 1}`}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                )
              })}
            </div>
            {tp && errors.tiers && <p className="text-ds-12.5 text-chip-red -mt-2">{errors.tiers}</p>}
            <TextAction onClick={addTier}>Add tier</TextAction>
            <div className="text-ds-12.5 text-gray-500 -mt-2">Per employee mode: one rate per employee instead of the tier table.</div>
          </>
        )}

        <Grid cols={3}>
          <FormField label="One-time implementation (BDT)" error={errors.otc} submitTried={tp}>
            <input className="input-base tabular-nums" inputMode="decimal" value={form.otcAmount} disabled={form.otcWaived} onChange={setNum('otcAmount', money)} />
          </FormField>
          <FormField label="Recurring type">
            <SelectInput value={form.recurringType} onChange={set('recurringType')}>
              <option value="mmc">Monthly</option><option value="amc">Annual</option>
            </SelectInput>
          </FormField>
          <FormField label="Managed support">
            <SelectInput value={form.managedSupportEnabled ? 'on' : 'off'} onChange={(e) => setBool('managedSupportEnabled')(e.target.value === 'on')}>
              <option value="off">Off</option><option value="on">On</option>
            </SelectInput>
          </FormField>
        </Grid>
        {form.managedSupportEnabled && (
          <Grid cols={3}>
            <FormField label="Managed support fee (Without VAT)" required error={errors.managedFee} submitTried={tp}>
              <input className="input-base tabular-nums" inputMode="decimal" value={form.managedSupportFee} onChange={setNum('managedSupportFee', money)} />
            </FormField>
            <FormField label="Fee basis">
              <SelectInput value={form.managedSupportBasis} onChange={set('managedSupportBasis')}>
                <option value="monthly">Per month</option><option value="annual">Per year</option>
              </SelectInput>
            </FormField>
          </Grid>
        )}
      </FormCard>

      <FormCard title="One-time payment plan">
        <div>
          <label className="label-base">How the one-time amount is paid</label>
          <PillRadio label="How the one-time amount is paid" value={payHow} onChange={setPayHow}
            options={[['one', 'One payment'], ['instalments', 'Instalments'], ['waived', 'Waived']]} />
        </div>
        {payHow === 'instalments' && (
          <>
            <Grid cols={3}>
              {form.otcPlan.map((p, i) => (
                <FormField key={i} label={`${p.label || `Instalment ${i + 1}`} %`}>
                  <input className="input-base tabular-nums" inputMode="decimal" aria-label={`Instalment ${i + 1} percent`}
                         value={p.percent} onChange={(e) => setPlan(i, 'percent', money(e.target.value))} />
                </FormField>
              ))}
            </Grid>
            <div className="text-ds-12.5 text-gray-500">The percentages must add up to 100.</div>
            {tp && errors.plan && <p className="text-ds-12.5 text-chip-red -mt-2">{errors.plan}</p>}
            <div className="flex gap-4">
              <TextAction onClick={() => setForm((f) => ({ ...f, otcPlan: [...f.otcPlan, { label: '', percent: '', due_date: '' }] }))}>Add instalment</TextAction>
              <TextAction onClick={() => setEditPlan((v) => !v)}>{editPlan ? 'Hide labels and due dates' : 'Edit labels and due dates'}</TextAction>
            </div>
            {editPlan && form.otcPlan.map((p, i) => (
              <div key={i} className="grid grid-cols-[1.4fr_1fr_auto] gap-3 items-center">
                <input className="input-base" aria-label={`Instalment ${i + 1} label`} placeholder="Label" value={p.label} onChange={(e) => setPlan(i, 'label', e.target.value)} />
                <DateField value={p.due_date} onChange={(e) => setPlan(i, 'due_date', e.target.value)} />
                <button type="button" className="min-h-9 px-2 text-gray-500 hover:text-chip-red" aria-label={`Remove instalment ${i + 1}`}
                        onClick={() => setForm((f) => ({ ...f, otcPlan: f.otcPlan.filter((_, j) => j !== i) }))}><Trash2 size={14} /></button>
              </div>
            ))}
          </>
        )}
      </FormCard>

      <FormCard title="Billing">
        <Grid cols={3}>
          <FormField label="Billing frequency" error={errors.billingFrequency} submitTried={tp}>
            <div className="w-full flex flex-col gap-2">
              <SelectInput value={customFreq ? 'custom' : String(freq)}
                           onChange={(e) => setForm((f) => ({ ...f, billingFrequencyMonths: e.target.value === 'custom' ? (customFreq ? f.billingFrequencyMonths : '') : Number(e.target.value) }))}>
                {BILLING_PRESETS.map((m) => <option key={m} value={m}>{m === 1 ? 'Monthly' : m === 12 ? 'Yearly' : `Every ${m} months`}</option>)}
                <option value="custom">Custom…</option>
              </SelectInput>
              {customFreq && (
                <input className="input-base tabular-nums" inputMode="numeric" placeholder="Months" aria-label="Custom billing months"
                       value={form.billingFrequencyMonths} onChange={setNum('billingFrequencyMonths', digits)} />
              )}
            </div>
          </FormField>
          <FormField label="Billing timing">
            <SelectInput value={form.billingTiming} onChange={set('billingTiming')}>
              <option value="">Not set</option><option value="advance">In advance</option><option value="arrears">In arrears</option>
            </SelectInput>
          </FormField>
          <FormField label="Payment due (days)" error={errors.paymentDue} submitTried={tp}>
            <input className="input-base tabular-nums" inputMode="numeric" value={form.paymentDueDays} onChange={setNum('paymentDueDays', digits)} />
          </FormField>
        </Grid>
        <Grid>
          <FormField label="Billing starts after (months)" hint="0 = from the contract start." error={errors.billingOffset} submitTried={tp}>
            <input className="input-base tabular-nums" inputMode="numeric" value={form.billingStartOffsetMonths} onChange={setNum('billingStartOffsetMonths', digits)} />
          </FormField>
          <FormField label="Advance share of an invoice (%)" hint="Optional. How much of each invoice is paid up front." error={errors.advance} submitTried={tp}>
            <input className="input-base tabular-nums" inputMode="decimal" value={form.advancePercent} onChange={setNum('advancePercent', money)} />
          </FormField>
        </Grid>
        <Grid>
          <FormField label="Price lock (months)" required error={errors.lock} submitTried={tp}>
            <input className="input-base tabular-nums" inputMode="numeric" value={form.lockMonths} onChange={setNum('lockMonths', digits)} />
          </FormField>
          <FormField label="Increase after the lock (%)" required hint="0 is allowed." error={errors.increase} submitTried={tp}>
            <input className="input-base tabular-nums" inputMode="decimal" value={form.increasePercent} onChange={setNum('increasePercent', money)} />
          </FormField>
        </Grid>
        <div className="flex flex-wrap gap-2.5">
          <Toggle label="Repeat the increase" checked={form.priceStepRepeat} onChange={setBool('priceStepRepeat')} />
          <Toggle label="Increase to be agreed" checked={form.priceStepToBeAgreed} onChange={setBool('priceStepToBeAgreed')} />
        </div>
        {form.priceStepRepeat && (
          <Grid>
            <FormField label="Repeat every (months)" error={errors.stepEvery} submitTried={tp}>
              <input className="input-base tabular-nums" inputMode="numeric" value={form.priceStepEveryMonths} onChange={setNum('priceStepEveryMonths', digits)} />
            </FormField>
          </Grid>
        )}
        <FormField label="Payment note">
          <textarea className="input-base" rows={2} value={form.paymentNote} onChange={set('paymentNote')} />
        </FormField>
      </FormCard>

      <FormCard title="Term, renewal and notice">
        <Grid>
          <div>
            <label className="label-base">Renewal</label>
            <PillRadio label="Renewal" value={form.renewalMode} onChange={(v) => setForm((f) => ({ ...f, renewalMode: v || f.renewalMode }))}
              options={[['mutual', 'By mutual agreement'], ['auto', 'Automatic']]} />
          </div>
          <div>
            <label className="label-base">Notice (days)</label>
            <Grid>
              <SuffixInput suffix="to terminate" label="Notice to terminate (days)" value={form.noticeTerminationDays} onChange={setNum('noticeTerminationDays', digits)} />
              <SuffixInput suffix="for breach" label="Notice for breach (days)" value={form.noticeBreachDays} onChange={setNum('noticeBreachDays', digits)} />
            </Grid>
          </div>
        </Grid>
      </FormCard>

      <FormCard title="VAT">
        <Grid cols={3}>
          <FormField label="VAT on software (%)" error={errors.vat} submitTried={tp}>
            <input className="input-base tabular-nums" inputMode="decimal" value={form.vatSoftwarePercent} onChange={setNum('vatSoftwarePercent', money)} />
          </FormField>
          <FormField label="VAT on managed support (%)" hint="Only when managed support is on.">
            <input className="input-base tabular-nums" inputMode="decimal" value={form.vatManagedPercent} onChange={setNum('vatManagedPercent', money)} />
          </FormField>
          <FormField label="ITES VAT exemption">
            <SelectInput value={form.itesExempt} onChange={set('itesExempt')}>
              <option value="">Not set</option><option value="false">No</option><option value="true">Yes</option>
            </SelectInput>
          </FormField>
        </Grid>
      </FormCard>
    </>
  )
}

/** Informational extras (not in any total). Client form: inside the "Extras and notes" card. */
export function ExtrasEditor({ form, setForm }) {
  const setExtra = (i, k, v) => setForm((f) => ({ ...f, extras: f.extras.map((p, j) => (j === i ? { ...p, [k]: v } : p)) }))
  return (
    <>
      {form.extras.map((x, i) => (
        <div key={i} className="grid grid-cols-[1.4fr_0.8fr_0.8fr_1.2fr_auto] gap-3 items-center">
          <input className="input-base" aria-label={`Extra ${i + 1} item`} placeholder="Item" value={x.item} onChange={(e) => setExtra(i, 'item', e.target.value)} />
          <input className="input-base tabular-nums" aria-label={`Extra ${i + 1} price`} placeholder="Price" inputMode="decimal" value={x.price} onChange={(e) => setExtra(i, 'price', money(e.target.value))} />
          <input className="input-base" aria-label={`Extra ${i + 1} basis`} placeholder="Basis" value={x.basis} onChange={(e) => setExtra(i, 'basis', e.target.value)} />
          <input className="input-base" aria-label={`Extra ${i + 1} note`} placeholder="Note" value={x.note} onChange={(e) => setExtra(i, 'note', e.target.value)} />
          <button type="button" className="min-h-9 px-2 text-gray-500 hover:text-chip-red" aria-label={`Remove extra ${i + 1}`}
                  onClick={() => setForm((f) => ({ ...f, extras: f.extras.filter((_, j) => j !== i) }))}><Trash2 size={14} /></button>
        </div>
      ))}
      <button type="button" className="btn-secondary"
              onClick={() => setForm((f) => ({ ...f, extras: [...f.extras, { item: '', price: '', basis: '', note: '' }] }))}>Add extra</button>
    </>
  )
}

function Line({ label, line, bold }) {
  return (
    <div className={`grid grid-cols-[1.6fr_1fr_1fr_1fr] px-4 py-[11px] border-t border-gray-200 text-ds-13.5 ${bold ? 'font-bold' : 'font-medium'}`}>
      <div>{label}</div>
      <div className="text-right tnum">{fmtMoney(line.net)}</div>
      <div className="text-right tnum">{fmtMoney(line.vat)}</div>
      <div className="text-right tnum">{fmtMoney(line.gross)}</div>
    </div>
  )
}

/** "Totals (BDT)": live figures straight from the calculator (computeTerms): Without VAT / VAT / With VAT. */
export function TotalsCard({ calc, contract, form }) {
  const none = calc.selectedPrice === null
  const freq = Number(form?.billingFrequencyMonths)
  const perLabel = freq === 1 ? 'Per invoice (monthly)' : freq === 12 ? 'Per invoice (yearly)' : Number.isFinite(freq) && freq > 0 ? `Per invoice (every ${freq} months)` : 'Per invoice'
  const months = contract?.termMonths
  const foot = [calc.invoices.length ? `${calc.invoices.length} invoice${calc.invoices.length === 1 ? '' : 's'}.` : '', ...calc.notes].filter(Boolean).join(' ')
  return (
    <section className="bg-white border border-gray-200 rounded-3xl overflow-hidden" aria-live="polite">
      <div className="p-4 font-bold text-base">Totals (BDT)</div>
      <div className="grid grid-cols-[1.6fr_1fr_1fr_1fr] px-4 py-2.5 bg-gray-50 text-ds-12.5 font-semibold text-gray-500">
        <div /><div className="text-right">Without VAT</div><div className="text-right">VAT</div><div className="text-right">With VAT</div>
      </div>
      {none ? (
        <div className="px-4 py-[11px] border-t border-gray-200 text-ds-13.5 text-gray-500">Enter the headcount and the pricing to see the numbers.</div>
      ) : (
        <>
          <Line label="One-time implementation" line={calc.oneTime} />
          {calc.plan.map((p, i) => <Line key={i} label={`${p.label || `Instalment ${i + 1}`} (${p.percent}%)`} line={p} />)}
          <Line label={perLabel} line={calc.perInvoice} />
          {calc.managed && <Line label="Managed support, per month" line={calc.managed.perMonth} />}
          {calc.managed && <Line label="Managed support, whole term" line={calc.managedTerm} />}
          <Line label={months ? `Whole ${months}-month term` : 'Whole contract term'} line={calc.term} bold />
        </>
      )}
      {foot && <div className="px-4 py-3 text-ds-12.5 text-gray-500 border-t border-gray-200">{foot}</div>}
      {calc.warnings.map((w) => <div key={w} role="alert" className="px-4 py-3 text-ds-12.5 border-t border-gray-200 text-chip-amber bg-chip-amber-bg">{w}</div>)}
    </section>
  )
}
