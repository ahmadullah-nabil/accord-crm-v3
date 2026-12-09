// ─── ProspectFormModal ────────────────────────────────────────────────────────
//
// step087. ONE compact dialog for New and Edit: Company name (required),
// Category, Comment, and a collapsed "More details (optional)" (Contact name,
// Contact no, Designation, Headcount). Same keyboard rules as the lead and client
// forms: Enter in an input does not submit, Ctrl/Cmd+Enter saves, Esc/X/backdrop
// ask before discarding only when something changed.
//
// Duplicate hint (debounced, server-side): when the typed name matches a client
// or lead by normalised name an inline note appears; saving is still allowed.
// A duplicate inside the same category comes back from the unique rule and is
// shown in plain words.

import React, { useState, useEffect, useRef } from 'react'
import { useConfirm } from '../../hooks/useConfirm.js'
import { UNSAVED_CHANGES } from '../../lib/confirmCore.js'
import { ChevronDown } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useProspectsStore } from '../../stores/prospectsStore.js'
import {
  useProspectCategories, useCreateProspect, useUpdateProspect, prospectKeys,
} from '../../hooks/useProspects.js'
import { useActiveOrg } from '../../hooks/useOrganizations.js'
import { checkCompanyName } from '../../services/prospectsService.js'
import { friendlyProspectError } from '../../lib/prospectsData.js'
import { sanitizeNumberInput } from '../../lib/clientForm.js'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormField, FormError, SELECT_ARROW } from '../ui/FormKit.jsx'

const EMPTY = { company: '', categoryId: '', comment: '', contactName: '', contactPhone: '', designation: '', headcount: '' }

const fromRow = (p) => ({
  company: p.company, categoryId: p.categoryId, comment: p.comment, contactName: p.contactName,
  contactPhone: p.contactPhone, designation: p.designation,
  headcount: p.headcount === null || p.headcount === undefined ? '' : String(p.headcount),
})

function useDebounced(v, ms = 350) {
  const [d, setD] = useState(v)
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t) }, [v, ms])
  return d
}

