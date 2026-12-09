// ─── HeadcountCard (step117a) ─────────────────────────────────────────────────
// design-reference/client-headcount.html, on the client's Terms tab. A client has ONE Headcount (entered once, on the client / in the
// terms). What this card shows depends on the price:
//   Per employee  "Dec 2026: 47 employees × ৳600 = ৳28,200 before VAT" and the optional "Headcount by month" table (Add month /
//                 Edit). Billing uses the headcount of the month; a month without an entry carries the last known value.
//   Flat price    "Covers up to N employees · ৳X per employee" (display only) and, when the headcount is above N, the amber
//                 note. Nothing changes automatically: the note says to edit the terms.
// Adding or editing a month writes a History line on the client ("Headcount for Nov 2026 changed from 45 to 47") in the database.
import React, { useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormField, FormError, SelectControl } from '../ui/FormKit.jsx'
import { useHeadcountMonths, useSetHeadcountMonth } from '../../hooks/useHeadcountMonths.js'
import {
  currentMonth, monthLabel, monthRows, headcountForMonth, perEmployeeLine, flatCoverage, validateMonthEntry, nextMonth,
} from '../../lib/headcount.js'
import { taka } from '../../lib/commercialTerms.js'

const BOX = 'min-h-[44px] px-3.5 py-2.5 border border-gray-300 rounded-lg bg-white flex items-center text-[14px]'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function ValueBox({ label, hint, children, id }) {
  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <div className="text-[13px] font-semibold">{label}</div>
      <div className={BOX} data-testid={id}>{children}</div>
      {hint && <div className="text-ds-12.5 text-gray-500">{hint}</div>}
    </div>
  )
}

function MonthDialog({ client, entry, defaultMonth, onClose }) {
  const set = useSetHeadcountMonth()
  const editing = Boolean(entry)
  const start = entry?.month ?? defaultMonth
  const [year, setYear] = useState(start.slice(0, 4))
  const [mon, setMon] = useState(start.slice(5, 7))
  const [hc, setHc] = useState(entry ? String(entry.headcount) : '')
  const [error, setError] = useState('')
  const month = `${year}-${mon}-01`
  const thisYear = Number(currentMonth().slice(0, 4))
  const years = Array.from({ length: 8 }, (_, i) => String(thisYear - 5 + i))

  const submit = (e) => {
    e?.preventDefault()
    if (set.isPending) return
    const problem = validateMonthEntry({ month, headcount: hc })
    if (problem) { setError(problem); return }
    setError('')
    set.mutate({ clientId: client.id, month, headcount: Number(hc) }, {
      onSuccess: () => onClose(),
      onError: (err) => setError(err?.code === 'NO_CHANGE' ? 'That month already has this headcount.' : (err?.message ?? 'Could not save the month.')),
    })
  }

  return (
    <Modal open onClose={set.isPending ? undefined : onClose} size="sm" title={editing ? `Edit ${monthLabel(month)}` : 'Add month'}
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={set.isPending}>Cancel</button>
        <button type="submit" form="headcount-month-form" className="btn-primary px-[18px]" disabled={set.isPending}>{set.isPending ? 'Saving…' : 'Save'}</button>
      </>}>
      <form id="headcount-month-form" noValidate onSubmit={submit} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          <div className="flex flex-col gap-4">
            {error && <FormError>{error}</FormError>}
            {!editing && (
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Month">
                  <SelectControl value={mon} onChange={(e) => setMon(e.target.value)} aria-label="Month">
                    {MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}
                  </SelectControl>
                </FormField>
                <FormField label="Year">
                  <SelectControl value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year">
                    {years.map((y) => <option key={y} value={y}>{y}</option>)}
                  </SelectControl>
                </FormField>
              </div>
            )}
            <FormField label="Headcount" hint="The real number of employees for this month.">
              <input id="hc-month-value" className="input-base tabular-nums" inputMode="numeric" value={hc} autoFocus
                     onChange={(e) => setHc(e.target.value.replace(/[^\d]/g, ''))} />
            </FormField>
          </div>
        </ModalBody>
      </form>
    </Modal>
  )
}

