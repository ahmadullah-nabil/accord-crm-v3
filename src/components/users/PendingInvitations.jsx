// ─── PendingInvitations ───────────────────────────────────────────────────────
// step106. The Invitations tab: every invitation of the active company with its status
// (pending, expired, used, revoked), who created it and when. Re-issue makes a NEW one-time link
// (the old one stops working) and shows it once; Revoke kills the link at once. A plain token is
// never available again: only its hash is stored.
import React, { useState } from 'react'
import { RefreshCw, Ban } from 'lucide-react'
import { useInvitations, useReissueInvite, useRevokeInvitation } from '../../hooks/useInvitations.js'
import { useWorkspaceUsers } from '../../hooks/useUserManagement.js'
import { buildInviteUrl, INVITE_DAYS } from '../../lib/inviteRules.js'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { ShowOnce } from './ShowOnce.jsx'

const STATUS_STYLE = {
  pending: 'bg-emerald-50 text-emerald-700',
  expired: 'bg-amber-50 text-amber-700',
  used:    'bg-gray-100 text-gray-600',
  revoked: 'bg-red-50 text-red-700',
}
const fmt = (d) => (d ? new Date(d).toLocaleDateString() : '—')

export function PendingInvitations() {
  const { data: invitations = [], isLoading } = useInvitations()
  const { data: users = [] } = useWorkspaceUsers()
  const reissue = useReissueInvite()
  const revoke = useRevokeInvitation()
  const [error, setError] = useState('')
  const [link, setLink] = useState(null)       // { email, url, expiresAt } — shown once
  const [confirmId, setConfirmId] = useState('')

  if (isLoading) return null
  const who = (id) => users.find((u) => u.id === id)?.name || '—'

  const doReissue = async (inv) => {
    setError('')
    try {
      const r = await reissue.mutateAsync(inv.id)
      setLink({ email: r.invite.email, url: buildInviteUrl(window.location.origin, r.token), expiresAt: r.invite.expiresAt })
    } catch (e) { setError(e.message) }
  }
  const doRevoke = async (inv) => {
    setError(''); setConfirmId('')
    try { await revoke.mutateAsync(inv.id) } catch (e) { setError(e.message) }
  }

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-left text-xs font-medium text-gray-500">
              <th className="px-4 py-2.5">Person</th><th className="px-4 py-2.5">Role</th><th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Created by</th><th className="px-4 py-2.5">Created</th><th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {invitations.map((inv) => {
              const st = inv.displayStatus
              return (
                <tr key={inv.id} className="border-b border-gray-50 last:border-0">
                  <td className="px-4 py-2.5"><p className="font-medium text-gray-900">{inv.fullName || '—'}</p><p className="text-xs text-gray-400">{inv.email}</p></td>
                  <td className="px-4 py-2.5 text-xs text-gray-600">{inv.role}</td>
                  <td className="px-4 py-2.5">
                    <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full capitalize ${STATUS_STYLE[st]}`}>{st}</span>
                    {st === 'pending' && <span className="block text-xs text-gray-400">until {fmt(inv.expiresAt)}</span>}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-gray-600">{who(inv.invitedBy)}</td>
                  <td className="px-4 py-2.5 text-xs text-gray-600">{fmt(inv.createdAt)}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-end gap-1.5">
                      {st !== 'used' && (
                        <button type="button" onClick={() => doReissue(inv)} disabled={reissue.isPending}
                                className="text-xs px-2.5 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 inline-flex items-center gap-1.5 disabled:opacity-60"
                                title="Make a new link. The old one stops working.">
                          <RefreshCw size={12} /> Re-issue link
                        </button>
                      )}
                      {(st === 'pending' || st === 'expired') && (confirmId === inv.id ? (
                        <>
                          <button type="button" onClick={() => doRevoke(inv)} className="text-xs px-2.5 py-1.5 rounded-lg bg-red-500 text-onfill hover:bg-red-600">Revoke</button>
                          <button type="button" onClick={() => setConfirmId('')} className="text-xs px-2 py-1.5 rounded-lg text-gray-500 hover:bg-gray-100">Cancel</button>
                        </>
                      ) : (
                        <button type="button" onClick={() => setConfirmId(inv.id)}
                                className="text-xs px-2.5 py-1.5 rounded-lg border border-gray-200 hover:bg-red-50 hover:text-red-600 inline-flex items-center gap-1.5">
                          <Ban size={12} /> Revoke
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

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
