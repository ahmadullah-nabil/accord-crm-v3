// ─── PendingInvitations (Members, Invitations tab) ───────────────────────────
// step106 logic, step115b Batch 5 look (design-reference/members-invitations.html). Every invitation of the active company
// with its status. "New link" makes a NEW one-time link (the old one stops working) and shows it once; Revoke kills the link at
// once (asks first). A plain token is never available again (only its hash is stored), so the design's "Copy link" cannot
// exist: a new link is what an admin can really get. Nothing is emailed.
import React, { useState } from 'react'
import { useInvitations, useReissueInvite, useRevokeInvitation } from '../../hooks/useInvitations.js'
import { useWorkspaceUsers } from '../../hooks/useUserManagement.js'
import { buildInviteUrl, INVITE_DAYS } from '../../lib/inviteRules.js'
import { statusText, STATUS_TONE, invitedLine } from '../../lib/invitationView.js'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { Avatar } from '../ui/Avatar.jsx'
import { ConfirmDialog, LoadingCard } from '../ui/StateCards.jsx'
import { ShowOnce } from './ShowOnce.jsx'
import { GridTable, GridRow } from './GridTable.jsx'
import { RoleChip } from './RoleChip.jsx'

export const INVITE_COLS = '2.2fr 1fr 1.3fr 1.1fr 220px'

export function PendingInvitations() {
  const { data: invitations = [], isLoading } = useInvitations()
  const { data: users = [] } = useWorkspaceUsers()
  const reissue = useReissueInvite()
  const revoke = useRevokeInvitation()
  const [error, setError] = useState('')
  const [link, setLink] = useState(null)       // { email, url, expiresAt } — shown once
  const [confirm, setConfirm] = useState(null) // the invitation being revoked

  if (isLoading) return <LoadingCard rows={3} />
  const who = (id) => users.find((u) => u.id === id)?.name || ''

  const doReissue = async (inv) => {
    setError('')
    try {
      const r = await reissue.mutateAsync(inv.id)
      setLink({ email: r.invite.email, url: buildInviteUrl(window.location.origin, r.token), expiresAt: r.invite.expiresAt })
    } catch (e) { setError(e.message) }
  }
  const doRevoke = async () => {
    const inv = confirm
    setError('')
    try { await revoke.mutateAsync(inv.id); setConfirm(null) } catch (e) { setConfirm(null); setError(e.message) }
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <p className="text-sm text-chip-red" role="alert">{error}</p>}
      <GridTable cols={INVITE_COLS} label="Invitations" heads={['Person', 'Role', 'Invited', 'Status', '']}>
        {invitations.map((inv) => {
          const st = inv.displayStatus
          return (
            <GridRow key={inv.id} cols={INVITE_COLS}>
              <div className="flex gap-3 items-center">
                <Avatar name={inv.fullName || inv.email || '?'} size="row" tinted />
                <div className="min-w-0">
                  <div className="font-semibold truncate">{inv.fullName || '—'}</div>
                  <div className="text-ds-12.5 text-gray-500 truncate">{inv.email}</div>
                </div>
              </div>
              <RoleChip role={inv.role} />
              <div>{invitedLine(who(inv.invitedBy), inv.createdAt)}</div>
              <span className={`badge ${STATUS_TONE[st]}`}>{statusText(st, inv.expiresAt)}</span>
              <div className="flex gap-2 justify-end">
                {st !== 'used' && (
                  <button type="button" onClick={() => doReissue(inv)} disabled={reissue.isPending} className="btn-secondary"
                          title="Make a new link. The old one stops working.">New link</button>
                )}
                {(st === 'pending' || st === 'expired') && (
                  <button type="button" onClick={() => setConfirm(inv)} className="btn-secondary">Revoke</button>
                )}
              </div>
            </GridRow>
          )
        })}
      </GridTable>
      <p className="text-ds-12.5 text-gray-500">Invitation links expire. Revoking removes the link at once. Accepted invitations move to the Team tab.</p>

      <ConfirmDialog open={Boolean(confirm)} title={`Revoke the invitation for ${confirm?.email ?? ''}?`}
        body="Their link stops working at once. You can invite them again later."
        confirmLabel="Revoke" busy={revoke.isPending} onConfirm={doRevoke} onCancel={() => setConfirm(null)} />

      {link && (
        <Modal open onClose={() => setLink(null)} title="New invite link" size="md">
          <ModalBody>
            <div className="space-y-4">
              <ShowOnce label={`New link for ${link.email}`} value={link.url}
                note={`Send this link to the person. It works once and expires on ${new Date(link.expiresAt).toLocaleDateString()} (${INVITE_DAYS} days). The previous link no longer works. You will not be able to see this one again.`} />
              <div className="flex justify-end"><button type="button" className="btn-primary" onClick={() => setLink(null)}>Done</button></div>
            </div>
          </ModalBody>
        </Modal>
      )}
    </div>
  )
}

export default PendingInvitations
