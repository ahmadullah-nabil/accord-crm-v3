// ─── ClientCoreFields (step114, redrawn step115b Batch 4) ───────────────────────────────────────────────
// The client fields shared by "New client", the convert dialog and Edit client: Company, Assigned manager, Contract
// (signing date, start, term, end), Modules. Rules, defaults and payloads are untouched (lib/clientCore.js); only the look
// changed to the design's cards. Each field is its own component so the convert dialog can lay them out its own way.
// Removed for good: client group, visit, registered PF/GF, fund management, signing ceremony, payment status.
import React from 'react'
import { FormField } from '../ui/FormKit.jsx'
import { DateField } from '../ui/DateField.jsx'
import { useAssignableMembers } from '../../hooks/useTeam.js'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { OTHER } from '../../lib/managers.js'
import { applyCoreChange, termMonthsOf } from '../../lib/clientCore.js'
import { FormCard, Grid, SelectInput, ModulePills } from './FormParts.jsx'

const usePatch = (setCore) => (p) => setCore((c) => applyCoreChange(c, p))

export function ManagerField({ core, setCore, error, submitTried, id = 'client-manager', hint = 'Pick a CRM user, or Other to type a name outside the CRM.' }) {
  const { members } = useAssignableMembers()
  const sel = core.manager || { value: '', other: '' }
  const known = !sel.value || sel.value === OTHER || members.some((m) => m.id === sel.value)
  const patch = usePatch(setCore)
  return (
    <FormField label="Assigned manager" required error={error} submitTried={submitTried}
               hint={sel.value === OTHER ? undefined : hint}>
      <div className="w-full flex flex-col gap-2">
        <SelectInput id={id} value={sel.value}
                     onChange={(e) => patch({ manager: { value: e.target.value, other: e.target.value === OTHER ? sel.other : '' } })}>
          <option value="">Select manager…</option>
          {!known && <option value={sel.value}>Former member</option>}
          {members.filter((m) => m.name).map((m) => <option key={m.id} value={m.id}>{m.name} (CRM user)</option>)}
          <option value={OTHER}>Other (not in the CRM)…</option>
        </SelectInput>
        {sel.value === OTHER && (
          <input className="input-base" placeholder="Manager's name" aria-label="Manager name"
                 value={sel.other} onChange={(e) => patch({ manager: { value: OTHER, other: e.target.value } })} />
        )}
      </div>
    </FormField>
  )
}

export function SigningField({ core, setCore, error, submitTried }) {
  const patch = usePatch(setCore)
  return (
    <FormField label="Signing date" required error={error} submitTried={submitTried}>
      <DateField value={core.signingDate} onChange={(e) => patch({ signingDate: e.target.value })} />
    </FormField>
  )
}

export function StartField({ core, setCore, error, submitTried, label = 'Contract start' }) {
  const patch = usePatch(setCore)
  return (
    <FormField label={label} required error={error} submitTried={submitTried}>
      <DateField value={core.startDate} onChange={(e) => patch({ startDate: e.target.value })} />
    </FormField>
  )
}

export function TermField({ core, setCore, error, submitTried, hint = '12, 24, 36 months or Custom. No default.' }) {
  const patch = usePatch(setCore)
  return (
    <FormField label="Term" required error={error} submitTried={submitTried} hint={hint}>
      <div className="w-full flex flex-col gap-2">
        <SelectInput id="client-term" value={core.termChoice} onChange={(e) => patch({ termChoice: e.target.value })}>
          <option value="">Choose a term</option>
          <option value="12">12 months</option><option value="24">24 months</option><option value="36">36 months</option>
          <option value="custom">Custom…</option>
        </SelectInput>
        {core.termChoice === 'custom' && (
          <input className="input-base tabular-nums" inputMode="numeric" placeholder="Months" aria-label="Custom term in months"
                 value={core.termCustom} onChange={(e) => patch({ termCustom: e.target.value.replace(/[^\d]/g, '') })} />
        )}
      </div>
    </FormField>
  )
}

