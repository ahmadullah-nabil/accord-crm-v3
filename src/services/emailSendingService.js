// ─── Email sending service (step116 Batch 4) ──────────────────────────────────
// Calls the Edge Function email-sending (Admin only). The browser never sees the mail password or login: the function returns only the
// provider name, the sender address, the NAMES of any missing secrets and the newest send errors.
import { callFunction } from './accountAdminService.js'

const FN = 'email-sending'

/** { configured, provider, fromAddress, missing: string[], errors: [{ kind, person, meeting, message, at }] } */
export const getEmailSendingStatus = () => callFunction(FN, { action: 'status' })

/** Sends ONE test email to the signed-in person's own address. { ok:true, provider, to } or { ok:false, kind, message }. */
export const sendTestEmail = () => callFunction(FN, { action: 'test' })
