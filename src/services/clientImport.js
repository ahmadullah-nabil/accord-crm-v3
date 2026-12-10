// ─── Client Import ────────────────────────────────────────────────────────────
//
// step071. CSV → clients. Reuses parseCSV() from importService (PapaParse; there
// is no XLSX reader in this project and none was added — export a sheet as CSV).
//
// WHY THIS IS NOT validateRows()/importLeads()
// ────────────────────────────────────────────
// The lead pipeline is strict by design: a bad enum or an unknown assignee makes
// the row INVALID and it is skipped. For clients every field is optional, so a
// bad VALUE must never cost a whole row. Here:
//   • a value that cannot be parsed becomes null and is REPORTED, the row stays;
//   • a row is skipped only when it is entirely blank, or when the database
//     itself rejects it (reported with the reason);
//   • blank cells become null, never '' (see clientsService.toDb);
//   • unknown CSV columns are ignored.
//
// HEADER MATCHING is exact-after-normalisation against an alias list (lower
// case, punctuation and spaces stripped). The lead mapper's substring matching
// would map "Client Status" onto anything containing "status"; here it cannot.
// The mapping step still lets the user override any guess.
//
// Tolerated numbers: "300", "300 tk", "৳300", "BDT 300", "1,20,000", "40k",
// "1.2m", "2 lakh", "1.5 crore". Anything else ("about 300", "TBD") is reported
// and stored as null. Dates: yyyy-mm-dd, d/m/yyyy (day first), "5 Mar 2025",
// "Mar 5, 2025", and Excel serial numbers.

import { insertClient } from './clientsService.js'
import { managerColumns, OTHER } from '../lib/managers.js'
import { contractEndDate } from '../lib/commercialTerms.js'
import { ownershipStamp } from '../lib/users.js'
import { HRM_MODULES } from '../lib/modules.js'
import { CLIENT_STATUSES, DEFAULT_CURRENCY } from '../lib/clientsData.js'

// ── Field definitions ─────────────────────────────────────────────────────────
// `label` is what the mapping screen and the template show; `aliases` are the
// normalised headers that map to it automatically.
export const CLIENT_IMPORT_FIELDS = [
  { key: 'name',             label: 'Company',            required: false,
    aliases: ['company', 'clientname', 'client', 'name', 'companyname', 'organisation', 'organization'] },
  // step114: Client Group, Team Lead and Payment Status are no longer imported (a file that still has those
  // columns is fine: they are simply ignored). Assigned manager replaces Team Lead.
  { key: 'assignedManager',  label: 'Assigned Manager',   aliases: ['assignedmanager', 'manager', 'accountmanager'] },
  { key: 'headcount',        label: 'Headcount',          aliases: ['headcount', 'employees', 'employeecount', 'noofemployees', 'numberofemployees'] },
  { key: 'status',           label: 'Client Status',      aliases: ['clientstatus', 'status'] },
  { key: 'visit',            label: 'Visit',              aliases: ['visit'] },
  { key: 'signingCeremony',  label: 'Signing Ceremony',   aliases: ['signingceremony'] },
  { key: 'signingDate',      label: 'Signing Date',       aliases: ['signingdate', 'dateofsigning'] },
  { key: 'contractStart',    label: 'Contract Start',     aliases: ['contractstart', 'contractstartdate', 'startdate'] },
  { key: 'termMonths',       label: 'Term Months',        aliases: ['termmonths', 'term', 'contractterm', 'termmonth'] },
  { key: 'contractEnd',      label: 'Contract End',       aliases: ['contractend', 'contractenddate', 'enddate'] },
  { key: 'modules',          label: 'Modules Used',       aliases: ['modulesused', 'modules', 'module'] },
  { key: 'registeredPf',     label: 'Registered PF',      aliases: ['registeredpf', 'pfregistered'] },
  { key: 'registeredGf',     label: 'Registered GF',      aliases: ['registeredgf', 'gfregistered'] },
  { key: 'usesFundMgmt',     label: 'Using AccordHRM for Fund Management',
    aliases: ['usingaccordhrmforfundmanagement', 'usingaccordhrmforfundmgmt', 'fundmanagement', 'usesfundmanagement'] },
  { key: 'pricingModel',     label: 'Pricing Model',      aliases: ['pricingmodel', 'pricing'] },
  { key: 'ratePerEmployee',  label: 'Rate Per Employee',  aliases: ['rateperemployee', 'rateperhead', 'rate'] },
  { key: 'fixedFee',         label: 'Fixed Fee',          aliases: ['fixedfee', 'fixedmonthlyfee'] },
  { key: 'monthlyOverride',  label: 'Monthly Override',   aliases: ['monthlyoverride', 'override', 'monthlyamount'] },
  { key: 'currency',         label: 'Currency',           aliases: ['currency'] },
  { key: 'otc',              label: 'OTC',                aliases: ['otc', 'onetimecharge', 'onetimecost'] },
  { key: 'notes',            label: 'Notes',              aliases: ['notes', 'remarks', 'note'] },
]

