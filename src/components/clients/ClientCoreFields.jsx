// ─── ClientCoreFields (step114) ──────────────────────────────────────────────
// The client fields shared by "Add client", the convert dialog and Edit client:
// Company, Assigned manager, Contract (signing date, start, term, end), Modules.
// Removed for good: client group, visit, registered PF/GF, fund management, signing
// ceremony, payment status, the opportunity link (the old columns stay in the database).
import React from 'react'
import { FormSection, FormRow, FormField } from '../ui/FormKit.jsx'
import { DateField } from '../ui/DateField.jsx'
import { AssignedManagerField } from '../ui/AssignedManagerField.jsx'
import { ModulePicker } from '../leads/LeadFormModal.jsx'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { applyCoreChange, termMonthsOf } from '../../lib/clientCore.js'

export function ClientCoreFields({ core, setCore, errors = {}, showNotes = true, first = true }) {
  const { getSelectableModules, isError: modulesError } = useOrgModules()
  const patch = (p) => setCore((c) => applyCoreChange(c, p))
  const text = (k) => (e) => patch({ [k]: e.target.value })
  return (
    <>
      <FormSection label="Company" first={first}>
        <FormField label="Company name" error={errors.name} required>
          <input id="client-name" className="input-base" placeholder="Company name" value={core.name} onChange={text('name')} />
        </FormField>
        <FormRow>
          <FormField label="Industry"><input className="input-base" value={core.industry} onChange={text('industry')} /></FormField>
          <FormField label="Subdomain" hint="e.g. northwind for northwind.accordhrm.com"><input className="input-base" value={core.subdomain} onChange={text('subdomain')} /></FormField>
        </FormRow>
        <FormField label="Address"><input className="input-base" value={core.address} onChange={text('address')} /></FormField>
        <AssignedManagerField id="client-manager" value={core.manager} onChange={(m) => patch({ manager: m })} error={errors.manager} />
      </FormSection>

      <FormSection label="Contract">
        <FormRow>
          <FormField label="Signing date" error={errors.signingDate} required>
            <DateField value={core.signingDate} onChange={text('signingDate')} />
          </FormField>
          <FormField label="Contract start date" error={errors.startDate} required>
            <DateField value={core.startDate} onChange={text('startDate')} />
          </FormField>
        </FormRow>
        <FormRow>
          <FormField label="Term" error={errors.term} required>
            <div className="w-full flex items-center gap-2">
              <select id="client-term" className="input-base" value={core.termChoice} onChange={text('termChoice')}>
                <option value="">Choose a term…</option>
                <option value="12">12 months</option><option value="24">24 months</option><option value="36">36 months</option>
                <option value="custom">Custom…</option>
              </select>
              {core.termChoice === 'custom' && (
                <input className="input-base tabular-nums w-24" inputMode="numeric" placeholder="Months" aria-label="Custom term in months"
                       value={core.termCustom} onChange={(e) => patch({ termCustom: e.target.value.replace(/[^\d]/g, '') })} />
              )}
            </div>
          </FormField>
          <FormField label="Contract end date" error={errors.endDate} required
                     hint={core.endManual ? 'Set by hand: it no longer follows the start date and term.' : 'Start + term, minus one day. You can edit it.'}>
            <div className="w-full">
              <DateField value={core.endDate} onChange={text('endDate')} />
              {core.endManual && termMonthsOf(core) !== null && (
                <button type="button" className="mt-1 text-xs text-teal-700 hover:underline" onClick={() => patch({ endManual: false, startDate: core.startDate })}>
                  Recalculate from start and term
                </button>
              )}
            </div>
          </FormField>
        </FormRow>
      </FormSection>

      <FormSection label="Modules">
        <FormField label="Modules" error={errors.modules} required>
          <div className="w-full">
            <ModulePicker id="client-modules" options={getSelectableModules(core.modules)} listError={modulesError}
              selected={core.modules} custom={core.customModules} onCustom={text('customModules')}
              onToggle={(m) => setCore((c) => ({ ...c, modules: c.modules.includes(m) ? c.modules.filter((x) => x !== m) : [...c.modules, m] }))} />
          </div>
        </FormField>
        {showNotes && (
          <FormField label="Notes">
            <textarea className="input-base resize-none" rows={3} placeholder="Anything worth knowing about this client…" value={core.notes} onChange={text('notes')} />
          </FormField>
        )}
      </FormSection>
    </>
  )
}

export default ClientCoreFields
