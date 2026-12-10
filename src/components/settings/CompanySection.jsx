// ─── CompanySection ───────────────────────────────────────────────────────────
// step118: design-reference/settings-company.html (Settings → Workspace → Company, Admins only; RLS enforces it too).
//   Logo       PNG, SVG or WebP up to 2 MB (an SVG is only ever shown through an <img>, so a script inside it cannot run).
//              Shown in the sidebar, the sign-in page, the meeting answer page and meeting emails.
//   Details    Company name, Website, Phone, VAT or BIN, Address.
//   Money      Default currency (new clients converted from a lead; amounts with no currency of their own),
//              Default VAT rate (pre-fills the VAT fields of new client terms),
//              Financial year starts in (Analytics: "This financial year"). Time zone is fixed: Asia/Dhaka, read-only.
import React, { useRef, useState, useEffect } from 'react'
import { useCompanySettings, useUpdateCompany, useSaveLogo } from '../../hooks/useSettings.js'
import { useConfirm } from '../../hooks/useConfirm.js'
import { toast } from '../../stores/toastStore.js'
import { Skeleton } from '../ui/Skeleton.jsx'
import { Select } from '../ui/Select.jsx'
import { SettingCard, Field, FieldGrid, SaveBar } from './SettingsShared.jsx'
import { CURRENCIES, FISCAL_MONTHS } from '../../lib/settingsData.js'
import { LOGO_TYPES, LOGO_MAX } from '../../services/settingsService.js'

export const vatProblem = (v) => {
  if (v === '' || v == null) return ''
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 && n <= 100 ? '' : 'Enter a rate from 0 to 100.'
}