const norm = (h) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

// step117a: a client has ONE Headcount. A file that still has the old "Employees Covered" column is accepted, not rejected:
// the column is read by nobody and the preview says so. (The stored column in the database is kept, unread.)
const IGNORED_CLIENT_ALIASES = ['employeescovered', 'coveredemployees', 'covered', 'upto', 'uptoemployees']
export const IGNORED_COLUMN_NOTE = 'is ignored. A client has one Headcount, taken from the Headcount column.'

/** The CSV headers that match a column we no longer import: [{ header, message }]. */
export function ignoredClientColumns(csvHeaders = []) {
  return csvHeaders.filter((h) => IGNORED_CLIENT_ALIASES.includes(norm(h)))
    .map((h) => ({ header: h, message: `The column "${h}" ${IGNORED_COLUMN_NOTE}` }))
}

/**
 * { csvHeader: fieldKey | '' }. Each field is bound to AT MOST ONE header (the
 * first that matches), so a sheet with both "Company" and "Client Name" does
 * not silently let the later column overwrite the earlier one.
 */
export function autoMapClientColumns(csvHeaders) {
  const mapping = {}
  const taken = new Set()
  for (const header of csvHeaders) {
    const n = norm(header)
    const field = CLIENT_IMPORT_FIELDS.find((f) => !taken.has(f.key) && f.aliases.includes(n))
    mapping[header] = field?.key ?? ''
    if (field) taken.add(field.key)
  }
  return mapping
}

// ── Value parsers. Each returns { value, note } — note is set when the cell was
//    non-blank but could not be understood (value is then null). ──────────────

const blank = (v) => v === undefined || v === null || String(v).trim() === ''

export function parseMoney(raw) {
  if (blank(raw)) return { value: null }
  const s = String(raw).trim()
  const m = s.match(
    /^(?:৳|bdt|tk\.?|taka|usd|\$)?\s*(\d[\d,]*(?:\.\d+)?|\.\d+)\s*(k|m|mn|lakh|lakhs|lac|lacs|crore|cr)?\s*(?:\/-|৳|bdt|tk\.?|taka|usd|\$)?$/i,
  )
  if (!m) return { value: null, note: `"${s}" is not a number` }
  let n = Number(m[1].replace(/,/g, ''))
  const unit = (m[2] || '').toLowerCase()
  if (unit === 'k') n *= 1_000
  else if (unit === 'm' || unit === 'mn') n *= 1_000_000
  else if (unit.startsWith('lac') || unit.startsWith('lakh')) n *= 100_000
  else if (unit === 'crore' || unit === 'cr') n *= 10_000_000
  return Number.isFinite(n) && n >= 0 ? { value: n } : { value: null, note: `"${s}" is not a valid amount` }
}

export function parseCount(raw) {
  const r = parseMoney(raw)
  if (r.value === null) return r
  return { value: Math.round(r.value) }
}

const TRUE_WORDS  = new Set(['yes', 'y', 'true', '1', 'done', 'registered', 'ok', '✓', '✔', 'x'])
const FALSE_WORDS = new Set(['no', 'n', 'false', '0', 'not registered', 'notregistered', 'pending', 'none'])
export function parseBool(raw) {
  if (blank(raw)) return { value: null }
  const s = String(raw).trim().toLowerCase()
  if (TRUE_WORDS.has(s))  return { value: true }
  if (FALSE_WORDS.has(s)) return { value: false }
  return { value: null, note: `"${String(raw).trim()}" is not Yes/No` }
}

const MONTHS = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']
const iso = (y, mo, d) => {
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null
  return dt.toISOString().slice(0, 10)
}
export function parseDate(raw) {
  if (blank(raw)) return { value: null }
  const s = String(raw).trim()
  let m, v = null
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)))               v = iso(+m[1], +m[2], +m[3])
  else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/))) v = iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1])   // day first
  else if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/))) {
    const mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1
    v = mo ? iso(+m[3], mo, +m[1]) : null
  } else if ((m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/))) {
    const mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1
    v = mo ? iso(+m[3], mo, +m[2]) : null
  } else if (/^\d{5}$/.test(s) && +s > 20000 && +s < 80000) {          // Excel serial
    v = new Date(Date.UTC(1899, 11, 30) + +s * 86400000).toISOString().slice(0, 10)
  }
  return v ? { value: v } : { value: null, note: `"${s}" is not a recognised date` }
}

