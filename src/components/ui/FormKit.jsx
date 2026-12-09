// ─── FormKit ──────────────────────────────────────────────────────────────────
//
// ┌─────────────────────────────────────────────────────────────────────────┐
// │ step059 — THE FIELD WRAPPER EVERY FORM WAS WRITING FOR ITSELF           │
// ├─────────────────────────────────────────────────────────────────────────┤
// │ Five files carried a near-identical private `Field`. Four of them also   │
// │ carried the icon-inside-the-input trick, which is what this batch drops. │
// │                                                                          │
// │ WHY THE ICONS GO. A person glyph beside a field labelled "Full Name", a  │
// │ building beside "Company", an envelope beside "Email" — each one repeats │
// │ the label in a second alphabet, costs the input 9px of left padding, and │
// │ has to be suppressed by hand for textareas because it centres on a box   │
// │ that is no longer one line tall (`Icon && !isTextarea` appears in two    │
// │ files; the other two forgot and the glyph floats mid-textarea). Same     │
// │ argument that removed the analytics KPI icon chips and the page-heading  │
// │ tiles: a decoration that must be special-cased is not carrying its keep. │
// │                                                                          │
// │ SECTIONS ARE THE REAL FIX, and they are option 8 from the reference      │
// │ sheet — one scrolling form with named dividers, NOT a stepper. A stepper │
// │ on an eight-field lead form turns one screen into three and hides two    │
// │ thirds of the fields behind a Next button; the reference mockups showing │
// │ 3-step wizards are for forms with far more in them. Where a form really  │
// │ has separable concerns — the meeting dialog, with an internal-tracking   │
// │ block and a calendar-invitation block that emails real people — steps    │
// │ may earn their place, and that is its own batch and its own argument.    │
// │                                                                          │
// │ A section header is 10px uppercase on a hairline: enough to group, not   │
// │ enough to compete with the field labels under it.                        │
// └─────────────────────────────────────────────────────────────────────────┘

import React, { useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { showFieldError } from '../../lib/formRules.js'

/** A named group of fields inside a form body.
 *  `first` drops the top rule so the form does not open with a divider. */
export function FormSection({ label, first = false, children }) {
  return (
    <div className={first ? '' : 'pt-4 mt-4 border-t border-gray-100'}>
      {label && (
        <p className="text-xs uppercase tracking-wide text-gray-400 mb-2.5">
          {label}
        </p>
      )}
      <div className="space-y-3">{children}</div>
    </div>
  )
}

/** Two or three fields on one line. `cols` is a count, not a class, so callers
 *  cannot invent a grid the rest of the form does not use. */
export function FormRow({ cols = 2, children }) {
  const grid = cols === 3
    ? 'grid grid-cols-1 sm:grid-cols-3 gap-3'
    : 'grid grid-cols-1 sm:grid-cols-2 gap-3'
  return <div className={grid}>{children}</div>
}

/** step091 (B3): THE required mark — one look, everywhere. */
export function RequiredMark() {
  return (
    <>
      <span aria-hidden="true" title="Required" className="text-chip-red ml-0.5">*</span>
      <span className="sr-only"> (required)</span>
    </>
  )
}

/** step115b Batch 4: a <select> drawn as in the designs (own ▾ glyph, 11px, muted). Takes the same props as a <select>;
 *  className is applied to the select itself, so FormField can add its error border. */
export function SelectControl({ className = 'input-base', children, ...rest }) {
  return (
    <span className="relative block">
      <select {...rest} className={`${className} appearance-none pr-9`}>{children}</select>
      <span aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] text-gray-500">▾</span>
    </span>
  )
}

/** Label + control + error. No icon slot — see the header.
 *  step091: the error text shows only once the field was TOUCHED (left after focus)
 *  or when `submitTried` is passed. Forms feed LIVE errors; this decides visibility. */
export function FormField({ label, error, hint, required, submitTried = false, children }) {
  const child = React.Children.only(children)
  const [touched, setTouched] = useState(false)
  const shown = showFieldError({ error, touched, submitTried })

  return (
    <div onBlur={() => setTouched(true)}>
      <label className="label-base">
        {label}
        {required && <RequiredMark />}
      </label>

      {React.cloneElement(child, {
        className: [
          child.props.className || 'input-base',
          shown ? 'border-chip-red focus:border-chip-red' : '',
        ].filter(Boolean).join(' '),
        ...(shown ? { 'aria-invalid': true } : {}),
      })}

      {shown
        ? <p className="text-ds-12.5 text-chip-red mt-1.5">{error}</p>
        : hint && <p className="text-ds-12.5 text-gray-500 mt-1.5">{hint}</p>
      }
    </div>
  )
}

/** Short helper line for a footer whose primary button is disabled: says why. */
export function BlockedHint({ reason }) {
  if (!reason) return null
  return <span role="status" className="text-xs text-gray-500 truncate min-w-0 text-right" title={reason}>{reason}</span>
}

/** The mutation-failure banner. Contact and Meeting each had their own; Lead,
 *  Opportunity and Task had NONE, which is the step038 wound — a 403 in a form
 *  with no error surface is a dead button. Every migrated form renders this. */
export function FormError({ children }) {
  if (!children) return null
  return (
    <div className="flex items-start gap-2 px-3 py-2 rounded-md bg-red-50 border border-red-100
                    text-red-700 text-xs animate-fade-in">
      <AlertCircle size={13} className="mt-0.5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </div>
  )
}

/** One line of a review list — the summary step reads the record back before
 *  it is created. `value` renders as an em-dash when empty rather than a blank
 *  gap, so "nothing was entered" and "the row failed to render" look different. */
export function ReviewRow({ label, value }) {
  const empty = value === undefined || value === null || value === ''
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 border-b border-gray-50 last:border-0">
      <span className="text-xs text-gray-400 shrink-0">{label}</span>
      <span className={`text-xs text-right min-w-0 truncate ${empty ? 'text-gray-300' : 'text-gray-900'}`}>
        {empty ? '—' : value}
      </span>
    </div>
  )
}

export default FormField

/** The design's select: a plain box with a small ▾ at the right (no native arrow). Add to a `select.input-base`. */
export const SELECT_ARROW = "appearance-none pr-9 bg-no-repeat bg-[right_14px_center] bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2210%22 height=%226%22 viewBox=%220 0 10 6%22><path d=%22M0 0h10L5 6z%22 fill=%22%235B6672%22/></svg>')]"
