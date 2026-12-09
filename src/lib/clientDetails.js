// ─── lib/clientDetails.js ─────────────────────────────────────────────────────
//
// step085. Pure logic behind the client page's Details card: which fields exist
// to show, in which group, as which text. No React, no Supabase.
//
// RULE (same as the lead card, lib/hasValue.js): a field is rendered ONLY if it
// has a value. null / blank / [] / NaN are "no value"; for money and counts a
// number must be ABOVE 0 (0 means "not set", never a price shown as ৳0). A group
// with no fields is dropped, so the grid reflows. Nothing here invents a field:
// every key is one that clients already store (032).
//
// The monthly amount is NOT calculated here — it is lib/clientPricing.js
// monthlyAmount(), the one place the app does that, so this page, the table, the
// summary and the export cannot disagree.

import { hasValue, hasAmount } from './hasValue.js'
import { monthlyAmount, fmtMoney, PRICING_MODELS } from './clientPricing.js'
import { fmtDate, fmtBool } from './clientsData.js'

const SOURCE_HINT = { override: 'manual override', fixed: 'fixed fee', per_employee: 'rate × headcount' }

const text = (v) => (hasValue(v) ? String(v).trim() : null)
const count = (v) => (hasAmount(v) ? Number(v).toLocaleString('en-US') : null)

/** @returns {{key:string,title:string,items:Array<{key:string,label:string,value:string,hint?:string,mono?:boolean}>}[]} */
export function clientDetailGroups(client) {
  if (!client) return []
  const cur = client.currency || 'BDT'
  const money = (v) => (hasAmount(v) ? fmtMoney(Number(v), cur) : null)
  const { amount, source } = monthlyAmount(client)

  const model = PRICING_MODELS.find((m) => m.value === client.pricingModel)?.label ?? text(client.pricingModel)

  const pricing = [
    ['model',   'Model',              model, false],
    ['rate',    'Rate per employee',  money(client.ratePerEmployee), true],
    ['fixed',   'Fixed fee',          money(client.fixedFee), true],
    ['covered', 'Employees covered',  count(client.employeesCovered), true],
    ['override','Monthly override',   money(client.monthlyOverride), true],
    ['otc',     'One-time cost (OTC)',money(client.otc), true],
  ]
  // Currency is context for the money rows: only when there is any pricing at all.
  if (pricing.some((p) => p[2] !== null)) pricing.push(['currency', 'Currency', text(client.currency), false])

  const spec = [
    ['overview', 'Overview', [
      ['headcount', 'Headcount',      count(client.headcount), true],
      ['monthly',   'Monthly amount', hasAmount(amount) ? fmtMoney(amount, cur) : null, true, source ? SOURCE_HINT[source] : undefined],
      ['status',    'Status',         text(client.status), false],
      ['payment',   'Payment status', text(client.paymentStatus), false],
    ]],
    ['pricing', 'Pricing', pricing],
    ['account', 'Account', [
      ['group',    'Group',     text(client.clientGroup), false],
      ['teamLead', 'Assigned manager', text(client.managerName), false],
      ['industry', 'Industry',  text(client.industry), false],
      ['address',  'Address',   text(client.address), false],
      ['subdomain','Subdomain', text(client.subdomain), false],
    ]],
    ['contract', 'Contract', [
      ['signedOn', 'Signing date',  fmtDate(client.signingDate), true],
      ['cstart',   'Start date',    fmtDate(client.contractStartDate), true],
      ['cterm',    'Term',          client.termMonths ? `${client.termMonths} months` : null, true],
      ['cend',     'End date',      fmtDate(client.contractEndDate), true],
    ]],
    ['onboarding', 'Onboarding', [
      ['visit',    'Visit',            text(client.visit), false],
      ['ceremony', 'Signing ceremony done', text(client.signingCeremony), false],
      ['pf',       'Registered PF',    fmtBool(client.registeredPf), false],
      ['gf',       'Registered GF',    fmtBool(client.registeredGf), false],
      ['fund',     'Fund management', fmtBool(client.usesFundMgmt), false],
    ]],
  ]

  return spec
    .map(([key, title, rows]) => ({
      key, title,
      items: rows.filter((r) => r[2] !== null)
        .map(([k, label, value, mono, hint]) => ({ key: k, label, value, mono, ...(hint ? { hint } : {}) })),
    }))
    .filter((g) => g.items.length > 0)
}

/** Everything the card needs; `hasAny` false → render nothing at all. */
export function clientDetails(client) {
  const groups = clientDetailGroups(client)
  const modules = (client?.modules ?? []).filter(hasValue)
  const notes = hasValue(client?.notes) ? String(client.notes).trim() : ''
  return { groups, modules, notes, hasAny: groups.length > 0 || modules.length > 0 || notes !== '' }
}

/** The single line under the title: "Accord Direct · Rahim Uddin" (only parts that exist). */
export function clientSubtitle(client) {
  return [client?.clientGroup, client?.managerName].filter(hasValue).map((s) => String(s).trim()).join(' · ')
}
