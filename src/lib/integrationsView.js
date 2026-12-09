// step115b Batch 5 follow-up: Settings > Integrations draws ONE row per provider (Google, Microsoft) with a Mail line and a
// Calendar line inside it. This is the pure part: group the server catalogue + the user's connected accounts into those rows.
// A capability is connected when some account for the provider holds it (same rule the page used per capability before).
export const CAPABILITY_ORDER = [['email', 'Mail'], ['calendar', 'Calendar']]

export function providerRows(catalogue, accounts, meta) {
  return (catalogue ?? []).map((p) => {
    const m = meta[p.id] ?? { label: p.id, capabilityLabels: {} }
    const caps = CAPABILITY_ORDER.filter(([key]) => (p.capabilities ?? []).includes(key))
    return {
      id: p.id,
      label: m.label,
      description: m.note ?? '',
      lines: caps.map(([key, label]) => {
        const account = (accounts ?? []).find((a) => a.provider === p.id && (a.capabilities ?? []).includes(key)) ?? null
        return { capability: key, label, account, connected: Boolean(account) }
      }),
    }
  })
}
