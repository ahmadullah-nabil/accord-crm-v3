// ─── ImportModal — CSV import wizard (design-reference/import-dialog.html)  ───────────────────────────────────
//
// Props:
//   entityType  'lead' | 'contact' | 'client'
//   onClose     () => void
//   onSuccess   (count: number) => void   — called after successful import
//
// Steps (the code keeps its five stages; the design's three-step indicator groups them):
//   Choose file = stage 0 (upload) + stage 1 (map columns, not drawn)
//   Check       = stage 2: validation AND the duplicate check, run together, one result
//   Import      = stage 4: result summary
// The design's "When a company already exists" choice sits on the upload stage (leads only). The importer only has
// "skip" (default) or "import anyway" (soft matches only), so those are the two options; "Update it" has no code behind it.

import React, { useState, useCallback, useRef } from 'react'
import {
  parseCSV, autoMapColumns, validateRows, validateLeadRows, detectDuplicates,
  importLeads, importContacts,
  LEAD_IMPORT_FIELDS, CONTACT_IMPORT_FIELDS,
  downloadTemplate,
} from '../../services/importService.js'
import { autoMapLeadColumns } from '../../lib/leadImport.js'
import {
  CLIENT_IMPORT_FIELDS, autoMapClientColumns, validateClientRows, ignoredClientColumns,
  importClients, downloadClientTemplate,
} from '../../services/clientImport.js'
import { useAuthStore }        from '../../stores/authStore.js'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { Spinner }             from '../ui/Spinner.jsx'
import { Modal, ModalBody }    from '../ui/Modal.jsx'
import { SELECT_ARROW }        from '../ui/FormKit.jsx'

// ── Step indicator (design: 28px circles, 13.5px labels) ─────────────────────
const STEPS = ['Choose file', 'Check', 'Import']
const STEP_OF = { 0: 0, 1: 0, 2: 1, 4: 2 }   // code stage -> indicator step

