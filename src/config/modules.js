// ─── Module switch (step109) ─────────────────────────────────────────────────
// Single place that decides which workspace modules exist in navigation,
// search, quick actions and routes. Disabled modules keep their tables, data
// and code — they are only hidden and their routes redirect to the dashboard.
// Admin/account pages (Members, Modules, Settings…) are not modules.

export const ENABLED_MODULES = [
  'dashboard', 'leads', 'prospects', 'clients',
  'tasks', 'meetings', 'notifications', 'analytics',
]

export const DISABLED_MODULES = ['contacts', 'opportunities']

export function isModuleEnabled(key, enabled = ENABLED_MODULES) {
  return enabled.includes(String(key || '').toLowerCase())
}

// Path → module key ('/contacts/abc' → 'contacts')
export function moduleForPath(path) {
  const seg = String(path || '').split('?')[0].split('/').filter(Boolean)[0]
  return seg || ''
}

// Where a path should go when its module is disabled (null = leave alone).
export function redirectForPath(path, enabled = ENABLED_MODULES) {
  const key = moduleForPath(path)
  if (DISABLED_MODULES.includes(key) && !isModuleEnabled(key, enabled)) return '/dashboard'
  return null
}

export function filterByModule(items, getKey, enabled = ENABLED_MODULES) {
  return items.filter((i) => {
    const k = getKey(i)
    return !DISABLED_MODULES.includes(k) || isModuleEnabled(k, enabled)
  })
}

/** Related-to choices for tasks/meetings: 'Contact' is dropped while Contacts is off,
 *  but a record that already points at a contact still shows its current value. */
export function relatedTypeOptions(types, current, enabled = ENABLED_MODULES) {
  return types.filter((t) => (t !== 'Contact' || isModuleEnabled('contacts', enabled) || t === current)
    && (t !== 'Opportunity' || isModuleEnabled('opportunities', enabled) || t === current))
}
