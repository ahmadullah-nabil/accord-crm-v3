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