export function HeadcountCard({ client, terms, canEdit }) {
  const { data: entries = [] } = useHeadcountMonths(client.id)
  const [dialog, setDialog] = useState(null)   // null | { entry } | { entry: null }
  if (!terms) return null

  const month = currentMonth()
  const perEmployee = terms.pricingMode === 'per_employee'
  const hcNow = headcountForMonth(entries, month, client.headcount ?? terms.headcount)

  if (perEmployee) {
    const rate = terms.ratePerEmployee
    const line = perEmployeeLine({ month, headcount: hcNow, rate })
    const rows = monthRows(entries, rate)
    return (
      <div className="flex flex-col gap-3.5" data-testid="headcount-card">
        <div className="text-base font-bold">Per-employee pricing</div>
        <div className="grid grid-cols-2 gap-4">
          <ValueBox label="Headcount" id="hc-value" hint="Entered once. This is the only headcount field.">{hcNow ?? '—'}</ValueBox>
          <ValueBox label="Rate per employee" id="hc-rate">{taka(rate)}</ValueBox>
        </div>
        {line && (
          <div className="bg-[#E3F3F0] rounded-[10px] px-3.5 py-3 text-ds-13.5 text-[#0B6556]" data-testid="hc-line">
            <b>{line.month}: {line.headcount} employees × {taka(line.rate)} = {taka(line.amount)}</b> before VAT. Billing uses the headcount of the month, so you do not type it again here.
          </div>
        )}
        <div className="flex justify-between items-center">
          <div className="font-bold">Headcount by month</div>
          {canEdit && <button type="button" className="btn-secondary" onClick={() => setDialog({ entry: null })}>Add month</button>}
        </div>
        {rows.length > 0 && (
          <div className="border border-gray-200 rounded-[10px] overflow-hidden" role="table" aria-label="Headcount by month">
            <div role="row" className="grid grid-cols-[1.2fr_1fr_1.4fr_56px] px-5 py-3 bg-gray-50 text-ds-12.5 font-semibold text-gray-500">
              <div role="columnheader">Month</div><div role="columnheader">Headcount</div><div role="columnheader">Amount, before VAT</div><div />
            </div>
            {rows.map((r, i) => (
              <div key={r.month} role="row" data-testid={`hc-row-${r.month.slice(0, 7)}`} className="grid grid-cols-[1.2fr_1fr_1.4fr_56px] items-center px-5 py-2.5 border-t border-gray-200">
                <div role="cell">{r.label}</div>
                <div role="cell">{i === 0 ? <b>{r.headcount}</b> : r.headcount}</div>
                <div role="cell">{taka(r.amount)}</div>
                <div role="cell">{canEdit && <button type="button" className="text-[14px] text-gray-500 hover:text-gray-900" onClick={() => setDialog({ entry: { month: r.month, headcount: r.headcount } })} aria-label={`Edit ${r.label}`}>Edit</button>}</div>
              </div>
            ))}
          </div>
        )}
        <div className="text-ds-12.5 text-gray-500">
          For companies whose staff numbers change. A month without an entry uses the last headcount. Edit a month when the real number is known.
        </div>
        {dialog && <MonthDialog client={client} entry={dialog.entry} defaultMonth={rows[0] ? nextMonth(rows[0].month) : month} onClose={() => setDialog(null)} />}
      </div>
    )
  }

  const fee = terms.recurringType === 'amc' ? terms.selectedPrice / 12 : terms.selectedPrice
  const cov = flatCoverage({ terms, headcount: client.headcount, monthlyFee: fee })
  return (
    <div className="flex flex-col gap-3.5" data-testid="headcount-card">
      <div className="text-base font-bold">Flat price</div>
      <div className="grid grid-cols-2 gap-4">
        <ValueBox label="Headcount" id="hc-value" hint="What the price covers.">{client.headcount ?? '—'}</ValueBox>
        <ValueBox label="Monthly fee" id="hc-fee">{taka(fee)}</ValueBox>
      </div>
      {cov && cov.upTo !== null && (
        <div className="bg-gray-50 rounded-[10px] p-3.5 text-[14px]" data-testid="hc-covers">
          <b>Covers up to {cov.upTo} employees{cov.perEmployee !== null ? <> &middot; {taka(cov.perEmployee)} per employee</> : null}</b>
          {cov.perEmployee !== null && <div className="text-ds-12.5 text-gray-500 mt-0.5">{taka(fee)} ÷ {cov.headcount}. Shown for information. The bill does not change with headcount.</div>}
        </div>
      )}
      {cov?.over && (
        <div className="bg-[#FFF3DC] rounded-[10px] px-3.5 py-3 text-ds-13.5 text-[#8A5300]" data-testid="hc-over">
          <b>Headcount {cov.headcount} is above the {cov.upTo} this price covers.</b> Nothing changes automatically. Edit the terms if the price should change.
        </div>
      )}
    </div>
  )
}

export default HeadcountCard
