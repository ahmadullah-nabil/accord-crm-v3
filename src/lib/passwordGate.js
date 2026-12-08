// ─── passwordGate ─────────────────────────────────────────────────────────────
// step106. The decision for "must this person set a new password first?", pure so it is tested.
// Enforced in the UI (ProtectedRoute shows only the Set-new-password page) and as a write
// backstop in the Supabase client (lib/fetchGuard.js). Neither is a server-side lock: see the
// handover for what a token claim could add.

/** 'login' | 'force-change' | 'allow' for any route. The path is deliberately not an input:
 *  a flagged person sees the same page on every route, deep links and reloads included. */
export function gateDecision({ isAuthenticated, mustChange }) {
  if (!isAuthenticated) return 'login'
  return mustChange ? 'force-change' : 'allow'
}

/** What a flagged session may still do. Signing out is always possible. */
export function allowedWhileGated(action) {
  return action === 'signOut' || action === 'changePassword'
}

export const GATE_WRITE_MESSAGE = 'Set your new password first. Your account cannot save changes until you do.'

/** Message when a data write must be refused for this user, else null. */
export const writeBlockedMessage = (user) => (user?.mustChangePassword ? GATE_WRITE_MESSAGE : null)

/**
 * The change-password sequence, with its steps injected so the order and the failure rules are
 * tested: 1. update the password, 2. ask the server to clear the flag (it clears only if the new
 * password really works), 3. refresh the session. The flag is only treated as cleared after step 2
 * succeeded; a failure at 1 or 2 leaves it on and never reaches the later steps.
 * → { ok: true } | { ok: false, step: 'update' | 'clear', error }
 */
export async function runPasswordChange({ updatePassword, clearFlag, refreshSession }) {
  try { await updatePassword() } catch (error) { return { ok: false, step: 'update', error } }
  try { await clearFlag() } catch (error) { return { ok: false, step: 'clear', error } }
  try { await refreshSession?.() } catch { /* the password is changed and the flag cleared; a stale token is renewed on next use */ }
  return { ok: true }
}
