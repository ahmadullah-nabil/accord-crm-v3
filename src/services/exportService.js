// ─── Export Service ───────────────────────────────────────────────────────────
//
// RBAC-aware CSV export for Leads, Contacts, and Opportunities.
//
// All data is fetched through the existing service functions which use the
// authenticated user's JWT → RLS applies automatically → exported records
// are exactly what the user is permitted to see.
//
// No server-side export endpoint needed; the CSV is constructed in the browser
// from the already-fetched data and downloaded via a Blob URL.

import { getLeads }         from './leadsService.js'
import { getContacts }      from './contactsService.js'
import { getOpportunities } from './opportunitiesService.js'
import { getClients }       from './clientsService.js'
import { monthlyAmount } from '../lib/clientPricing.js'
import { todayLocal } from '../lib/dates.js'
import { LEADS_STAGE_ENABLED } from '../lib/leadsConfig.js'
import { sourceText } from '../lib/leadValue.js'
import { leadStatusLabel } from '../lib/leadStatus.js'
import { buildXlsx, XLSX_MIME } from '../lib/xlsxWrite.js'
import { useUserPrefsStore } from '../stores/userPrefsStore.js'

// ── CSV builder ───────────────────────────────────────────────────────────────

function escapeCsvCell(value) {
  if (value === null || value === undefined) return ''
  const str = String(value)
  // Wrap in quotes if contains comma, newline, or quote
  if (str.includes(',') || str.includes('\n') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function rowToCsv(fields, record) {
  return fields.map((f) => {
    const raw = record[f.key]
    // step067 — a field may supply its own formatter. Needed the moment an
    // ARRAY column is exported: String(['Payroll','Leave']) is "Payroll,Leave",
    // which escapeCsvCell then wraps in quotes and Excel shows correctly — but
    // re-importing it reads as ONE value containing a comma. Joining with a
    // semicolon keeps the two apart in both directions.
    return escapeCsvCell(f.format ? f.format(raw, record) : raw)
  }).join(',')
}

function buildCsvString(fields, records) {
  const header = fields.map((f) => f.header).join(',')
  const rows   = records.map((r) => rowToCsv(fields, r))
  return [header, ...rows].join('\n')
}

function triggerDownload(csvString, filename) {
  const bom  = '\uFEFF'   // BOM for Excel UTF-8 compatibility
  const blob = new Blob([bom + csvString], { type: 'text/csv;charset=utf-8;' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href     = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// ── Field definitions ─────────────────────────────────────────────────────────

const LEAD_EXPORT_FIELDS = [
  { key: 'name',         header: 'Name'          },
  { key: 'designation',  header: 'Designation'    },   // step076
  { key: 'company',      header: 'Company'        },
  { key: 'headcount',    header: 'Headcount'      },   // step078
  { key: 'email',        header: 'Email'          },
  { key: 'phone',        header: 'Phone'          },
  // step076: no Stage column while LEADS_STAGE_ENABLED is false.
  ...(LEADS_STAGE_ENABLED ? [{ key: 'stage', header: 'Stage' }] : []),
  { key: 'priority',     header: 'Priority'       },
  { key: 'source',       header: 'Source'         },   // step104: the plain source; the text is in Source Detail
  { key: 'sourceOther',  header: 'Source Detail'  },
  { key: 'value',        header: 'Est. value'     },   // step072: derived, OTC + 12 × MMC
  // step067 — three money columns, deliberately. Value is the pipeline figure;
  // OTC and MMC are what was actually quoted. A spreadsheet that collapses
  // them cannot answer "what is our monthly recurring revenue if these close".
  { key: 'otc',          header: 'OTC'            },
  { key: 'mmc',          header: 'MMC'            },   // step104: plain headers so the file re-imports
  { key: 'recurringType', header: 'Recurring Type', format: (v) => (v === 'amc' ? 'AMC' : 'MMC') },
  { key: 'amc',          header: 'AMC'            },   // step075: 034 added the column; the export lacked it
  { key: 'scopeOfCustomization', header: 'Scope of Customization' },
  { key: 'assignee',     header: 'Assignee'       },
  { key: 'status',       header: 'Lead Status',   format: (v) => leadStatusLabel(v) },   // step099: the label
  { key: 'notes',        header: 'Notes'          },
  // step067. "Which open leads want Payroll" is a spreadsheet question before
  // it is ever a dashboard one, so the column has to leave the app.
  { key: 'modules',      header: 'Modules',
    format: (v) => (Array.isArray(v) ? v.join('; ') : '') },
  { key: 'createdAt',    header: 'Created Date'   },
  { key: 'lastActivity', header: 'Last Activity'  },
]

const CONTACT_EXPORT_FIELDS = [
  { key: 'name',        header: 'Name'         },
  { key: 'company',     header: 'Company'      },
  { key: 'designation', header: 'Designation'  },
  { key: 'email',       header: 'Email'        },
  { key: 'phone',       header: 'Phone'        },
  { key: 'type',        header: 'Type'         },
  { key: 'status',      header: 'Status'       },
  { key: 'assignee',    header: 'Assignee'     },
  { key: 'address',     header: 'Address'      },
  { key: 'website',     header: 'Website'      },
  { key: 'notes',       header: 'Notes'        },
  { key: 'createdAt',   header: 'Created Date' },
]

const OPPORTUNITY_EXPORT_FIELDS = [
  { key: 'title',             header: 'Title'           },
  { key: 'company',           header: 'Company'         },
  { key: 'stage',             header: 'Stage'           },
  { key: 'value',             header: 'Value'           },
  { key: 'probability',       header: 'Probability (%)'  },
  { key: 'expectedRevenue',   header: 'Expected Revenue' },
  { key: 'expectedCloseDate', header: 'Expected Close'   },
  { key: 'assignee',          header: 'Assignee'         },
  { key: 'email',             header: 'Email'            },
  { key: 'phone',             header: 'Phone'            },
  { key: 'notes',             header: 'Notes'            },
  { key: 'createdAt',         header: 'Created Date'     },
]

// step071 — the SAME columns the importer accepts (clientImport.js), plus the
// CALCULATED Monthly Amount from lib/clientPricing.js — the one helper the list,
// record and summary use. A blank is an empty cell, never "null" or "NaN".
const yn  = (v) => (v === true ? 'Yes' : v === false ? 'No' : '')
const PRICING_TEXT = { per_employee: 'Per employee', fixed: 'Fixed' }
const CLIENT_EXPORT_FIELDS = [
  { key: 'name',             header: 'Company' },
  { key: 'clientGroup',      header: 'Client Group' },
  { key: 'assignee',         header: 'Team Lead' },
  { key: 'headcount',        header: 'Headcount' },
  { key: 'status',           header: 'Client Status' },
  { key: 'visit',            header: 'Visit' },
  { key: 'signingCeremony',  header: 'Signing Ceremony' },
  { key: 'signingDate',      header: 'Signing Date' },
  { key: 'paymentStatus',    header: 'Payment Status' },
  { key: 'modules',          header: 'Modules Used', format: (v) => (Array.isArray(v) ? v.join(', ') : '') },
  { key: 'registeredPf',     header: 'Registered PF', format: yn },
  { key: 'registeredGf',     header: 'Registered GF', format: yn },
  { key: 'usesFundMgmt',     header: 'Using AccordHRM for Fund Management', format: yn },
  { key: 'pricingModel',     header: 'Pricing Model', format: (v) => PRICING_TEXT[v] ?? '' },
  { key: 'ratePerEmployee',  header: 'Rate Per Employee' },
  { key: 'fixedFee',         header: 'Fixed Fee' },
  { key: 'monthlyOverride',  header: 'Monthly Override' },
  { key: 'currency',         header: 'Currency' },
  { key: 'otc',              header: 'OTC' },
  { key: 'monthly',          header: 'Monthly Amount', format: (_v, c) => monthlyAmount(c).amount ?? '' },
  { key: 'notes',            header: 'Notes' },
]

// ── Date-stamped filename helper ──────────────────────────────────────────────
function filename(entity, ext = 'csv') {
  const date = todayLocal()
  return `accord-crm-${entity}-export-${date}.${ext}`
}

// step118: Settings → Preferences → Default export format decides what every Export button downloads.
export const exportFormat = () => useUserPrefsStore.getState().preferences.exportFormat

/** The table as rows of values (header first), each field's own formatter applied. Numbers stay numbers. */
export function tableRows(fields, records) {
  return [fields.map((f) => f.header), ...records.map((r) => fields.map((f) => { const v = f.format ? f.format(r[f.key], r) : r[f.key]; return v === null || v === undefined ? '' : v }))]
}

function deliver(fields, data, entity, format = exportFormat()) {
  if (format === 'xlsx') {
    const blob = new Blob([buildXlsx(tableRows(fields, data), entity[0].toUpperCase() + entity.slice(1))], { type: XLSX_MIME })
    const url = URL.createObjectURL(blob); const a = document.createElement('a')
    a.href = url; a.download = filename(entity, 'xlsx'); document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url)
    return
  }
  triggerDownload(buildCsvString(fields, data), filename(entity))
}

// ── Public export functions ───────────────────────────────────────────────────

/**
 * Export all leads visible to the current user.
 * RLS in Supabase ensures only permitted records are returned by getLeads().
 */
export async function exportLeads(records = null) {
  // If records are provided (e.g. pre-filtered from the page), use them.
  // Otherwise fetch fresh from Supabase (RLS scoped).
  const data = records ?? await getLeads()   // step104: source stays plain; Source Detail is its own column
  deliver(LEAD_EXPORT_FIELDS, data, 'leads')
  return data.length
}

export async function exportContacts(records = null) {
  const data = records ?? await getContacts()
  deliver(CONTACT_EXPORT_FIELDS, data, 'contacts')
  return data.length
}

export async function exportOpportunities(records = null) {
  const data = records ?? await getOpportunities()
  deliver(OPPORTUNITY_EXPORT_FIELDS, data, 'opportunities')
  return data.length
}

export async function exportClients(records = null) {
  const data = records ?? await getClients()
  deliver(CLIENT_EXPORT_FIELDS, data, 'clients')
  return data.length
}
