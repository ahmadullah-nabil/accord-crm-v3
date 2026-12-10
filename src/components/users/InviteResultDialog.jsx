// ─── InviteResultDialog ───────────────────────────────────────────────────────
// step118: the three answers of design-reference/add-member-dialog.html ("After sending", "If the email fails") plus the plain link.
//   kind 'sent'      ✓ "Invitation sent"                    We emailed <email>. The link works once and expires in 7 days.   Copy link · Done
//   kind 'notSent'   ! "Member added, email not sent"       <reason>. The invitation exists, so share the link yourself, or try the email again.   Copy link · Try email again
//   kind 'link'      "Invitation ready" / "New invite link"  Nothing was emailed; the link is shown once.   Copy link · Done
// The link is shown ONCE: it lives only in the caller's state (only its hash is stored on the server).
import React, { useState } from 'react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { INVITE_DAYS } from '../../lib/inviteRules.js'

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { /* fall back */ }
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok
  } catch { return false }
}

export function InviteResultDialog({ kind, email, url, expiresAt, reason, title, replaced = false, onTryAgain, trying = false, tryError = '', onClose }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => { if (await copyText(url)) { setCopied(true); setTimeout(() => setCopied(false), 2000) } }
  const sent = kind === 'sent'
  const notSent = kind === 'notSent'
  const heading = title || (sent ? 'Invitation sent' : notSent ? 'Member added, email not sent' : 'Invitation ready')
  const mark = sent ? { cls: 'bg-chip-green-bg text-chip-green', ch: '✓' } : notSent ? { cls: 'bg-chip-amber-bg text-chip-amber', ch: '!' } : null
  const until = expiresAt ? new Date(expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
  return (
    <Modal open onClose={onClose} title={heading} size="md"
           footer={<>
             {notSent && <button type="button" className="btn-secondary min-h-11" onClick={onTryAgain} disabled={trying}>{trying ? 'Sending…' : 'Try email again'}</button>}
             <button type="button" className={`${notSent ? 'btn-secondary' : 'btn-secondary'} min-h-11`} onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
             {!notSent && <button type="button" className="btn-primary min-h-11" onClick={onClose}>Done</button>}
             {notSent && <button type="button" className="btn-primary min-h-11" onClick={onClose}>Done</button>}
           </>}>
      <ModalBody>
        <div className="flex flex-col gap-4">
          <div className="flex gap-3 items-start">
            {mark && <span aria-hidden="true" className={`flex-none w-9 h-9 rounded-full inline-flex items-center justify-center font-bold ${mark.cls}`}>{mark.ch}</span>}
            <div className="text-ds-14 text-gray-700">
              {sent && <>We emailed <b>{email}</b>. The link works once and expires in {INVITE_DAYS} days.</>}
              {notSent && <>{reason || 'The email could not be sent.'} The invitation exists, so share the link yourself, or try the email again.</>}
              {!sent && !notSent && <>Nothing was emailed. Send this link to <b>{email}</b> yourself. It works once{until ? ` and expires on ${until}` : ''} ({INVITE_DAYS} days).{replaced ? ' The earlier link no longer works.' : ''}</>}
            </div>
          </div>
          {tryError && <p role="alert" className="text-ds-13 text-chip-red m-0">{tryError}</p>}
          <div>
            <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label={`Invitation link for ${email}`} className="input-base w-full font-mono text-xs" />
            <p className="text-xs text-gray-500 mt-2 mb-0">You will not be able to see this link again. Make a new one from Invitations if needed.</p>
          </div>
        </div>
      </ModalBody>
    </Modal>
  )
}

export default InviteResultDialog
