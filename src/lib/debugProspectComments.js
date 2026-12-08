// ─── debugProspectComments ────────────────────────────────────────────────────
// step106. TEMPORARY, removable diagnostics for "a comment appears, then disappears".
// Off unless localStorage.debugProspectComments = '1'. Prints which company the comment was
// written under, which one the database returned, which one the list is read under, the query
// key and the rows that came back. Never prints comment text or any token.
// Remove: delete this file and the dbg() lines marked "step106 debug".
export const debugCommentsOn = () => {
  try { return globalThis.localStorage?.getItem('debugProspectComments') === '1' } catch { return false }
}
export function dbg(label, data) {
  if (!debugCommentsOn()) return
  // eslint-disable-next-line no-console
  console.log(`[debugProspectComments] ${label}`, data)
}
