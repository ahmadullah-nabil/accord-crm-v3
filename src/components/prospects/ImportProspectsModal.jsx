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
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError, SELECT_ARROW } from '../ui/FormKit.jsx'
import { StepBar, chip } from '../import-export/ImportModal.jsx'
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

  const stepOf = { pick: 0, validate: 1, importing: 2, done: 2 }
  const num = (n) => n.toLocaleString('en-US')

  return (
    <Modal open onClose={stage === 'importing' ? undefined : close} closeOnBackdrop={stage !== 'importing'} size="lg" title="Import prospects"
      footer={
        stage === 'validate' ? (
          <>
            <button type="button" className="btn-secondary" onClick={reset}>Back</button>
            <button type="button" className="btn-primary" onClick={run} disabled={!canRun}>
              Import {num(plan.ready.length)} {plan.ready.length === 1 ? 'prospect' : 'prospects'}
            </button>
          </>
        ) : stage === 'done' ? (
          <button type="button" className="btn-primary" onClick={close}>Done</button>
        ) : stage === 'pick' ? (
          <>
            <button type="button" className="btn-secondary" onClick={close}>Cancel</button>
            <button type="button" className="btn-primary" onClick={() => fileRef.current?.click()}>Check file</button>
          </>
        ) : null
      }>
      <ModalBody>
        <div className="flex flex-col gap-[18px]">
          <StepBar stage={[0, 2, 4][stepOf[stage]]} />
          {error && <FormError>{error}</FormError>}

          {stage === 'pick' && (
            <>
              <div className="border-2 border-dashed border-gray-300 rounded-3xl p-9 text-center bg-gray-50">
                <div className="font-bold">Drop a CSV file here</div>
                <div className="text-gray-500 text-ds-13.5 mt-1 mb-3.5">or choose one from your computer.</div>
                <button type="button" className="btn-secondary" onClick={() => fileRef.current?.click()}>Choose file</button>
                <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={onFile} />
              </div>
              <div className="text-ds-13.5 text-gray-700">
                CSV columns: <b className="font-semibold">Company</b> (required), Category, Comment, Contact Name, Phone, Designation, Headcount. UTF-8, with or without a BOM; headers can be in any order and case.
              </div>
              <div className="text-ds-13.5">
                <button type="button" className="font-semibold text-teal-700 underline"
                        onClick={() => downloadCsv(importTemplateCsv(), 'prospects-template.csv')}>Download the template</button>
                . Old columns such as Group or Team lead are ignored, not rejected.
              </div>
            </>
          )}

          {stage === 'validate' && (
            <div className="bg-white border border-gray-200 rounded-3xl p-5 flex flex-col gap-3">
              <div className="font-bold text-base">Check result</div>
              <div className="text-ds-13 text-gray-500">{fileName} · {num(parsed.length)} rows</div>
              <div className="flex gap-3 flex-wrap">
                <span className={chip('green')}>{num(plan.ready.length)} ready</span>
                {plan.skipped.length > 0 && <span className={chip('amber')}>{num(plan.skipped.length)} skipped</span>}
                {plan.unknown.length > 0 && <span className={chip('amber')}>{num(plan.unknown.reduce((n, u) => n + u.count, 0))} waiting for a category</span>}
                {plan.headcountBlanked > 0 && <span className={chip('amber')}>{num(plan.headcountBlanked)} headcounts left blank</span>}
              </div>

              {(needsDefault || !hasCategoryCol) && (
                <label className="block">
                  <span className="label-base">{hasCategoryCol ? 'Rows without a category go to' : 'Category for the whole file'}</span>
                  <select className={`input-base ${SELECT_ARROW}`} value={defaultCategoryId} onChange={(e) => setDefaultCategoryId(e.target.value)}>
                    <option value="">Choose a category</option>
                    {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
              )}

              {plan.unknown.length > 0 && (
                <div>
                  <div className="label-base">Unknown categories: choose what to do</div>
                  <div>
                    {plan.unknown.map((u) => (
                      <div key={u.text} className="flex items-center gap-3 py-3 border-t border-gray-200">
                        <span className="flex-1 min-w-0 truncate font-semibold">"{u.text}" <span className="font-normal text-gray-500 text-[13px]">· {u.count} rows</span></span>
                        <select aria-label={`What to do with category ${u.text}`} className={`input-base max-w-[14rem] ${SELECT_ARROW}`}
                                value={resolutions[catKey(u.text)]?.action === 'create' ? 'create' : resolutions[catKey(u.text)]?.categoryId ?? ''}
                                onChange={(e) => setRes(u.text, e.target.value)}>
                          <option value="">Choose…</option>
                          {admin && <option value="create">Create "{u.text}"</option>}
                          {active.map((c) => <option key={c.id} value={c.id}>Put in {c.name}</option>)}
                        </select>
                      </div>
                    ))}
                  </div>
                  {!admin && <p className="text-ds-12.5 text-gray-500 mt-1">Only an Admin can create new categories.</p>}
                </div>
              )}

              {plan.skipped.length > 0 && (
                <div className="text-ds-13.5 text-chip-red max-h-40 overflow-y-auto">
                  {plan.skipped.slice(0, 200).map((s, i) => <div key={i}>Row {s.line}{s.company ? ` · ${s.company}` : ''}: {s.reason}</div>)}
                  {plan.skipped.length > 200 && <div>and {plan.skipped.length - 200} more</div>}
                </div>
              )}
            </div>
          )}

          {stage === 'importing' && (
            <div className="py-6 text-center flex flex-col gap-3" role="status">
              <p className="text-ds-13.5 text-gray-700">Importing… {num(progress.done)} of {num(progress.total)}</p>
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden max-w-xs mx-auto w-full">
                <div className="h-full bg-teal-600 transition-[width] duration-120" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}

          {stage === 'done' && result && (
            <div className="bg-white border border-gray-200 rounded-3xl p-5 flex flex-col gap-3">
              <div className="font-bold text-base">Import complete</div>
              <div className="flex gap-3 flex-wrap">
                <span className={chip('green')}>{num(result.saved)} saved</span>
                {result.duplicates > 0 && <span className={chip('amber')}>{num(result.duplicates)} already existed, left unchanged</span>}
                {result.skipped.length > 0 && <span className={chip('amber')}>{num(result.skipped.length)} skipped</span>}
                {result.blanked > 0 && <span className={chip('amber')}>{num(result.blanked)} headcounts left blank</span>}
              </div>
              {result.failed && (
                <FormError>
                  Stopped early: {result.failed.message}. Not saved: {num(result.failed.lines.length)} rows
                  (spreadsheet rows {result.failed.lines.slice(0, 10).join(', ')}{result.failed.lines.length > 10 ? '…' : ''}).
                  Everything before that was saved. Fix the problem and run the same file again — rows already saved are skipped.
                </FormError>
              )}
            </div>
          )}
        </div>
      </ModalBody>
    </Modal>
  )
}

export default ImportProspectsModal
