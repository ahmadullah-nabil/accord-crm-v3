// ─── lib/prospectImport.js ────────────────────────────────────────────────────
//
// step087. PURE logic for the Prospects CSV import / export (no React, no I/O),
// so it is covered by a Node test.
//
//   parseCsvText      text (BOM, quoted commas/newlines) -> { headers, rows }
//   mapProspectHeaders  case-insensitive, tolerant header matching
//   analyzeRows       raw rows -> typed rows (headcount parsed, blanks -> null)
//   planImport        rows + categories + choices -> what will be saved / skipped
//   exportCell        formula-injection guard for export (and its inverse on import)

import Papa from 'papaparse'
import { normalizeCompanyName } from './companyName.js'

export const CSV_COLUMNS = [
  { key: 'company',      header: 'Company',      aliases: ['company', 'companyname', 'organization', 'organisation', 'name'] },
  { key: 'category',     header: 'Category',     aliases: ['category', 'group', 'list', 'type'] },
  { key: 'comment',      header: 'Comment',      aliases: ['comment', 'comments', 'note', 'notes', 'remarks', 'remark'] },
  { key: 'contactName',  header: 'Contact Name', aliases: ['contactname', 'contact', 'contactperson', 'person'] },
  { key: 'contactPhone', header: 'Phone',        aliases: ['phone', 'contactno', 'contactnumber', 'phoneno', 'phonenumber', 'mobile', 'telephone', 'tel'] },
  { key: 'designation',  header: 'Designation',  aliases: ['designation', 'title', 'role', 'position', 'jobtitle'] },
  { key: 'headcount',    header: 'Headcount',    aliases: ['headcount', 'employees', 'employeecount', 'noofemployees', 'staff', 'numberofemployees'] },
]

const squash = (h) => String(h ?? '').replace(/^\uFEFF/, '').toLowerCase().replace(/[^a-z0-9]/g, '')

export function parseCsvText(text) {
  const src = String(text ?? '').replace(/^\uFEFF/, '')
  const res = Papa.parse(src, { header: true, skipEmptyLines: 'greedy', transformHeader: (h) => String(h).trim() })
  return {
    headers: res.meta.fields ?? [],
    rows: res.data ?? [],
    errors: (res.errors ?? []).filter((e) => e.code !== 'TooFewFields' && e.code !== 'TooManyFields')
                              .map((e) => `Row ${(e.row ?? 0) + 2}: ${e.message}`),
  }
}

/** → { company: 'Company Name', category: null, … }   (the CSV header used per field) */
export function mapProspectHeaders(headers) {
  const used = new Set(); const map = {}
  for (const col of CSV_COLUMNS) {
    const hit = headers.find((h) => !used.has(h) && col.aliases.includes(squash(h)))
    map[col.key] = hit ?? null
    if (hit) used.add(hit)
  }
  return map
}

const blank = (v) => v === undefined || v === null || String(v).trim() === ''
const text  = (v) => (blank(v) ? null : String(v).trim())

