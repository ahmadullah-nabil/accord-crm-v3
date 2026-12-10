// ─── lib/companyDefaults.js ───────────────────────────────────────────────────
// step118 (Settings → Company → Money). The company's default currency and default VAT rate, kept where plain (non-React) code
// can read them. App.jsx loads the company settings once and calls setCompanyDefaults; before that (or when nothing is set)
// the old built-in values apply, so nothing changes for a company that has not set them.
const state = { currency: 'BDT', vatRate: null }

export function setCompanyDefaults({ currency, vatRate } = {}) {
  state.currency = ['BDT', 'USD'].includes(String(currency || '').toUpperCase()) ? String(currency).toUpperCase() : 'BDT'
  const v = vatRate === '' || vatRate == null ? null : Number(vatRate)
  state.vatRate = Number.isFinite(v) && v >= 0 && v <= 100 ? v : null
}

/** 'BDT' or 'USD': used where a client has no currency of its own, and for a client converted from a lead. */
export const defaultCurrency = () => state.currency
/** A number 0–100 or null (not set): pre-fills the VAT fields of new client terms. */
export const defaultVatRate = () => state.vatRate