// step077: `moduleNames` = the organisation's managed list (useOrgModules().allModules
// names, archived included so an old CSV still matches). Defaults to the built-in list.
export function parseModules(raw, moduleNames = HRM_MODULES) {
  if (blank(raw)) return { value: null }
  const canon = new Map(moduleNames.map((m) => [m.toLowerCase(), m]))
  const list = String(raw).split(/[,;|\n]/).map((x) => x.trim()).filter(Boolean)
    .map((x) => canon.get(x.toLowerCase()) ?? x)
  return { value: list.length ? Array.from(new Set(list)) : null }
}

export function parsePricingModel(raw) {
  if (blank(raw)) return { value: null }
  const s = norm(raw)
  if (['peremployee', 'perhead', 'perperson', 'peruser', 'employee', 'rate'].includes(s)) return { value: 'per_employee' }
  if (['fixed', 'flat', 'fixedfee', 'fixedmonthly'].includes(s)) return { value: 'fixed' }
  return { value: null, note: `"${String(raw).trim()}" is not "Per employee" or "Fixed"` }
}

export function parseCurrency(raw) {
  if (blank(raw)) return { value: DEFAULT_CURRENCY }
  const s = String(raw).trim().toLowerCase()
  if (['tk', 'taka', '৳', 'bdt', 'tk.'].includes(s)) return { value: 'BDT' }
  if (['$', 'usd', 'dollar'].includes(s))             return { value: 'USD' }
  if (/^[a-z]{3}$/.test(s))                           return { value: s.toUpperCase() }
  return { value: DEFAULT_CURRENCY, note: `"${String(raw).trim()}" is not a currency code — used ${DEFAULT_CURRENCY}` }
}

const text = (raw) => (blank(raw) ? null : String(raw).trim())
const suggest = (list, raw) => {
  const t = text(raw)
  if (t === null) return null
  return list.find((x) => x.toLowerCase() === t.toLowerCase()) ?? t
}

// ── Validation ────────────────────────────────────────────────────────────────

/**
 * @param {object[]} rawRows    PapaParse rows keyed by CSV header
 * @param {object}   columnMap  { csvHeader: fieldKey }
 * @param {string[]} memberNames real member names, for Team Lead matching
 * @returns {{ valid: object[], invalid: object[], notes: object[] }}
 *   valid   rows ready to insert (app-shaped, typed, nulls for blanks)
 *   invalid rows skipped: only entirely blank rows (the DB may still reject later)
 *   notes   [{ row, field, message }] every value that could not be parsed
 */
