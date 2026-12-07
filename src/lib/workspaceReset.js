// ─── lib/workspaceReset.js ────────────────────────────────────────────────────
//
// step073. Pure helper for "forget everything about the previous company".
// `stores` is a list of zustand stores ({ setState, getInitialState }); each is
// put back to its initial state. Which stores are on the list lives in
// stores/workspaceStore.js (WORKSPACE_STORES) — one list, one place to add to.

export function resetStores(stores) {
  let n = 0
  for (const s of stores) {
    if (s && typeof s.setState === 'function' && typeof s.getInitialState === 'function') {
      s.setState(s.getInitialState(), true)
      n += 1
    }
  }
  return n
}