export function CompanySection() {
  const { data: company, isLoading } = useCompanySettings()
  const updateMutation = useUpdateCompany()
  const logo = useSaveLogo()
  const ask = useConfirm()
  const fileRef = useRef(null)
  const [form, setForm] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [progress, setProgress] = useState(null)
  const [logoError, setLogoError] = useState('')

  useEffect(() => { if (company && !form) setForm({ ...company, defaultVatRate: company.defaultVatRate == null ? '' : String(company.defaultVatRate) }) }, [company]) // eslint-disable-line react-hooks/exhaustive-deps
  if (isLoading || !form) return <CompanySkeleton />

  const set = (field) => (e) => { setForm((f) => ({ ...f, [field]: e.target.value })); setDirty(true) }
  const vatError = vatProblem(form.defaultVatRate)
  const nameError = form.name.trim() ? '' : 'Enter the company name.'

  const handleSave = async () => {
    if (vatError || nameError) throw new Error(nameError || vatError)
    await updateMutation.mutateAsync({
      name: form.name.trim(), website: form.website.trim(), phone: form.phone.trim(), address: form.address.trim(), taxId: form.taxId.trim(),
      currency: form.currency, fiscalYear: form.fiscalYear, defaultVatRate: form.defaultVatRate === '' ? null : Number(form.defaultVatRate),
    })
    setDirty(false)
  }
  const handleCancel = () => { setForm({ ...company, defaultVatRate: company.defaultVatRate == null ? '' : String(company.defaultVatRate) }); setDirty(false) }

  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setLogoError('')
    if (!LOGO_TYPES[file.type]) { setLogoError(`${file.name} is not a PNG, SVG or WebP picture.`); return }
    if (file.size > LOGO_MAX) { setLogoError(`${file.name} is ${(file.size / 1048576).toFixed(1)} MB. The logo can be up to 2 MB.`); return }
    setProgress(0)
    try { await logo.mutateAsync({ file, onProgress: setProgress }); toast.success('Logo saved') } catch (err) { setLogoError(err?.message || 'The logo could not be saved. Try again.') }
    setProgress(null)
  }
  const removeLogo = async () => {
    if (!(await ask({ title: 'Remove the logo?', body: 'The sidebar, sign-in page and emails go back to the standard mark.', confirmLabel: 'Remove logo', tone: 'warn' }))) return
    try { await logo.mutateAsync({ remove: company.logoPath }); toast.success('Logo removed') } catch (err) { setLogoError(err?.message || 'Could not remove the logo. Try again.') }
  }

  return (
    <div className="flex flex-col gap-4">
      <SettingCard title="Company details">
        <div className="flex gap-4 items-center flex-wrap">
          <div className="w-[120px] h-16 rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-center overflow-hidden flex-none">
            {company.logoUrl ? <img src={company.logoUrl} alt="Company logo" className="max-w-full max-h-full object-contain" data-testid="logo-preview" /> : <span className="text-xs text-gray-500">No logo</span>}
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex gap-2.5 flex-wrap">
              <button type="button" className="btn-secondary" disabled={logo.isPending} onClick={() => fileRef.current?.click()}>{logo.isPending ? `Uploading, ${progress ?? 0}%` : company.logoUrl ? 'Change logo' : 'Upload logo'}</button>
              {company.logoUrl && <button type="button" className="btn-secondary" disabled={logo.isPending} onClick={removeLogo}>Remove logo</button>}
            </div>
            <span className="text-ds-12.5 text-gray-500 max-w-[400px]">PNG, SVG or WebP, up to 2 MB, on a white or transparent background. Shows in the sidebar, the sign-in page, the meeting answer page and emails.</span>
            {logoError && <span role="alert" className="text-ds-12.5 text-chip-red">{logoError}</span>}
          </div>
          <input ref={fileRef} type="file" accept={Object.keys(LOGO_TYPES).join(',')} className="hidden" onChange={pick} data-testid="logo-file" />
        </div>

        <FieldGrid cols={2}>
          <Field label="Company name" required error={dirty ? nameError : ''}><input className="input-base" value={form.name} onChange={set('name')} /></Field>
          <Field label="Website"><input className="input-base" value={form.website} onChange={set('website')} placeholder="accord.io" /></Field>
          <Field label="Phone"><input type="tel" className="input-base" value={form.phone} onChange={set('phone')} placeholder="+880 2-0000-0000" /></Field>
          <Field label="VAT or BIN number"><input className="input-base" value={form.taxId} onChange={set('taxId')} placeholder="Optional" /></Field>
        </FieldGrid>
        <Field label="Address"><input className="input-base" value={form.address} onChange={set('address')} placeholder="City, Country" /></Field>
      </SettingCard>

      <SettingCard title="Money and time">
        <FieldGrid cols={3}>
          <Field label="Default currency">
            <Select className="input-base" aria-label="Default currency" value={form.currency} onChange={set('currency')} options={CURRENCIES} />
          </Field>
          <Field label="Default VAT rate" hint={vatError ? undefined : "Pre-filled on new client terms."} error={vatError}>
            <div className="relative">
              <input className="input-base pr-8 tabular-nums" inputMode="decimal" aria-label="Default VAT rate" value={form.defaultVatRate} onChange={set('defaultVatRate')} placeholder="Not set" />
              <span aria-hidden="true" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500">%</span>
            </div>
          </Field>
          <Field label="Financial year starts">
            <Select className="input-base" aria-label="Financial year starts in" value={form.fiscalYear} onChange={set('fiscalYear')} options={FISCAL_MONTHS} />
          </Field>
        </FieldGrid>
        <Field label="Time zone" hint="All dates and times in the CRM use this time zone.">
          <input className="input-base bg-gray-50 text-gray-600" value="Asia/Dhaka (UTC+06:00)" readOnly />
        </Field>
      </SettingCard>

      <SaveBar onSave={handleSave} onCancel={handleCancel} isPending={updateMutation.isPending} isDirty={dirty} />
    </div>
  )
}

function CompanySkeleton() {
  return (
    <div className="card p-6 space-y-4" aria-busy="true">
      <Skeleton className="h-16 w-32" />
      <div className="grid grid-cols-2 gap-4">{Array.from({ length: 6 }).map((_, i) => (<div key={i} className="space-y-1.5"><Skeleton className="h-3 w-24" /><Skeleton className="h-10 w-full rounded-xl" /></div>))}</div>
    </div>
  )
}

export default CompanySection