export function validateClientRows(rawRows, columnMap, memberList = [], moduleNames = HRM_MODULES) {
  const valid = [], invalid = [], notes = []
  // Accepts member objects ({id, name}) or plain names (no id: matched by name only).
  const people = memberList.map((m) => (typeof m === 'string' ? { id: null, name: m } : m)).filter((m) => m.name)
  const members = new Map(people.map((m) => [m.name.trim().toLowerCase(), m]))

  rawRows.forEach((raw, i) => {
    const rowNo = i + 1
    const cells = {}
    for (const [header, key] of Object.entries(columnMap)) {
      if (key && raw[header] !== undefined && cells[key] === undefined) cells[key] = raw[header]
    }

    if (!Object.values(cells).some((v) => !blank(v))) {
      invalid.push({ _idx: rowNo, _raw: raw, errors: ['Row is empty — skipped'] })
      return
    }

    const label = text(cells.name) ?? `row ${rowNo}`
    const note = (field, r) => { if (r.note) notes.push({ row: rowNo, label, field, message: r.note }); return r.value }

    const row = { _idx: rowNo }
    row.name            = text(cells.name)
    row.status          = suggest(CLIENT_STATUSES, cells.status)
    if (row.status === 'Offboarded') {   // step117b: only Offboard client can set it (the database refuses an import)
      row.status = null
      notes.push({ row: rowNo, label, field: 'status', message: 'Offboarded is set from the client page (Offboard client). Imported without a status.' })
    }
    row.visit           = text(cells.visit)
    row.signingCeremony = text(cells.signingCeremony)
    row.notes           = text(cells.notes)

    // Assigned manager (name): a workspace member sets the user id AND the legacy assignee text through the ONE
    // helper; any other name is kept as typed text ("Other", visibility then falls back to the owner) and reported.
    const mgr = text(cells.assignedManager)
    if (mgr !== null) {
      const m = members.get(mgr.toLowerCase())
      if (m && m.id) Object.assign(row, managerColumns({ value: m.id }, people))
      else if (m) { row.assignee = m.name; row.assignedManagerUserId = null; row.assignedManagerName = null }
      else {
        Object.assign(row, managerColumns({ value: OTHER, other: mgr }, people))
        notes.push({ row: rowNo, label, field: 'Assigned Manager', message: `"${mgr}" is not a workspace member — saved as a name only` })
      }
    }

    row.headcount        = note('Headcount',          parseCount(cells.headcount))
    row.signingDate      = note('Signing Date',       parseDate(cells.signingDate))
    row.contractStartDate = note('Contract Start',    parseDate(cells.contractStart))
    {
      const t = note('Term Months', parseCount(cells.termMonths))
      row.termMonths = t !== null && t >= 1 && t <= 120 ? t : null
      if (t !== null && row.termMonths === null) notes.push({ row: rowNo, label, field: 'Term Months', message: `"${t}" is outside 1 to 120 — left blank` })
    }
    row.contractEndDate  = note('Contract End',         parseDate(cells.contractEnd))
    if (!row.contractEndDate && row.contractStartDate && row.termMonths) row.contractEndDate = contractEndDate(row.contractStartDate, row.termMonths)
    row.modules          = note('Modules Used',       parseModules(cells.modules, moduleNames))
    row.registeredPf     = note('Registered PF',      parseBool(cells.registeredPf))
    row.registeredGf     = note('Registered GF',      parseBool(cells.registeredGf))
    row.usesFundMgmt     = note('Fund Management',    parseBool(cells.usesFundMgmt))
    row.pricingModel     = note('Pricing Model',      parsePricingModel(cells.pricingModel))
    row.ratePerEmployee  = note('Rate Per Employee',  parseMoney(cells.ratePerEmployee))
    row.fixedFee         = note('Fixed Fee',          parseMoney(cells.fixedFee))
    row.monthlyOverride  = note('Monthly Override',   parseMoney(cells.monthlyOverride))
    row.otc              = note('OTC',                parseMoney(cells.otc))
    row.currency         = note('Currency',           parseCurrency(cells.currency))

    // A model left blank is inferred when only one kind of input is present.
    // Silent on purpose: nothing was wrong with the cell.
    if (!row.pricingModel) {
      const hasRate  = row.ratePerEmployee !== null
      const hasFixed = row.fixedFee !== null
      if (hasRate && !hasFixed)      row.pricingModel = 'per_employee'
      else if (hasFixed && !hasRate) row.pricingModel = 'fixed'
    }

    valid.push(row)
  })

  return { valid, invalid, notes }
}

// ── Import ────────────────────────────────────────────────────────────────────

/**
 * Insert one row at a time so ONE database rejection costs one row, never the
 * batch. Returns { imported, failed: [{ row: {name}, error }] }.
 */
export async function importClients(rows, user) {
  const { createdBy, ownerId } = ownershipStamp(user)
  const failed = []
  let imported = 0

  for (const row of rows) {
    try {
      const { _idx, ...fields } = row
      await insertClient({ ...fields, createdBy, ownerId })
      imported++
    } catch (err) {
      failed.push({ row: { name: row.name || `Row ${row._idx}` }, error: err?.message ?? 'Insert failed' })
    }
    await new Promise((r) => setTimeout(r, 0))   // yield between rows
  }

  // No activity-feed entry: the feed's types are a fixed list (ACTIVITY_TYPES) that has
  // no client entry yet, and an unknown type would render as a blank row.

  return { imported, failed }
}

// ── Template ──────────────────────────────────────────────────────────────────

export function downloadClientTemplate() {
  const headers = CLIENT_IMPORT_FIELDS.map((f) => f.label)
  const example = [
    'GreenTech BD', 'Rezwan Ahmed', '120', 'Active', 'Done', 'Done', '2025-03-01',
    '2025-03-01', '24', '2027-02-28', 'Payroll, Attendance, Leave', 'Yes', 'No', 'No', 'Per employee', '300', '',
    '', '', 'BDT', '', '',
  ]
  const csv = [headers.join(','), example.map((c) => (c.includes(',') ? `"${c}"` : c)).join(',')].join('\n')
  const blob = new Blob([csv], { type: 'text/csv' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url
  a.download = 'accord-crm-client-import-template.csv'
  a.click()
  URL.revokeObjectURL(url)
}