export function StepBar({ stage }) {
  const current = STEP_OF[stage] ?? 0
  return (
    <div className="flex gap-6" aria-label={`Step ${current + 1} of 3: ${STEPS[current]}`}>
      {STEPS.map((label, i) => (
        <div key={label} className="flex gap-2.5 items-center">
          <span className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[13px]
            ${i <= current ? 'bg-teal-600 text-white' : 'bg-chip-grey-bg text-chip-grey'}`}>{i + 1}</span>
          <span className={`text-ds-13.5 ${i === current ? 'font-bold' : 'font-medium'}`}>{label}</span>
        </div>
      ))}
    </div>
  )
}

export const chip = (tone) => `badge ${{ green: 'bg-chip-green-bg text-chip-green', amber: 'bg-chip-amber-bg text-chip-amber', red: 'bg-chip-red-bg text-chip-red' }[tone]}`

// step104: a titled list inside the lead import result (kept; not drawn)
function ResultList({ tone, title, items }) {
  const c = tone === 'red' ? ['border-[#F4C7C3]', 'bg-chip-red-bg', 'text-chip-red'] : ['border-[#F0D9A8]', 'bg-chip-amber-bg', 'text-chip-amber']
  return (
    <div className={`border ${c[0]} rounded-xl overflow-hidden`}>
      <div className={`${c[1]} px-4 py-2`}><span className={`text-ds-12.5 font-semibold ${c[2]}`}>{title}</span></div>
      <div className="max-h-[160px] overflow-y-auto divide-y divide-gray-200">
        {items.map((t, i) => <p key={i} className="px-4 py-1.5 bg-white text-ds-12.5 text-gray-600">{t}</p>)}
      </div>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
// Presentation only: the importer reports a blank required column as: "Name" is required. Show it the way the design writes it
// ("Row 14: name is empty."). The rule itself (which columns are required) is the importer's, unchanged.
const errorText = (e) => { const m = /^"(.+)" is required$/.exec(e); return m ? `${m[1].toLowerCase()} is empty` : e }

export function ImportModal({ entityType, onClose, onSuccess }) {
  const user   = useAuthStore((s) => s.user)
  const { names: memberNames, members } = useAssignableMembers()
  const { allModules } = useOrgModules()   // step077: managed names (archived too, so old CSVs still match)
  const moduleNames = allModules.map((m) => m.name)

  const isClient     = entityType === 'client'
  const importFields  = isClient ? CLIENT_IMPORT_FIELDS
                     : entityType === 'lead' ? LEAD_IMPORT_FIELDS : CONTACT_IMPORT_FIELDS
  const entityLabel   = isClient ? 'clients' : entityType === 'lead' ? 'leads' : 'contacts'

  const [step,        setStep]        = useState(0)
  const [file,        setFile]        = useState(null)
  const [csvData,     setCsvData]     = useState(null)   // { headers, rows, parseErrors }
  const [columnMap,   setColumnMap]   = useState({})
  const [validation,  setValidation]  = useState(null)   // { valid, invalid }
  const [dedupeResult, setDedupeResult] = useState(null) // { unique, duplicates }
  const [includeDups, setIncludeDups] = useState(false)  // include duplicates anyway
  const [result,      setResult]      = useState(null)   // { imported, failed }
  const [isWorking,   setIsWorking]   = useState(false)
  const [error,       setError]       = useState('')

  const dropRef = useRef(null)

  // ── Step 1: File upload ─────────────────────────────────────────────────────
  const handleFile = useCallback(async (f) => {
    if (!f || !f.name.endsWith('.csv')) {
      setError('Please select a .csv file.')
      return
    }
    setError('')
    setFile(f)
    setIsWorking(true)
    try {
      const parsed = await parseCSV(f)
      setCsvData(parsed)
      setColumnMap(isClient
        ? autoMapClientColumns(parsed.headers)
        : entityType === 'lead'
          ? autoMapLeadColumns(parsed.headers, importFields)   // step104: exact first, so Source ≠ Source Detail
          : autoMapColumns(parsed.headers, importFields))
      setStep(1)
    } catch (err) {
      setError(err.message)
    } finally {
      setIsWorking(false)
    }
  }, [importFields, isClient, entityType])

  // ── Step 2: Column mapping ──────────────────────────────────────────────────
  const handleMap = () => {
    setIsWorking(true)
    setError('')
    // step071 — clients use the lenient validator: a bad VALUE never skips a row.
    const res = isClient
      ? validateClientRows(csvData.rows, columnMap, members, moduleNames)
      : entityType === 'lead'
      ? validateLeadRows(csvData.rows, columnMap, importFields, memberNames, moduleNames)   // step072: lenient, returns notes
      : validateRows(csvData.rows, columnMap, importFields, memberNames)
    setValidation(res)
    handleDeduplicate(res)   // design: ONE "Check" step = validation + duplicate check
  }

  // ── Step 3 → 4: Deduplicate ─────────────────────────────────────────────────
  const handleDeduplicate = async (validation) => {
    setIsWorking(true)
    setError('')
    // Clients have no email/phone to match on; every valid row is new.
    if (isClient) {
      setDedupeResult({ unique: validation.valid, duplicates: [] })
      setStep(2)
      setIsWorking(false)
      return
    }
    try {
      const table  = entityType === 'lead' ? 'leads' : 'contacts'
      const result = await detectDuplicates(validation.valid, table)
      setDedupeResult(result)
      setStep(2)
    } catch (err) {
      setError(err.message)
    } finally {
      setIsWorking(false)
    }
  }

  // ── Step 5: Import ──────────────────────────────────────────────────────────
  const handleImport = async () => {
    setIsWorking(true)
    setError('')
    try {
      // step104: a company-name match is never importable (no second lead, no second History).
      const rowsToImport = includeDups
        ? [...dedupeResult.unique, ...dedupeResult.duplicates.filter((d) => !d.hard).map((d) => d.row)]
        : dedupeResult.unique

      const fn     = isClient ? importClients : entityType === 'lead' ? importLeads : importContacts
      const out    = await fn(rowsToImport, user, { members })
      // step104 (leads): skipped duplicates + the warnings of the rows that were imported
      let result = out
      if (entityType === 'lead') {
        const imp = new Set(rowsToImport.map((r) => r._idx))
        result = {
          ...out,
          skipped: dedupeResult.duplicates.filter((d) => d.hard || !includeDups),
          warnings: (validation?.notes ?? []).filter((n) => imp.has(n.row)),
        }
      }
      setResult(result)
      setStep(4)
      if (result.imported > 0) onSuccess?.(result.imported)
    } catch (err) {
      setError(err.message)
    } finally {
      setIsWorking(false)
    }
  }

  // ── Drag/drop ───────────────────────────────────────────────────────────────
  const onDrop = useCallback((e) => {
    e.preventDefault()
    const f = e.dataTransfer.files[0]
    if (f) handleFile(f)
  }, [handleFile])

  // ── Render ──────────────────────────────────────────────────────────────────
  const dupCount = dedupeResult ? dedupeResult.duplicates.length : 0
  const importCount = dedupeResult
    ? (includeDups ? dedupeResult.unique.length + dedupeResult.duplicates.filter((d) => !d.hard).length : dedupeResult.unique.length)
    : 0
  const pickFile = () => document.getElementById('csv-file-input').click()
  // step117a: old columns that are accepted but not imported (Employees Covered), named in the mapping step and the check.
  const ignoredCols = isClient && csvData ? ignoredClientColumns(csvData.headers) : []
  const canChoose = !isClient && entityType === 'lead'   // only the lead importer has a duplicate choice

  const footer = (
    <>
      {step === 0 && (
        <>
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
          <button type="button" onClick={pickFile} className="btn-primary" disabled={isWorking}>
            {isWorking ? <Spinner size="sm" color="white" /> : 'Check file'}
          </button>
        </>
      )}
      {step === 1 && (
        <>
          <button type="button" onClick={() => setStep(0)} disabled={isWorking} className="btn-secondary">Back</button>
          <button type="button" onClick={handleMap} className="btn-primary" disabled={isWorking}>
            {isWorking ? <Spinner size="sm" color="white" /> : 'Check file'}
          </button>
        </>
      )}
      {step === 2 && (
        <>
          <button type="button" onClick={() => setStep(1)} disabled={isWorking} className="btn-secondary">Back</button>
          <button type="button" onClick={handleImport} className="btn-primary"
                  disabled={isWorking || (dedupeResult?.unique.length === 0 && !includeDups) || !validation?.valid.length}>
            {isWorking ? <><Spinner size="sm" color="white" /> Importing…</> : `Import ${importCount} ${entityLabel}`}
          </button>
        </>
      )}
      {step === 4 && <button type="button" onClick={onClose} className="btn-primary">Done</button>}
    </>
  )

  return (
    <Modal open onClose={onClose} size="lg" title={`Import ${entityLabel}`} footer={footer}>
      <ModalBody>
        <div className="flex flex-col gap-[18px]">
          <StepBar stage={step} />

          {/* ── STAGE 0: Upload ── */}
          {step === 0 && (
            <>
              <div
                ref={dropRef}
                onDragOver={(e) => e.preventDefault()}
                onDrop={onDrop}
                className="border-2 border-dashed border-gray-300 rounded-3xl p-9 text-center bg-gray-50"
              >
                <div className="font-bold">Drop a CSV file here</div>
                <div className="text-gray-500 text-ds-13.5 mt-1 mb-3.5">or choose one from your computer.</div>
                <button type="button" onClick={pickFile} className="btn-secondary">Choose file</button>
                <input id="csv-file-input" type="file" accept=".csv" className="sr-only"
                       onChange={(e) => handleFile(e.target.files[0])} />
              </div>

              {file && (
                <div className="text-ds-13.5 text-gray-700">{file.name} ({(file.size / 1024).toFixed(1)} KB)</div>
              )}

              <div className="text-ds-13.5">
                <button type="button" onClick={() => (isClient ? downloadClientTemplate() : downloadTemplate(entityType))}
                        className="font-semibold text-teal-700 underline">Download the template</button>
                . Old columns such as Group or Team lead are ignored, not rejected.
              </div>

              {canChoose && (
                <div className="flex flex-col gap-1.5 min-w-0" role="radiogroup" aria-label="When a company already exists">
                  <span className="label-base !mb-0">When a company already exists</span>
                  <div className="flex gap-2.5 flex-wrap">
                    {[[false, 'Skip it'], [true, 'Import anyway']].map(([val, label]) => (
                      <button key={label} type="button" role="radio" aria-checked={includeDups === val} onClick={() => setIncludeDups(val)}
                              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-ds-13.5
                                ${includeDups === val ? 'border-teal-600 bg-teal-50 font-semibold text-teal-800' : 'border-gray-300 bg-white font-medium text-gray-700'}`}>
                        <span className={`w-4 h-4 rounded-full border-2 box-border ${includeDups === val ? 'border-teal-600 bg-[radial-gradient(#0E7C6B_45%,#fff_50%)]' : 'border-faint bg-white'}`} />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {error && <ErrorBanner message={error} />}
            </>
          )}

          {/* ── STAGE 1: Map columns (not drawn; kept) ── */}
          {step === 1 && csvData && (
            <>
              <p className="text-ds-13.5 text-gray-500">
                Match your CSV columns to the correct CRM fields.
                {!isClient && <span className="text-chip-red ml-1">* Required</span>}
                {isClient && <span className="ml-1">Every field is optional; unknown columns are ignored.</span>}
              </p>
              <div className="border border-gray-200 rounded-3xl overflow-hidden">
                {importFields.map((field, i) => {
                  const currentHeader = Object.entries(columnMap).find(([, v]) => v === field.key)?.[0] ?? ''
                  return (
                    <div key={field.key} className={`flex items-center gap-4 px-4 py-2.5 bg-white ${i ? 'border-t border-gray-200' : ''}`}>
                      <div className="w-36 flex-shrink-0 text-ds-13 font-semibold">
                        {field.label}
                        {field.required && <span className="text-chip-red ml-0.5">*</span>}
                      </div>
                      <select
                        className={`input-base ${SELECT_ARROW}`}
                        value={currentHeader}
                        aria-label={`CSV column for ${field.label}`}
                        onChange={(e) => {
                          const newHeader = e.target.value
                          setColumnMap((prev) => {
                            const next = { ...prev }
                            Object.keys(next).forEach((h) => { if (next[h] === field.key) next[h] = '' })
                            if (newHeader) next[newHeader] = field.key
                            return next
                          })
                        }}
                      >
                        <option value="">— Skip this field —</option>
                        {csvData.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                      </select>
                    </div>
                  )
                })}
              </div>
              {ignoredCols.map((c) => <p key={c.header} className="text-ds-13 text-chip-amber" data-testid="ignored-column">{c.message}</p>)}
              <p className="text-ds-12.5 text-gray-500">
                {csvData.rows.length} rows in file · {csvData.parseErrors.length} parse warnings
              </p>
              {error && <ErrorBanner message={error} />}
            </>
          )}

          {/* ── STAGE 2: Check = validation + duplicates ── */}
          {step === 2 && validation && dedupeResult && (
            <div className="bg-white border border-gray-200 rounded-3xl p-5 flex flex-col gap-3">
              <div className="font-bold text-base">Check result</div>
              <div className="flex gap-3 flex-wrap">
                <span className={chip('green')}>{importCount} ready</span>
                {dupCount > 0 && (
                  <span className={chip('amber')}>
                    {dupCount} duplicate{dupCount === 1 ? '' : 's'}, {includeDups && dedupeResult.duplicates.some((d) => !d.hard) ? 'imported anyway' : 'skipped'}
                  </span>
                )}
                {validation.invalid.length > 0 && (
                  <span className={chip('red')}>{validation.invalid.length} error{validation.invalid.length === 1 ? '' : 's'}</span>
                )}
              </div>

              {ignoredCols.map((c) => <p key={c.header} className="text-ds-13 text-chip-amber" data-testid="ignored-column">{c.message}</p>)}

              {validation.invalid.length > 0 && (
                <div className="text-ds-13.5 text-chip-red max-h-40 overflow-y-auto">
                  {validation.invalid.map((row) => (
                    <span key={row._idx}>Row {row._idx}: {row.errors.map(errorText).join('; ')}. </span>
                  ))}
                </div>
              )}

              {validation.valid.length === 0 && (
                <ErrorBanner message="No valid rows to import. Fix the errors above and re-upload your CSV." />
              )}

              {/* Kept, not drawn: adjusted values and which records matched. */}
              {validation.notes?.length > 0 && (
                <details className="text-ds-13">
                  <summary className="cursor-pointer text-gray-500">
                    {validation.notes.length} value{validation.notes.length !== 1 ? 's were' : ' was'} left blank or adjusted (the rows are still imported)
                  </summary>
                  <div className="mt-1 max-h-[200px] overflow-y-auto text-gray-600">
                    {validation.notes.map((n, i) => (
                      <p key={i}><span className="font-semibold">Row {n.row}</span>{n.label ? ' · ' + n.label : ''} · {n.field}: {n.message}</p>
                    ))}
                  </div>
                </details>
              )}
              {dupCount > 0 && (
                <details className="text-ds-13">
                  <summary className="cursor-pointer text-gray-500">These records already exist (matched by company name, email or phone)</summary>
                  <div className="mt-1 max-h-[200px] overflow-y-auto text-gray-600">
                    {dedupeResult.duplicates.map(({ row, matchedOn, converted }, i) => (
                      <p key={i}>
                        <span className="font-semibold">{row.company || row.name}</span>
                        {' · '}{matchedOn === 'company' ? (converted ? 'already exists (converted to a client), skipped' : 'already exists, skipped') : (row.email || row.phone)}
                        {' · '}{matchedOn} match
                      </p>
                    ))}
                  </div>
                </details>
              )}

              {error && <ErrorBanner message={error} />}
            </div>
          )}

          {/* ── STAGE 4: Result ── */}
          {step === 4 && result && (
            <div className="bg-white border border-gray-200 rounded-3xl p-5 flex flex-col gap-3">
              <div className="font-bold text-base">Import complete</div>
              <div className="flex gap-3 flex-wrap">
                <span className={chip(result.imported > 0 ? 'green' : 'amber')}>
                  {result.imported} record{result.imported !== 1 ? 's' : ''} imported
                </span>
                {result.failed.length > 0 && <span className={chip('red')}>{result.failed.length} failed</span>}
              </div>
              {result.failed.length > 0 && (
                <div className="text-ds-13.5 text-chip-red">{result.failed.length} row{result.failed.length !== 1 ? 's' : ''} failed — check the data and re-import</div>
              )}
              {entityType === 'lead' && result.history && (
                <div className="flex gap-3 flex-wrap">
                  <span className={chip('green')}>{result.imported} leads created</span>
                  <span className={chip('green')}>{result.history.notes} History notes created</span>
                  <span className={chip('green')}>{result.history.tasks} follow-up tasks created</span>
                  <span className={chip('amber')}>{result.history.overdue} of those overdue</span>
                </div>
              )}
              {entityType === 'lead' && result.history && (
                <>
                  {result.skipped?.length > 0 && (
                    <ResultList tone="amber" title={`${result.skipped.length} row${result.skipped.length !== 1 ? 's' : ''} skipped as duplicates (already exist)`}
                      items={result.skipped.map((d) => `Row ${d.row._idx} · ${d.row.company || d.row.name}${d.inFile ? ' · repeated in this file' : ''}${d.converted ? ' · already exists (converted to a client)' : ''}`)} />
                  )}
                  {result.history.failures.length > 0 && (
                    <ResultList tone="red" title={`${result.history.failures.length} History or follow-up item${result.history.failures.length !== 1 ? 's' : ''} could not be saved (the leads were kept)`}
                      items={result.history.failures.map((f) => `${f.label} · ${f.what}: ${f.error}`)} />
                  )}
                  {result.warnings?.length > 0 && (
                    <ResultList tone="amber" title={`${result.warnings.length} warning${result.warnings.length !== 1 ? 's' : ''} (the rows were still imported)`}
                      items={result.warnings.map((n) => `Row ${n.row} · ${n.label || 'Unnamed'} · ${n.field}: ${n.message}`)} />
                  )}
                </>
              )}
              {result.failed.length > 0 && (
                <div className="border border-[#F4C7C3] rounded-xl divide-y divide-gray-200 max-h-[160px] overflow-y-auto">
                  {result.failed.map(({ row, error }, i) => (
                    <div key={i} className="px-4 py-2">
                      <p className="text-ds-13 font-medium">{row.name}</p>
                      <p className="text-ds-12.5 text-chip-red">{error}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </ModalBody>
    </Modal>
  )
}

// ── Small helpers ─────────────────────────────────────────────────────────────
function ErrorBanner({ message }) {
  return (
    <div role="alert" className="px-4 py-3 rounded-xl border border-[#F4C7C3] bg-chip-red-bg text-chip-red text-ds-13.5">
      {message}
    </div>
  )
}
