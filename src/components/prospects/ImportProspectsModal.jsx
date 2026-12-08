// ─── ImportProspectsModal ─────────────────────────────────────────────────────
// step087. CSV import: choose file → Validate → import in chunks → result.
//
// Validate shows rows ok, skipped (with reasons), unreadable headcounts (kept
// blank) and unknown categories; for each unknown category the user picks "create
// it" (Admin only — creating categories is an Admin write) or an existing one.
// Rows with no category text (or a file with no Category column) go to the one
// category chosen at the top. Duplicates by normalised name within a category —
// in the file or already saved — are skipped, never overwritten. Re-running the
// same file is safe: the database's unique rule ignores rows that already exist.
import React, { useMemo, useRef, useState } from 'react'
import { Upload, Download } from 'lucide-react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError } from '../ui/FormKit.jsx'
import { useProspectCategories, useImportProspects } from '../../hooks/useProspects.js'
import { useImportRefresh } from '../../hooks/useImportRefresh.js'
import { fetchExistingKeys, createCategory } from '../../services/prospectsService.js'
import {
  parseCsvText, mapProspectHeaders, analyzeRows, planImport, importTemplateCsv, catKey,
} from '../../lib/prospectImport.js'
import { downloadCsv } from '../../lib/downloadCsv.js'
import { useAuthStore } from '../../stores/authStore.js'
import { isAdmin } from '../../lib/permissions.js'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'

