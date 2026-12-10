// ─── PendingInvitations (Members, Invitations tab) ───────────────────────────
// step118: design-reference/members-invitations.html. Person, Role, Invited ("Emailed 7 Dec, by Nabil" / "Link only, by Nabil, 28 Nov"),
// Status ("Pending, 5 days left" / "Expired") and the row's buttons:
//   Resend email   a NEW link, e-mailed (the earlier link stops working); at most once a minute per invitation
//   Copy link      a NEW link, copied and shown once (an existing link cannot be read back: only its hash is stored; the earlier one stops working)
//   Send again     for an expired invitation: a new 7-day link (e-mailed if the first one was, otherwise shown to copy)
//   Revoke         the link stops working at once (asks first)
// Accepted and revoked invitations are not listed: an accepted one is a member now, in the Team tab.
import React, { useEffect, useState } from 'react'
import { useInvitations, useReissueInvite, useRevokeInvitation } from '../../hooks/useInvitations.js'
import { useWorkspaceUsers } from '../../hooks/useUserManagement.js'
import { buildInviteUrl } from '../../lib/inviteRules.js'
import { statusText, STATUS_TONE, invitedText, invitationActions, resendWaitSeconds } from '../../lib/invitationView.js'
import { Avatar } from '../ui/Avatar.jsx'
import { ConfirmDialog, LoadingCard } from '../ui/StateCards.jsx'
import { GridTable, GridRow } from './GridTable.jsx'
import { RoleChip } from './RoleChip.jsx'
import { InviteResultDialog } from './InviteResultDialog.jsx'

export const INVITE_COLS = '2fr 1fr 1.4fr 1.2fr 330px'
const BTN = 'btn-secondary !min-h-9 !px-3 whitespace-nowrap'

export function PendingInvitations() {
  const { data: all = [], isLoading } = useInvitations()
  const { data: users = [] } = useWorkspaceUsers()
  const reissue = useReissueInvite()
  const revoke = useRevokeInvitation()
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)   // the dialog: { kind, inv, url, expiresAt, reason }
  const [tryError, setTryError] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 5000); return () => clearInterval(t) }, [])

  if (isLoading) return <LoadingCard rows={3} />
  const invitations = all.filter((i) => i.displayStatus === 'pending' || i.displayStatus === 'expired')
  const who = (id) => users.find((u) => u.id === id)?.name || ''

  // One call: a new link (+ the e-mail when asked). The answer decides which dialog opens.
  const run = async (inv, { sendEmail, copy = false }) => {
    setError(''); setTryError('')
    try {
      const r = await reissue.mutateAsync({ id: inv.id, sendEmail })
      const url = buildInviteUrl(window.location.origin, r.token)
      if (copy) { try { await navigator.clipboard.writeText(url) } catch { /* the dialog still shows it */ } }
      const base = { inv, url, expiresAt: r.invite.expiresAt, email: r.invite.email }
      if (sendEmail) setResult(r.email?.sent ? { ...base, kind: 'sent' } : { ...base, kind: 'notSent', reason: r.email?.error })
      else setResult({ ...base, kind: 'link', replaced: true, title: copy ? 'Link copied' : 'New invite link' })
      return r
    } catch (e) { setError(e.message); return null }
  }
  const tryAgain = async () => {
    setTryError('')
    try {
      const r = await reissue.mutateAsync({ id: result.inv.id, sendEmail: true })
      const url = buildInviteUrl(window.location.origin, r.token)
      const base = { inv: result.inv, url, expiresAt: r.invite.expiresAt, email: r.invite.email }
      setResult(r.email?.sent ? { ...base, kind: 'sent' } : { ...base, kind: 'notSent', reason: r.email?.error })
    } catch (e) { setTryError(e.message) }
  }
  const doRevoke = async () => {
    const inv = confirm
    setError('')
    try { await revoke.mutateAsync(inv.id); setConfirm(null) } catch (e) { setConfirm(null); setError(e.message) }
  }

  if (invitations.length === 0) return <p className="text-ds-14 text-gray-500 m-0">No pending invitations. Accepted invitations move to the Team tab.</p>

  return (
    <div className="flex flex-col gap-3">
      {error && <p className="text-sm text-chip-red" role="alert">{error}</p>}
      <GridTable cols={INVITE_COLS} label="Invitations" heads={['Person', 'Role', 'Invited', 'Status', '']}>
        {invitations.map((inv) => {
          const st = inv.displayStatus
          const actions = invitationActions(inv)
          const wait = resendWaitSeconds(inv)
          return (
            <GridRow key={inv.id} cols={INVITE_COLS}>
              <div className="flex gap-3 items-center">
                <Avatar name={inv.fullName || inv.email || '?'} size="row" tinted photo={false} />
                <div className="min-w-0">
                  <div className="font-semibold truncate">{inv.fullName || '—'}</div>
                  <div className="text-ds-12.5 text-gray-500 truncate">{inv.email}</div>
                </div>
              </div>
              <RoleChip role={inv.role} />
              <div className={`text-ds-13.5 ${inv.emailStatus === 'failed' ? 'text-chip-red' : ''}`}>{invitedText(inv, who(inv.invitedBy))}</div>
              <span className={`badge ${STATUS_TONE[st]}`}>{statusText(st, inv.expiresAt)}</span>
              <div className="flex gap-2 justify-end">
                {actions.includes('resend') && (
                  <button type="button" className={BTN} disabled={reissue.isPending || wait > 0} onClick={() => run(inv, { sendEmail: true })}
                          title={wait > 0 ? `Works once a minute. Try again in ${wait} s.` : 'Make a new link and email it. The earlier link stops working.'}>Resend email</button>
                )}
                {actions.includes('copy') && (
                  <button type="button" className={BTN} disabled={reissue.isPending} onClick={() => run(inv, { sendEmail: false, copy: true })}
                          title="Make a new link and copy it. The earlier link stops working.">Copy link</button>
                )}
                {actions.includes('again') && (
                  <button type="button" className={BTN} disabled={reissue.isPending} onClick={() => run(inv, { sendEmail: Boolean(inv.emailedAt || inv.emailStatus === 'failed') })}>Send again</button>
                )}
                {actions.includes('revoke') && <button type="button" className={BTN} onClick={() => setConfirm(inv)}>Revoke</button>}
              </div>
            </GridRow>
          )
        })}
      </GridTable>
      <p className="text-ds-12.5 text-gray-500 m-0">Resend email works once a minute. Revoke removes the link at once. Accepted invitations move to the Team tab.</p>

      <ConfirmDialog open={Boolean(confirm)} title={`Revoke the invitation for ${confirm?.email ?? ''}?`}
        body="Their link stops working at once. You can invite them again later."
        confirmLabel="Revoke" busy={revoke.isPending} onConfirm={doRevoke} onCancel={() => setConfirm(null)} />

      {result && <InviteResultDialog {...result} onTryAgain={tryAgain} trying={reissue.isPending} tryError={tryError} onClose={() => { setResult(null); setTryError('') }} />}
    </div>
  )
}

export default PendingInvitations