/** A cell exported with a leading ' to defuse a formula comes back as typed. */
export const unguardCell = (v) => (typeof v === 'string' && /^'[=+\-@]/.test(v) ? v.slice(1) : v)

/** Digits with optional commas / spaces. Anything else is unreadable (-> null, flagged). */
export function parseHeadcountCell(raw) {
  if (blank(raw)) return { value: null, bad: false }
  const s = String(raw).replace(/[,\s]/g, '')
  if (!/^\d+$/.test(s)) return { value: null, bad: true }
  const n = parseInt(s, 10)
  return Number.isSafeInteger(n) && n <= 2147483647 ? { value: n, bad: false } : { value: null, bad: true }
}

export function analyzeRows(rawRows, map) {
  return rawRows.map((r, i) => {
    const get = (k) => (map[k] ? unguardCell(r[map[k]]) : undefined)
    const hc = parseHeadcountCell(get('headcount'))
    const company = text(get('company'))
    return {
      line: i + 2,                                   // spreadsheet row number (header is row 1)
      company,
      categoryText: text(get('category')),
      comment: text(get('comment')),
      contactName: text(get('contactName')),
      contactPhone: text(get('contactPhone')),
      designation: text(get('designation')),
      headcount: hc.value,
      headcountBad: hc.bad,
      key: company ? normalizeCompanyName(company) : '',
    }
  })
}

export const catKey = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

export function matchCategory(name, categories) {
  const k = catKey(name)
  if (!k) return null
  return categories.find((c) => catKey(c.name) === k) ?? null
}

/**
 * @param parsed  analyzeRows() output
 * @param o.categories   managed categories [{id,name,status}] (archived included, for matching)
 * @param o.defaultCategoryId   where rows with NO category text go (null = they are skipped)
 * @param o.resolutions  { [lower category text]: { action:'create' } | { action:'existing', categoryId } }
 * @param o.existingKeys Set of `${categoryId}|${key}` already in the database
 * @returns {{ ready, skipped, unknown, headcountBlanked, total }}
 *   ready:   [{ line, company, comment, …, categoryId | null, newCategory | null }]
 *   skipped: [{ line, company, reason }]
 *   unknown: [{ text, count }]  category texts matching nothing and not yet resolved
 */
export function planImport(parsed, { categories = [], defaultCategoryId = null, resolutions = {}, existingKeys = new Set() } = {}) {
  const ready = []; const skipped = []; const unknownCount = new Map()
  const seen = new Set(); let headcountBlanked = 0

  for (const r of parsed) {
    if (!r.company) { skipped.push({ line: r.line, company: '', reason: 'No company name' }); continue }

    let categoryId = null; let newCategory = null
    if (r.categoryText) {
      const hit = matchCategory(r.categoryText, categories)
      if (hit) categoryId = hit.id
      else {
        const res = resolutions[catKey(r.categoryText)]
        if (!res) {
          const k = catKey(r.categoryText)
          const cur = unknownCount.get(k) ?? { text: r.categoryText, count: 0 }
          cur.count += 1; unknownCount.set(k, cur)
          continue                                      // held until the user decides
        }
        if (res.action === 'create') newCategory = r.categoryText.replace(/\s+/g, ' ').trim()
        else categoryId = res.categoryId
      }
    } else {
      if (!defaultCategoryId) { skipped.push({ line: r.line, company: r.company, reason: 'No category' }); continue }
      categoryId = defaultCategoryId
    }

    const bucket = categoryId ?? `new:${catKey(newCategory)}`
    const dupKey = `${bucket}|${r.key}`
    if (seen.has(dupKey))                         { skipped.push({ line: r.line, company: r.company, reason: 'Duplicate in this file' }); continue }
    if (categoryId && existingKeys.has(dupKey))   { skipped.push({ line: r.line, company: r.company, reason: 'Already in this category' }); continue }
    seen.add(dupKey)

    if (r.headcountBad) headcountBlanked += 1
    ready.push({ ...r, categoryId, newCategory })
  }

  return { ready, skipped, unknown: [...unknownCount.values()], headcountBlanked, total: parsed.length }
}

// ── Export ────────────────────────────────────────────────────────────────────

/** Neutralise a cell that a spreadsheet would run as a formula. */
export function exportCell(v) {
  if (v === null || v === undefined) return ''
  let s = String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** rows = app-shaped prospects. Same columns as the import. */
export function prospectsToCsv(rows) {
  const head = CSV_COLUMNS.map((c) => c.header).join(',')
  const body = rows.map((p) => [
    p.company, p.categoryName, p.comment, p.contactName, p.contactPhone, p.designation, p.headcount,
  ].map(exportCell).join(','))
  return [head, ...body].join('\r\n')
}

export const importTemplateCsv = () => `${CSV_COLUMNS.map((c) => c.header).join(',')}\r\n`
