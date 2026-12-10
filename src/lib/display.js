// ─── lib/display.js ───────────────────────────────────────────────────────────
// step118 (Settings → Appearance). Three display choices kept PER DEVICE in localStorage (not in the database), applied to
// <html> before the first paint by the small script in index.html (same keys and mapping, so nothing flashes), and again here
// whenever the person changes one:
//   size          Compact / Default / Large   scales the root text size (everything is rem, so text and buttons scale)
//   density       Compact / Comfortable / Spacious   changes the row height of every list (css var --row-pad-delta)
//   reduceMotion  turns off sliding and fading (transitions and animations)
// There is no dark theme. Storage is wrapped in try/catch (private mode).

export const DISPLAY_KEY = 'accord-display'
export const SIZES = ['compact', 'default', 'large']
export const DENSITIES = ['compact', 'comfortable', 'spacious']
export const DISPLAY_DEFAULTS = { size: 'default', density: 'comfortable', reduceMotion: false }

const ATTR_SIZE = { compact: 'small', default: 'medium', large: 'large' }   // the data-font-size names index.css already uses
const oneOf = (v, list, fb) => (list.includes(v) ? v : fb)

export function normalizeDisplay(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}
  return { size: oneOf(o.size, SIZES, DISPLAY_DEFAULTS.size), density: oneOf(o.density, DENSITIES, DISPLAY_DEFAULTS.density), reduceMotion: o.reduceMotion === true }
}

export function readDisplay(storage) {
  try { return normalizeDisplay(JSON.parse((storage ?? window.localStorage).getItem(DISPLAY_KEY) || 'null')) } catch { return { ...DISPLAY_DEFAULTS } }
}
export function saveDisplay(d, storage) {
  try { (storage ?? window.localStorage).setItem(DISPLAY_KEY, JSON.stringify(normalizeDisplay(d))) } catch { /* private mode: it still applies for this visit */ }
}

/** Write the choices to <html>. Idempotent. */
export function applyDisplay(d, root) {
  const el = root ?? (typeof document !== 'undefined' ? document.documentElement : null)
  const n = normalizeDisplay(d)
  if (!el) return n
  el.classList.remove('dark')                       // no dark theme
  el.dataset.fontSize = ATTR_SIZE[n.size]
  el.dataset.density = n.density
  el.dataset.animations = n.reduceMotion ? 'off' : 'on'
  return n
}

/** Inline padding for a list row that follows the density choice: n px at Comfortable. */
export const rowPad = (n) => `calc(${n}px + var(--row-pad-delta, 0px))`
