// ─── Settings data ────────────────────────────────────────────────────────────
// step118. The blank shape of the Company form and the option lists the Settings pages use. NO mock data. (The old
// Appearance, Security, Notifications and Preferences defaults are gone: per-person choices live in lib/userPrefs.js and
// lib/display.js.)
import { MONTHS } from './financialYear.js'

export const DEFAULT_COMPANY = {
  name: '', website: '', phone: '', address: '', taxId: '',
  currency: 'BDT', fiscalYear: 'January', defaultVatRate: null, logoPath: '', logoUrl: null,
}

/** Left rail of Settings: YOU is for everyone, WORKSPACE is for Admins. */
export const SETTINGS_SECTIONS = [
  { id: 'profile',       label: 'Profile',        group: 'you' },
  { id: 'notifications', label: 'Notifications',  group: 'you' },
  { id: 'appearance',    label: 'Appearance',     group: 'you' },
  { id: 'security',      label: 'Security',       group: 'you' },
  { id: 'preferences',   label: 'Preferences',    group: 'you' },
  { id: 'company',       label: 'Company',        group: 'workspace', admin: true },
  { id: 'email',         label: 'Email sending',  group: 'workspace', admin: true },
]

export const CURRENCIES = [
  { value: 'BDT', label: 'BDT (৳)' },
  { value: 'USD', label: 'USD ($)' },
]
export const FISCAL_MONTHS = MONTHS
