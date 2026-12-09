// ─── confirmCore ──────────────────────────────────────────────────────────────
// step116b. The rules of the in-app confirmation dialog (design-reference/confirm-dialogs.html), with no React so they can be tested.
//
//   Enter       destructive dialogs (tone danger / warn): Enter only presses the focused button, and the focus starts on the safe one. Others: Enter confirms.
//   tone        'danger' (red mark and button) | 'warn' (amber mark, red button: "unsaved changes") | 'normal' (teal mark and button).
//               Anything but 'normal' is a destructive action: its safe button gets the focus first.
//   safePrimary true: the safe button on the left is drawn teal and filled (the design's "Keep editing")
//   input       { label, value, placeholder }  adds a text box (used for "Link address"); the answer is { value }
//   info        true: ONE button, nothing to decide ("The meeting was not deleted"). Enter and Esc both just close it.
//   checkbox    { label, checked }  adds a tick box; the answer then carries { checked }
//   alt         { label }           a link inside the dialog for the alternative ("Set status to Lost"); the answer is 'alt'
//   typeToConfirm  true: the confirm button stays off until DELETE is typed (bulk delete of more than 10)
//
// WHAT ask() RESOLVES WITH:  false (cancelled: Esc, click outside, the safe button)  |  true (confirmed)  |  'alt'  |  { checked } when a
// checkbox was offered and the action was confirmed  |  { value } when a text box was offered.

export const TYPED_WORD = 'DELETE'
/** Design: "Bulk delete of more than 10 asks to type DELETE". */
export const TYPE_THRESHOLD = 10
export const needsTypedWord = (count) => Number(count) > TYPE_THRESHOLD

export function normalizeOptions(o = {}) {
  const tone = o.tone === 'normal' || o.tone === 'warn' ? o.tone : 'danger'
  const info = Boolean(o.info)
  return {
    title: String(o.title ?? ''),
    body: o.body ?? '',
    tone: info && !o.tone ? 'warn' : tone,
    info,
    confirmLabel: o.confirmLabel ?? (info ? 'Close' : tone === 'normal' ? 'Confirm' : 'Delete'),
    cancelLabel: o.cancelLabel ?? 'Cancel',
    checkbox: o.checkbox ? { label: String(o.checkbox.label ?? ''), checked: o.checkbox.checked !== false } : null,
    alt: o.alt ? { label: String(o.alt.label ?? '') } : null,
    typeToConfirm: Boolean(o.typeToConfirm),
    safePrimary: Boolean(o.safePrimary),
    input: o.input ? { label: String(o.input.label ?? ''), value: String(o.input.value ?? ''), placeholder: String(o.input.placeholder ?? '') } : null,
    note: o.note ?? null,
  }
}

/** May the confirm button / Enter go ahead? Only the typed-word gate can say no. */
export const canConfirm = (opts, typed) => !opts.typeToConfirm || String(typed ?? '').trim() === TYPED_WORD

/** What the dialog starts with the focus on. A delete starts on the SAFE button; a normal confirm on the action. A typed gate on its box. */
export function initialFocus(opts) {
  if (opts.info) return 'confirm'
  if (opts.typeToConfirm) return 'typed'
  if (opts.input) return 'input'
  return opts.tone === 'normal' ? 'confirm' : 'cancel'
}

/** A destructive dialog (delete, discard): anything that is not a plain confirm or an info message. */
export const isDestructive = (opts) => !opts.info && opts.tone !== 'normal'

/**
 * What a key does inside the dialog. Returns 'confirm' | 'cancel' | 'alt' | null (leave the key alone).
 * Escape cancels (an info dialog just closes).
 * Enter, in a DESTRUCTIVE dialog, is left alone (null): the browser then presses only the button that has the focus, and the focus
 * starts on the safe button, so Enter cancels. In a non-destructive dialog (normal confirm, info) Enter confirms directly
 * (unless the typed word is still missing).
 */
export function keyAction(e, { opts, typed, focus }) {
  if (e.key === 'Escape') return 'cancel'
  if (e.key === 'Enter') {
    if (e.isComposing || isDestructive(opts)) return null
    if (focus === 'alt') return 'alt'
    return canConfirm(opts, typed) ? 'confirm' : null
  }
  return null
}

/** The value ask() resolves with for an action. */
export function resultFor(action, opts, checked, text) {
  if (action === 'cancel') return opts.info ? true : false
  if (action === 'alt') return 'alt'
  if (opts.input) return { value: String(text ?? '') }
  return opts.checkbox ? { checked: Boolean(checked) } : true
}

// ── Ready-made wording (the design's texts), so a call site is one line ─────────
/** "Leave without saving?" : the amber one. Safe choice (teal, left) keeps editing; the red one discards. */
export const UNSAVED_CHANGES = {
  tone: 'warn', title: 'Leave without saving?', body: 'You have changes on this form that are not saved.',
  cancelLabel: 'Keep editing', confirmLabel: 'Discard changes', safePrimary: true,
}

/** Delete a lead: red action, plus a link that sets the status to Lost instead (keeps the history). */
export const deleteLeadAsk = (label) => ({
  title: `Delete lead "${label}"?`,
  body: 'The lead and its history are removed.',
  confirmLabel: 'Delete lead', cancelLabel: 'Keep lead',
  alt: { label: 'Set status to Lost' },
  note: 'If the lead is only not going ahead, set its status to Lost instead, so you keep the history.',
})
