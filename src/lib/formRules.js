// ─── lib/formRules.js ─────────────────────────────────────────────────────────
// step091 (B3). The ONE form rule, shared by lead, client, prospect, task, contact
// and Add activity:
//   · required fields carry the same small mark (FormKit RequiredMark)
//   · the primary button is DISABLED until every required field is valid, and says
//     why (tooltip + a short helper line)
//   · an inline error appears only AFTER the field was touched (or submit was tried)
// Pure parts here so they are covered by a Node test.

/** { name: 'Name is required', email: '...' } | string[] → first messages, e.g.
 *  "Name is required · Company is required" / "A · B · +2 more". '' when nothing blocks. */
export function blockReason(errors, max = 2) {
  const msgs = (Array.isArray(errors) ? errors : Object.values(errors ?? {})).filter(Boolean)
  if (msgs.length === 0) return ''
  if (msgs.length <= max) return msgs.join(' · ')
  return `${msgs.slice(0, max).join(' · ')} · +${msgs.length - max} more`
}

/** Should the field's error text be visible right now? */
export const showFieldError = ({ error, touched = false, submitTried = false }) =>
  Boolean(error) && (touched || submitTried)

/** A required text value is "filled" when it has a non-space character. */
export const filled = (v) => String(v ?? '').trim() !== ''
