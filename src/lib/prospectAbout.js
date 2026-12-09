// step115b Batch 4 (display only): the design draws Website and Email as their own rows. A prospect has no such columns,
// so we only lift them out of the About text when they are explicitly labelled ("Website: x", "Email: y"), and never
// change what is stored. Anything else is left in the text as it is.
const SEP = String.raw`[\s·|;,]*`
const WEB = new RegExp(String.raw`(^|[\s·|;,])Web(?:site)?\s*:\s*(\S+\.\S+?)(?=[\s·|;,]|$)${SEP}`, 'i')
const MAIL = new RegExp(String.raw`(^|[\s·|;,])E-?mail\s*:\s*([^\s@·|;,]+@[^\s@·|;,]+\.[^\s@·|;,]+?)(?=[\s·|;,]|$)${SEP}`, 'i')

export function splitAbout(text) {
  let rest = typeof text === 'string' ? text : ''
  let website = null
  let email = null
  const w = rest.match(WEB)
  if (w) { website = w[2].replace(/[.)]+$/, ''); rest = rest.replace(WEB, '$1') }
  const m = rest.match(MAIL)
  if (m) { email = m[2].replace(/[.)]+$/, ''); rest = rest.replace(MAIL, '$1') }
  rest = rest.replace(/^[\s·|;,]+|[\s·|;,]+$/g, '').trim()
  return { website, email, rest }
}

export const websiteHref = (w) => (/^https?:\/\//i.test(w) ? w : `https://${w}`)