export function EndField({ core, setCore, error, submitTried, hint }) {
  const patch = usePatch(setCore)
  return (
    <FormField label="Contract end" required error={error} submitTried={submitTried}
               hint={hint ?? (core.endManual ? 'Set by hand: it no longer follows the start date and term.' : 'Start + term, minus one day. Edit it by hand if needed.')}>
      <div className="w-full">
        <DateField value={core.endDate} placeholder="Calculated from start and term" onChange={(e) => patch({ endDate: e.target.value })} />
        {core.endManual && termMonthsOf(core) !== null && (
          <button type="button" className="mt-1.5 text-[13px] font-semibold text-teal-700 underline"
                  onClick={() => patch({ endManual: false, startDate: core.startDate })}>
            Recalculate from start and term
          </button>
        )}
      </div>
    </FormField>
  )
}

export function ModulesField({ core, setCore, error, submitTried }) {
  const { getSelectableModules, isError: modulesError } = useOrgModules()
  return (
    <FormField label="Modules" required error={error} submitTried={submitTried}>
      <div className="w-full flex flex-col gap-2.5" id="client-modules">
        {modulesError && <p role="alert" className="text-ds-12.5 text-chip-red">Could not load your module list — showing the built-in one.</p>}
        <ModulePills options={getSelectableModules(core.modules)} selected={core.modules}
          onToggle={(m) => setCore((c) => ({ ...c, modules: c.modules.includes(m) ? c.modules.filter((x) => x !== m) : [...c.modules, m] }))} />
        <input className="input-base" placeholder="Anything else — comma-separated" aria-label="Other modules"
               value={core.customModules} onChange={(e) => setCore((c) => ({ ...c, customModules: e.target.value }))} />
      </div>
    </FormField>
  )
}

export function CompanyCard({ core, setCore, errors = {}, submitTried }) {
  const patch = usePatch(setCore)
  const text = (k) => (e) => patch({ [k]: e.target.value })
  return (
    <FormCard title="Company">
      <Grid>
        <FormField label="Company name" required error={errors.name} submitTried={submitTried}>
          <input id="client-name" className="input-base" placeholder="Company name" value={core.name} onChange={text('name')} />
        </FormField>
        <FormField label="Industry"><input className="input-base" placeholder="e.g. Textiles" value={core.industry} onChange={text('industry')} /></FormField>
      </Grid>
      <Grid>
        <FormField label="Address"><input className="input-base" placeholder="Office address" value={core.address} onChange={text('address')} /></FormField>
        <FormField label="Sub-domain"><input className="input-base" placeholder="northwind.accordhrm.com" value={core.subdomain} onChange={text('subdomain')} /></FormField>
      </Grid>
    </FormCard>
  )
}

/** Account: manager, headcount (new client only: it belongs to the terms) and modules. */
export function AccountCard({ core, setCore, errors = {}, submitTried, headcount = null }) {
  return (
    <FormCard title="Account">
      <Grid>
        <ManagerField core={core} setCore={setCore} error={errors.manager} submitTried={submitTried} />
        {headcount}
      </Grid>
      <ModulesField core={core} setCore={setCore} error={errors.modules} submitTried={submitTried} />
    </FormCard>
  )
}

export function ContractCard({ core, setCore, errors = {}, submitTried }) {
  return (
    <FormCard title="Contract">
      <Grid cols={3}>
        <SigningField core={core} setCore={setCore} error={errors.signingDate} submitTried={submitTried} />
        <StartField core={core} setCore={setCore} error={errors.startDate} submitTried={submitTried} />
        <TermField core={core} setCore={setCore} error={errors.term} submitTried={submitTried} />
      </Grid>
      <Grid>
        <EndField core={core} setCore={setCore} error={errors.endDate} submitTried={submitTried} />
      </Grid>
    </FormCard>
  )
}
