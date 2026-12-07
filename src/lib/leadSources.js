// ─── Lead sources ─────────────────────────────────────────────────────────────
//
// step076. The one source list, in the order it is shown everywhere.
// Two sources carry an optional free-text detail, stored in leads.source_other.

export const LEAD_SOURCES = [
  'Web Search',
  'Social Media',
  'Outreach',
  'Recommendation',
  'Tender',
  'Other',
]

/** source → label of its optional detail box. */
export const SOURCE_DETAIL_LABELS = {
  Recommendation: 'Recommended by / from where',
  Other:          'Specify source',
}

export function sourceHasDetail(source) {
  return Object.prototype.hasOwnProperty.call(SOURCE_DETAIL_LABELS, source)
}

/** "Recommendation: Rahim", "Other: Expo", or the plain source. */
export function formatSource(source, detail) {
  if (!source) return ''
  return sourceHasDetail(source) && detail ? `${source}: ${detail}` : source
}

// Keyword rules for free-text sources (CSV trackers). First match wins.
const RULES = [
  { re: /referral|recommend/i,                       source: 'Recommendation', detail: true },
  { re: /tender/i,                                   source: 'Tender' },
  { re: /linkedin|facebook|social/i,                 source: 'Social Media' },
  { re: /website|web|google|search/i,                source: 'Web Search' },
  { re: /cold|outreach|call|email campaign/i,        source: 'Outreach' },
]

/**
 * Map any text to one of the six sources.
 * @returns {{source: string|null, detail: string|null, fallback: boolean}}
 *   fallback = true when nothing matched and the text went to Other.
 */
export function mapSourceText(raw) {
  const text = String(raw ?? '').trim()
  if (!text) return { source: null, detail: null, fallback: false }

  const exact = LEAD_SOURCES.find((s) => s.toLowerCase() === text.toLowerCase())
  if (exact) return { source: exact, detail: null, fallback: false }

  for (const r of RULES) {
    if (r.re.test(text)) return { source: r.source, detail: r.detail ? text : null, fallback: false }
  }
  return { source: 'Other', detail: text, fallback: true }
}
