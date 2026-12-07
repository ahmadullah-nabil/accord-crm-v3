// step091 (B1). The top-bar title is always the SECTION name — a detail page
// (/leads/abc) shows "Leads", never the app name and never the record.
const SECTIONS = {
  dashboard: 'Dashboard', leads: 'Leads', prospects: 'Prospects', clients: 'Clients',
  contacts: 'Contacts', meetings: 'Meetings', tasks: 'Tasks', opportunities: 'Opportunities',
  analytics: 'Analytics', notifications: 'Notifications', settings: 'Settings',
  modules: 'Modules', users: 'Members',
}
export function sectionTitle(pathname) {
  const seg = String(pathname ?? '').split('/').filter(Boolean)[0]
  return SECTIONS[seg] ?? 'Accord CRM'
}