export function ImportProspectsModal({ open, onClose, visibleCount = 0 }) {
  useFocusTrap(open)
  const user = useAuthStore((s) => s.user)
  const admin = isAdmin(user)
  const { all, active } = useProspectCategories()
  const importM = useImportProspects()
  const { afterImport, onClosed } = useImportRefresh('prospects')
  const fileRef = useRef(null)

  const [stage, setStage] = useState('pick')           // pick | validate | importing | done
  const [fileName, setFileName] = useState('')
  const [parsed, setParsed] = useState([])
  const [hasCategoryCol, setHasCategoryCol] = useState(false)
  const [existingKeys, setExistingKeys] = useState(new Set())
  const [defaultCategoryId, setDefaultCategoryId] = useState('')
  const [resolutions, setResolutions] = useState({})
  const [error, setError] = useState('')
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [result, setResult] = useState(null)

  const plan = useMemo(
    () => planImport(parsed, { categories: all, defaultCategoryId: defaultCategoryId || null, resolutions, existingKeys }),
    [parsed, all, defaultCategoryId, resolutions, existingKeys],
  )
  const needsDefault = parsed.some((r) => r.company && !r.categoryText)

  if (!open) return null

  const reset = () => {
    setStage('pick'); setFileName(''); setParsed([]); setResolutions({}); setDefaultCategoryId('')
    setError(''); setResult(null); setExistingKeys(new Set()); importM.reset()
    if (fileRef.current) fileRef.current.value = ''
  }
  const close = () => { reset(); onClose(); onClosed() }   // step101: page 1 + top, only after a successful import

  const onFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    try {
      const text = await file.text()
      const { headers, rows, errors } = parseCsvText(text)
      const map = mapProspectHeaders(headers)
      if (!map.company) { setError('No "Company" column found. The first row must contain headers such as Company, Category, Comment…'); return }
      if (rows.length === 0) { setError('The file has no data rows.'); return }
      if (errors.length) setError(`Some lines could not be read: ${errors.slice(0, 2).join(' · ')}`)
      setParsed(analyzeRows(rows, map)); setHasCategoryCol(Boolean(map.category)); setFileName(file.name)
      setExistingKeys(await fetchExistingKeys(all.map((c) => c.id)))
      setStage('validate')
    } catch (err) {
      setError(err.message || 'Could not read the file.')
    }
  }

  const setRes = (text, value) => setResolutions((r) => {
    const n = { ...r }
    if (!value) delete n[catKey(text)]
    else n[catKey(text)] = value === 'create' ? { action: 'create' } : { action: 'existing', categoryId: value }
    return n
  })

  const run = async () => {
    setError(''); setStage('importing')
    try {
      // 1. categories the user chose to create (Admin)
      const idByName = new Map()
      for (const name of new Set(plan.ready.filter((r) => r.newCategory).map((r) => r.newCategory))) {
        const k = catKey(name)
        if (!idByName.has(k)) idByName.set(k, (await createCategory(name)).id)
      }
      const rows = plan.ready.map((r) => ({ ...r, categoryId: r.categoryId ?? idByName.get(catKey(r.newCategory)) }))
      setProgress({ done: 0, total: rows.length })
      const out = await importM.mutateAsync({ rows, onProgress: (done, total) => setProgress({ done, total }) })
      setResult({ ...out, skipped: plan.skipped, blanked: plan.headcountBlanked })
      // step101: reload the list, category tab counts, totals and dependent numbers now (full or partial).
      if (out.saved > 0) afterImport(out.saved, visibleCount)
      setStage('done')
    } catch (err) {
      setError(err.message || 'Import failed.')
      setStage('validate')
    }
  }

  const canRun = plan.ready.length > 0 && plan.unknown.length === 0 && !(needsDefault && !defaultCategoryId)
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0

  return (
    <Modal open onClose={stage === 'importing' ? undefined : close} closeOnBackdrop={stage !== 'importing'} size="lg" title="Import prospects"
      footer={
        stage === 'validate' ? (
          <>
            <button type="button" className="btn-secondary mr-auto" onClick={reset}>Choose another file</button>
            <button type="button" className="btn-secondary" onClick={close}>Cancel</button>
            <button type="button" className="btn-primary" onClick={run} disabled={!canRun}>
              Import {plan.ready.length.toLocaleString()} {plan.ready.length === 1 ? 'row' : 'rows'}
            </button>
          </>
        ) : stage === 'done' ? (
          <button type="button" className="btn-primary ml-auto" onClick={close}>Done</button>
        ) : stage === 'pick' ? (
          <button type="button" className="btn-secondary ml-auto" onClick={close}>Cancel</button>
        ) : null
      }>
      <ModalBody>
        {error && <div className="mb-3"><FormError>{error}</FormError></div>}

        {stage === 'pick' && (
          <div className="space-y-3 text-sm text-gray-700">
            <p>CSV columns: <b className="font-medium">Company</b> (required), Category, Comment, Contact Name, Phone, Designation, Headcount. UTF-8, with or without a BOM; headers can be in any order and case.</p>
            <div className="flex items-center gap-2">
              <label className="btn-primary cursor-pointer">
                <Upload size={14} /> Choose CSV file
                <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={onFile} />
              </label>
              <button type="button" className="btn-secondary" onClick={() => downloadCsv(importTemplateCsv(), 'prospects-template.csv')}>
                <Download size={14} /> Template
              </button>
            </div>
          </div>
        )}

        {stage === 'validate' && (
          <div className="space-y-4 text-sm text-gray-700">
            <p className="text-xs text-gray-500">{fileName} · {parsed.length.toLocaleString()} rows</p>

            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[['Ready to import', plan.ready.length], ['Skipped', plan.skipped.length],
                ['Waiting for a category', plan.unknown.reduce((n, u) => n + u.count, 0)],
                ['Headcount unreadable (left blank)', plan.headcountBlanked]].map(([k, v]) => (
                <div key={k} className="rounded-md border border-gray-200 px-2.5 py-1.5">
                  <dt className="text-xs text-gray-400">{k}</dt>
                  <dd className="text-base font-medium text-gray-900 tnum">{v.toLocaleString()}</dd>
                </div>
              ))}
            </dl>

            {(needsDefault || !hasCategoryCol) && (
              <label className="block">
                <span className="label-base">{hasCategoryCol ? 'Rows without a category go to' : 'Category for the whole file'}</span>
                <select className="input-base" value={defaultCategoryId} onChange={(e) => setDefaultCategoryId(e.target.value)}>
                  <option value="">Select category…</option>
                  {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}

            {plan.unknown.length > 0 && (
              <div>
                <p className="text-xs uppercase tracking-wide text-gray-400 mb-1.5">Unknown categories — choose what to do</p>
                <ul className="divide-y divide-gray-100 border border-gray-200 rounded-lg">
                  {plan.unknown.map((u) => (
                    <li key={u.text} className="flex items-center gap-2 px-3 py-1.5">
                      <span className="flex-1 min-w-0 truncate text-sm text-gray-900">"{u.text}" <span className="text-gray-400">· {u.count} rows</span></span>
                      <select aria-label={`What to do with category ${u.text}`} className="input-base max-w-[14rem]"
                              value={resolutions[catKey(u.text)]?.action === 'create' ? 'create' : resolutions[catKey(u.text)]?.categoryId ?? ''}
                              onChange={(e) => setRes(u.text, e.target.value)}>
                        <option value="">Choose…</option>
                        {admin && <option value="create">Create "{u.text}"</option>}
                        {active.map((c) => <option key={c.id} value={c.id}>Put in {c.name}</option>)}
                      </select>
                    </li>
                  ))}
                </ul>
                {!admin && <p className="text-xs text-gray-400 mt-1">Only an Admin can create new categories.</p>}
              </div>
            )}

            {plan.skipped.length > 0 && (
              <details>
                <summary className="text-xs text-gray-500 cursor-pointer">Skipped rows ({plan.skipped.length})</summary>
                <ul className="mt-1 text-xs text-gray-500 max-h-40 overflow-y-auto list-disc pl-5">
                  {plan.skipped.slice(0, 200).map((s, i) => <li key={i}>Row {s.line}{s.company ? ` · ${s.company}` : ''} — {s.reason}</li>)}
                  {plan.skipped.length > 200 && <li>and {plan.skipped.length - 200} more</li>}
                </ul>
              </details>
            )}
          </div>
        )}

        {stage === 'importing' && (
          <div className="py-6 text-center space-y-3" role="status">
            <p className="text-sm text-gray-700">Importing… {progress.done.toLocaleString()} of {progress.total.toLocaleString()}</p>
            <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden max-w-xs mx-auto">
              <div className="h-full bg-teal-500 transition-[width] duration-120" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}

        {stage === 'done' && result && (
          <div className="space-y-3 text-sm text-gray-700">
            <p><b className="font-medium text-gray-900">{result.saved.toLocaleString()}</b> prospects saved.</p>
            {result.duplicates > 0 && <p>{result.duplicates.toLocaleString()} already existed and were left unchanged.</p>}
            {result.skipped.length > 0 && <p>{result.skipped.length.toLocaleString()} rows were skipped during validation.</p>}
            {result.blanked > 0 && <p>{result.blanked.toLocaleString()} unreadable headcounts were left blank.</p>}
            {result.failed && (
              <FormError>
                Stopped early: {result.failed.message}. Not saved: {result.failed.lines.length.toLocaleString()} rows
                (spreadsheet rows {result.failed.lines.slice(0, 10).join(', ')}{result.failed.lines.length > 10 ? '…' : ''}).
                Everything before that was saved. Fix the problem and run the same file again — rows already saved are skipped.
              </FormError>
            )}
          </div>
        )}
      </ModalBody>
    </Modal>
  )
}

export default ImportProspectsModal
