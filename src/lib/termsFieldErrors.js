// step115b Batch 4: puts the existing terms validation messages (calc.errors and termsFormProblems) NEXT TO their field.
// The messages and the rules are unchanged (lib/commercialTerms.js, lib/termsForm.js); this only decides where each one is shown.
// A message that matches no field stays in `general` and is shown in one red line by the form.
const RULES = [
  ['headcount', /^Headcount/i],
  ['rate', /^Rate per employee/i],
  ['cap', /^Employee cap/i],
  ['contract', /^(Contract start date|Start date|Choose the contract term)/i],
  ['tiers', /^(Tier \d|Add at least one price tier)/i],
  ['lock', /^Price lock/i],
  ['increase', /^Increase percent/i],
  ['stepEvery', /price steps/i],
  ['billingFrequency', /^Billing frequency/i],
  ['billingOffset', /^Billing start offset/i],
  ['paymentDue', /^Payment due/i],
  ['advance', /^Advance percent/i],
  ['otc', /^(OTC|One-time fee) must/i],
  ['plan', /instal/i],
  ['vat', /^VAT/i],
  ['managedFee', /managed support/i],
]

export function termsFieldErrors(messages = []) {
  const byField = {}
  const general = []
  for (const m of messages) {
    if (!m) continue
    const hit = RULES.find(([, re]) => re.test(m))
    if (hit) { if (!byField[hit[0]]) byField[hit[0]] = m } else general.push(m)
  }
  return { byField, general }
}
