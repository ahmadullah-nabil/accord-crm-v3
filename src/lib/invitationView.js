// step115b Batch 5: the words of the Invitations tab (design-reference/members-invitations.html).
// "Pending, 5 days left" / "Expired" / "Used" / "Revoked", and "Invited by Nabil, 7 Dec".
const DAY = 86400000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function shortDate(d) {
  if (!d) return ''
  const t = new Date(d)
  if (Number.isNaN(t.getTime())) return ''
  return `${t.getDate()} ${MONTHS[t.getMonth()]}`
}

export function daysLeft(expiresAt, now = Date.now()) {
  if (!expiresAt) return null
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / DAY))
}

export function statusText(status, expiresAt, now = Date.now()) {
  if (status === 'pending') {
    const n = daysLeft(expiresAt, now)
    return n === null ? 'Pending' : `Pending, ${n} day${n === 1 ? '' : 's'} left`
  }
  return { expired: 'Expired', used: 'Used', revoked: 'Revoked' }[status] ?? status
}

export const STATUS_TONE = {
  pending: 'bg-chip-amber-bg text-chip-amber',
  expired: 'bg-chip-red-bg text-chip-red',
  used: 'bg-chip-green-bg text-chip-green',
  revoked: 'bg-chip-grey-bg text-chip-grey',
}

export const invitedLine = (byName, createdAt) => `Invited${byName ? ` by ${byName}` : ''}${createdAt ? `, ${shortDate(createdAt)}` : ''}`

// ── step118: the Invited column and the buttons of a row (design-reference/members-invitations.html) ──────────────────────────
/** "Emailed 7 Dec, by Nabil" · "Link only, by Nabil, 28 Nov" · "Email not sent, by Nabil, 7 Dec" (the e-mail failed: the link still exists). */
export function invitedText(inv, byName) {
  const by = byName ? `, by ${byName}` : ''
  if (inv.emailedAt && inv.emailStatus !== 'failed') return `Emailed ${shortDate(inv.lastEmailedAt || inv.emailedAt)}${by}`
  if (inv.emailStatus === 'failed') return `Email not sent${by}${inv.createdAt ? `, ${shortDate(inv.createdAt)}` : ''}`
  return `Link only${by}${inv.createdAt ? `, ${shortDate(inv.createdAt)}` : ''}`
}

/**
 * Which buttons a row shows. pending: "Resend email" (only if it was e-mailed, or the e-mail failed: nothing to resend for a
 * link-only invitation), "Copy link", "Revoke". expired: "Send again", "Revoke". used / revoked: none (an accepted invitation is a
 * member now, in the Team tab).
 */
export function invitationActions(inv) {
  const st = inv.displayStatus
  if (st === 'pending') return [...(inv.emailedAt || inv.emailStatus === 'failed' ? ['resend'] : []), 'copy', 'revoke']
  if (st === 'expired') return ['again', 'revoke']
  return []
}

/** Seconds a person must still wait for "Resend email" (once a minute per invitation), from the row; 0 when allowed. */
export function resendWaitSeconds(inv, now = Date.now()) {
  if (!inv.lastEmailedAt) return 0
  const left = 60000 - (now - new Date(inv.lastEmailedAt).getTime())
  return left > 0 && left <= 60000 ? Math.ceil(left / 1000) : 0
}
