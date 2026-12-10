// ─── termsForm (step114) ─────────────────────────────────────────────────────
// Pure mapping between the commercial-terms form (all strings), the stored terms
// (camelCase, from commercialTermsService.toAppTerms), the calculator input and
// the jsonb the RPCs take. No React, no I/O: unit-tested in Node.
import { defaultVatRate } from './companyDefaults.js'
import { DEFAULT_VAT_SOFTWARE, DEFAULT_VAT_MANAGED, DEFAULT_LOCK_MONTHS, isAmc, mmcFromRate } from './commercialTerms.js'

const s = (v) => (v === null || v === undefined ? '' : String(v))
const numOrNull = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v))
const tri = (v) => (v === true ? 'true' : v === false ? 'false' : '')

export function emptyTermsForm() {
  return {
    pricingMode: 'flat_tier', recurringType: 'mmc', headcount: '',
    tiers: [{ up_to: '', price: '' }], ratePerEmployee: '', employeeCap: '', overageRevisesPrice: false,
    otcAmount: '', otcWaived: false, otcPlanOn: false, otcPlan: [],
    billingFrequencyMonths: 1, billingTiming: '', billingStartOffsetMonths: '0',
    paymentDueDays: '7', advancePercent: '', paymentNote: '',
    lockMonths: String(DEFAULT_LOCK_MONTHS), increasePercent: '', priceStepRepeat: false, priceStepEveryMonths: '',
    priceStepToBeAgreed: false, renewalMode: 'mutual', noticeTerminationDays: '', noticeBreachDays: '',
    // step118: the company's default VAT rate (Settings, Company), when set, pre-fills both VAT fields of NEW terms.
    vatSoftwarePercent: String(defaultVatRate() ?? DEFAULT_VAT_SOFTWARE), managedSupportEnabled: false, managedSupportFee: '',
    managedSupportBasis: 'monthly', vatManagedPercent: String(defaultVatRate() ?? DEFAULT_VAT_MANAGED), itesExempt: '',
    extras: [],
  }
}

/** Convert dialog: prefilled from the lead (headcount, pricing mode, one-time, MMC or rate, offset, recurring type). */
export function termsFormFromLead(lead) {
  const f = emptyTermsForm()
  const type = isAmc(lead?.recurringType) ? 'amc' : 'mmc'
  const perEmployee = lead?.pricingMode === 'per_employee'
  const price = Math.round(Number(type === 'amc' ? lead?.amc : lead?.mmc) || 0)
  const hc = Number(lead?.headcount) || ''
  return {
    ...f, pricingMode: perEmployee ? 'per_employee' : 'flat_tier', recurringType: type, headcount: s(hc),
    tiers: perEmployee ? [] : [{ up_to: s(hc || ''), price: s(price || '') }],
    ratePerEmployee: perEmployee ? s(lead?.ratePerEmployee) : '',
    otcAmount: Number(lead?.otc) > 0 ? s(Math.round(Number(lead.otc))) : '',
    billingStartOffsetMonths: s(lead?.billingStartOffsetMonths ?? 0),
  }
}

/** Edit dialog: from stored terms (older terms have no new fields: defaults apply). */
export function termsFormFromTerms(t) {
  const d = emptyTermsForm()
  return {
    ...d,
    pricingMode: t.pricingMode === 'per_employee' ? 'per_employee' : 'flat_tier', recurringType: t.recurringType,
    headcount: s(t.headcount), tiers: (t.tiers || []).map((x) => ({ up_to: s(x.up_to), price: s(x.price) })),
    ratePerEmployee: s(t.ratePerEmployee), employeeCap: s(t.employeeCap), overageRevisesPrice: !!t.overageRevisesPrice,
    otcAmount: s(t.otcAmount), otcWaived: !!t.otcWaived,
    otcPlanOn: Array.isArray(t.otcPlan) && t.otcPlan.length > 0,
    otcPlan: (t.otcPlan || []).map((p) => ({ label: s(p.label), percent: s(p.percent), due_date: s(p.due_date) })),
    billingFrequencyMonths: t.billingFrequencyMonths, billingTiming: t.billingTiming || '',
    billingStartOffsetMonths: s(t.billingStartOffsetMonths ?? 0),
    paymentDueDays: s(t.paymentDueDays), advancePercent: s(t.advancePercent), paymentNote: t.paymentNote || '',
    lockMonths: s(t.lockMonths), increasePercent: s(t.increasePercent), priceStepRepeat: !!t.priceStepRepeat,
    priceStepEveryMonths: s(t.priceStepEveryMonths), priceStepToBeAgreed: !!t.priceStepToBeAgreed,
    renewalMode: t.renewalMode === 'auto' ? 'auto' : 'mutual',
    noticeTerminationDays: s(t.noticeTerminationDays), noticeBreachDays: s(t.noticeBreachDays),
    vatSoftwarePercent: s(t.vatSoftwarePercent ?? DEFAULT_VAT_SOFTWARE),
    managedSupportEnabled: !!t.managedSupportEnabled, managedSupportFee: s(t.managedSupportFee),
    managedSupportBasis: t.managedSupportBasis || 'monthly', vatManagedPercent: s(t.vatManagedPercent ?? DEFAULT_VAT_MANAGED),
    itesExempt: tri(t.itesExempt),
    extras: (t.extras || []).map((x) => ({ item: s(x.item), price: s(x.price), basis: s(x.basis), note: s(x.note) })),
  }
}