export function ProspectFormModal() {
  const { formOpen, editing, openMore, categoryFilter, closeForm, setHighlight } = useProspectsStore()
  const { orgId } = useActiveOrg()
  const { all: allCats, active } = useProspectCategories()
  const createM = useCreateProspect()
  const updateM = useUpdateProspect()
  const ask = useConfirm()

  const target = editing ?? null
  const isOpen = formOpen
  const isEdit = Boolean(target)

  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [, setErrors] = useState({})
  const [more, setMore] = useState(false)
  const initial = useRef(JSON.stringify(EMPTY))
  const inFlight = useRef(false)
  const [submitTried, setSubmitTried] = useState(false)

  useFocusTrap(isOpen)

  useEffect(() => {
    if (!isOpen) return
    const next = target
      ? fromRow(target)
      : { ...EMPTY, categoryId: categoryFilter.length === 1 ? categoryFilter[0] : '' }
    setForm(next); initial.current = JSON.stringify(next)
    setError(''); setErrors({}); setSubmitTried(false); inFlight.current = false
    setMore(openMore || Boolean(target && (target.contactName || target.designation)))
    createM.reset(); updateM.reset()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, target?.id])

  const dirty = JSON.stringify(form) !== initial.current
  const requestClose = async () => {
    if (dirty && !(await ask(UNSAVED_CHANGES))) return
    closeForm()
  }

  const debouncedName = useDebounced(form.company.trim())
  const { data: matches = [] } = useQuery({
    queryKey: [...prospectKeys.root(), orgId, 'name-check', debouncedName],
    queryFn: () => checkCompanyName(debouncedName),
    enabled: isOpen && Boolean(orgId) && debouncedName.length >= 2,
    staleTime: 1000 * 30,
  })
  const isClient = matches.some((m) => m.kind === 'client')
  const isLead   = matches.some((m) => m.kind === 'lead')

  // Archived category stays selectable on its own prospect.
  const options = [...active, ...allCats.filter((c) => c.status !== 'active' && c.id === form.categoryId)]

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setErrors((x) => { const n = { ...x }; delete n[k]; return n })
  }

  // step091: live validation (button + inline errors once touched).
  const validate = () => {
    const errs = {}
    if (!form.company.trim()) errs.company = 'Company name is required'
    if (!form.categoryId)     errs.categoryId = 'Choose a category'
    return errs
  }
  const liveErrors = validate()
  
  const submit = (e) => {
    e?.preventDefault?.()
    if (inFlight.current) return
    const errs = validate()
    if (Object.keys(errs).length) {
      setSubmitTried(true); setErrors(errs)
      document.getElementById(errs.company ? 'prospect-company' : 'prospect-category')?.focus()
      return
    }
    setError(''); inFlight.current = true
    const opts = {
      // A new prospect stays where the list is; its row (if on this page) is highlighted briefly.
      onSuccess: (newId) => { if (!isEdit) setHighlight(newId); closeForm() },
      onError: (err) => { inFlight.current = false; setError(friendlyProspectError(err)) },
    }
    if (isEdit) updateM.mutate({ id: target.id, ...form }, opts)
    else        createM.mutate(form, opts)
  }

  const onKeyDown = (e) => {
    if (e.key !== 'Enter') return
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); submit(); return }
    if (e.target.tagName === 'INPUT') e.preventDefault()
  }

  const pending = createM.isPending || updateM.isPending

  return (
    <Modal
      open={isOpen}
      onClose={requestClose}
      title={isEdit ? 'Edit prospect' : 'Add prospect'}
      subtitle="A duplicate company name in the same category is blocked."
      size="md"
      footer={
        <>
          <button type="button" onClick={requestClose} disabled={pending} className="btn-secondary">Cancel</button>
          <button type="submit" form="prospect-form" className="btn-primary" disabled={pending}>
            {pending ? 'Saving…' : isEdit ? 'Save changes' : 'Add prospect'}
          </button>
        </>
      }
    >
      <form id="prospect-form" noValidate onSubmit={submit} onKeyDown={onKeyDown} className="flex-1 min-h-0 flex flex-col">
        <ModalBody>
          {error && <div className="mb-3"><FormError>{error}</FormError></div>}
          <div className="flex flex-col gap-[18px]">
            <div>
              <FormField label="Company name" error={liveErrors.company} required submitTried={submitTried}>
                <input id="prospect-company" autoFocus className="input-base" placeholder="Company name"
                       value={form.company} onChange={set('company')} />
              </FormField>
              {(isClient || isLead) && (
                <p role="status" className="text-xs text-amber-700 mt-1">
                  {isClient ? 'Already a client.' : 'Already a lead.'} You can still save it.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField label="Category" error={liveErrors.categoryId} required submitTried={submitTried}>
                <select id="prospect-category" className={`input-base ${SELECT_ARROW}`} value={form.categoryId} onChange={set('categoryId')}>
                  <option value="">Choose a category</option>
                  {options.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}{c.status !== 'active' ? ' (archived)' : ''}</option>
                  ))}
                </select>
              </FormField>
              <FormField label="Headcount">
                <input type="text" inputMode="numeric" className="input-base tabular-nums" placeholder="e.g. 120"
                       value={form.headcount}
                       onChange={(e) => setForm((f) => ({ ...f, headcount: sanitizeNumberInput(e.target.value) }))} />
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField label="Phone">
                <input type="tel" className="input-base" placeholder="Phone"
                       value={form.contactPhone} onChange={set('contactPhone')} />
              </FormField>
            </div>

            <FormField label="Notes">
              <textarea className="input-base resize-none" rows={3} placeholder="Anything worth knowing"
                        value={form.comment} onChange={set('comment')} />
            </FormField>

            {/* Kept from before, not drawn in the design: the prospect's contact person. */}
            <div>
              <button type="button" onClick={() => setMore((o) => !o)} aria-expanded={more}
                      className="flex items-center gap-1 text-ds-12.5 text-gray-500 hover:text-gray-900">
                <ChevronDown size={13} className={`transition-transform duration-120 ${more ? '' : '-rotate-90'}`} />
                More details (optional)
              </button>
              {more && (
                <div className="grid grid-cols-2 gap-4 mt-3">
                  <FormField label="Contact name">
                    <input className="input-base" value={form.contactName} onChange={set('contactName')} />
                  </FormField>
                  <FormField label="Designation">
                    <input className="input-base" value={form.designation} onChange={set('designation')} />
                  </FormField>
                </div>
              )}
            </div>
          </div>
        </ModalBody>
      </form>
    </Modal>
  )
}

export default ProspectFormModal
