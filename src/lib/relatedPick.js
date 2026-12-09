// step115b Batch 4: the "Related to" picker of design-reference/task-form.html and meeting-form.html
// ("Search a lead, client or prospect"). It writes the SAME three fields the forms always saved
// (relatedType / relatedId / relatedLabel); only how they are chosen changed.
export const PICKABLE = { lead: 'Lead', client: 'Client', prospect: 'Prospect' }

/** A global-search result -> the three saved fields. A lead reads "Saidar Rahman, Carnival Internet". */
export function relatedFromResult(item) {
  const relatedType = PICKABLE[item?.type]
  if (!relatedType) return null
  const title = (item.title || '').trim()
  let label = title
  if (item.type === 'lead') {
    const company = String(item.subtitle || '').split(' · ')[0].trim()
    if (company && company.toLowerCase() !== title.toLowerCase()) label = title ? `${title}, ${company}` : company
  }
  return { relatedType, relatedId: String(item.id), relatedLabel: label }
}

export const NO_RELATED = { relatedType: 'None', relatedId: '', relatedLabel: '' }

/** What the closed field shows. */
export function relatedText({ relatedType, relatedId, relatedLabel } = {}) {
  if (!relatedType || relatedType === 'None') return ''
  const what = relatedLabel || relatedId || ''
  return what ? `${relatedType} · ${what}` : relatedType
}