/** Terms form + the client's contract dates → calculator input. */
export function termsCalcInput(form, contract, today, headcountForMonth) {
  return {
    pricingMode: form.pricingMode, tiers: form.tiers, ratePerEmployee: form.ratePerEmployee, headcount: form.headcount,
    recurringType: form.recurringType, otcAmount: form.otcAmount, otcWaived: form.otcWaived,
    otcPlan: form.otcPlanOn && !form.otcWaived ? form.otcPlan : null,
    billingFrequencyMonths: form.billingFrequencyMonths, billingTiming: form.billingTiming,
    billingStartOffsetMonths: form.billingStartOffsetMonths, termMonths: contract?.termMonths, startDate: contract?.startDate,
    lockMonths: form.lockMonths, increasePercent: form.increasePercent, priceStepRepeat: form.priceStepRepeat,
    priceStepEveryMonths: form.priceStepEveryMonths, priceStepToBeAgreed: form.priceStepToBeAgreed,
    vatSoftwarePercent: form.vatSoftwarePercent, managedSupportEnabled: form.managedSupportEnabled,
    managedSupportFee: form.managedSupportFee, managedSupportBasis: form.managedSupportBasis,
    vatManagedPercent: form.vatManagedPercent, today, headcountForMonth,
  }
}

/** The jsonb the RPCs expect. start_date is the client's contract start (single source). */
export function termsPayload(f, contract) {
  const perEmployee = f.pricingMode === 'per_employee'
  return {
    pricing_mode: perEmployee ? 'per_employee' : 'flat_tier',
    rate_per_employee: perEmployee ? numOrNull(f.ratePerEmployee) : null,
    // step117a: not shown or read any more. The stored values are carried through so saving terms does not erase them.
    employee_cap: numOrNull(f.employeeCap), overage_revises_price: !!f.overageRevisesPrice,
    recurring_type: f.recurringType, headcount: Number(f.headcount),
    tiers: perEmployee ? [] : (f.tiers ?? []).map((t) => ({ up_to: Number(t.up_to), price: Number(t.price) })),
    otc_amount: f.otcWaived ? 0 : (Number(f.otcAmount) || 0), otc_waived: !!f.otcWaived,
    otc_plan: f.otcPlanOn && !f.otcWaived && f.otcPlan.length
      ? f.otcPlan.map((p) => ({ label: p.label || null, percent: Number(p.percent), due_date: p.due_date || null })) : null,
    start_date: contract?.startDate ?? f.startDate, lock_months: Number(f.lockMonths),
    increase_percent: Number(f.increasePercent) || 0,
    price_step_repeat: !!f.priceStepRepeat, price_step_every_months: numOrNull(f.priceStepEveryMonths),
    price_step_to_be_agreed: !!f.priceStepToBeAgreed,
    billing_frequency_months: Number(f.billingFrequencyMonths), billing_timing: f.billingTiming || null,
    billing_start_offset_months: f.billingStartOffsetMonths === '' ? 0 : Number(f.billingStartOffsetMonths),
    payment_due_days: f.paymentDueDays === '' ? 0 : Number(f.paymentDueDays),
    advance_percent: f.advancePercent === '' || f.advancePercent == null ? null : Number(f.advancePercent),
    payment_note: f.paymentNote || null,
    renewal_mode: f.renewalMode === 'auto' ? 'auto' : 'mutual',
    notice_termination_days: numOrNull(f.noticeTerminationDays), notice_breach_days: numOrNull(f.noticeBreachDays),
    vat_software_percent: numOrNull(f.vatSoftwarePercent) ?? DEFAULT_VAT_SOFTWARE,
    managed_support_enabled: !!f.managedSupportEnabled,
    managed_support_fee: f.managedSupportEnabled ? numOrNull(f.managedSupportFee) : null,
    managed_support_basis: f.managedSupportEnabled ? f.managedSupportBasis : null,
    vat_managed_percent: numOrNull(f.vatManagedPercent) ?? DEFAULT_VAT_MANAGED,
    ites_exempt: f.itesExempt === 'true' ? true : f.itesExempt === 'false' ? false : null,
    extras: (f.extras ?? []).filter((x) => String(x.item || '').trim())
      .map((x) => ({ item: x.item.trim(), price: numOrNull(x.price), basis: x.basis || null, note: x.note || null })),
  }
}

/** Required-to-save problems that the calculator does not cover (messages for the blocked hint). */
export function termsFormProblems(f) {
  const out = []
  if (f.managedSupportEnabled && (f.managedSupportFee === '' || !(Number(f.managedSupportFee) >= 0))) out.push('Enter the managed support fee.')
  if (f.otcPlanOn && !f.otcWaived && !f.otcPlan.length) out.push('Add the one-time instalments, or switch the plan off.')
  return out
}

export { mmcFromRate }
