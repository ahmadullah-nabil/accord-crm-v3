import { applyMembers } from './fixturesMembers.js'
// step115b: fixture rows for the design harness (dev only, mode=design). Sample data mirrors design-reference/.
// Grown per batch. Nothing here ships: this folder is only imported through fakeSupabase.js in design mode.
// The diff script pins the browser clock to Wed 9 Dec 2026, the "today" every design file was drawn on.
export const ORG_ID = '00000000-0000-4000-8000-0000000000a1'
export const ORG2_ID = '00000000-0000-4000-8000-0000000000a2'
export const USER_ID = '00000000-0000-4000-8000-0000000000b1'

const NOW = '2026-12-09T08:00:00Z'
const id = (kind, n) => `${kind}-${n}`

// ── Tasks ─────────────────────────────────────────────────────────────────────
const T = (n, title, due, extra = {}) => ({
  id: id('task', n), org_id: ORG_ID, title, due_date: due, status: 'Todo', priority: 'Medium', type: 'Follow-up',
  assignee: 'Nabil', related_type: 'Lead', related_id: id('lead', 900 + n), related_label: '', created_at: NOW, ...extra,
})
const tasks = [
  T(1, 'Follow-up, Selise + Sorborno', '2026-10-11', { related_label: 'Selise + Sorborno', assignee: 'Nabil' }),
  T(2, 'Follow-up, Carnival Internet', '2026-12-03', { related_label: 'Saidar Rahman, Carnival Internet', description: 'Financial Proposal' }),
  T(3, 'Follow-up, Petromax LPG', '2026-12-13', { related_label: 'Bablu, Petromax LPG' }),
  T(4, 'Follow-up, Ulkasemi', '2026-12-13', { related_label: 'Ulkasemi' }),
  T(5, 'Follow-up, Rainbow Agro', '2026-12-13', { related_label: 'Bahar, Rainbow Agro' }),
  T(6, 'Follow-up, DHL', '2026-12-13', { related_label: 'Shahrear, DHL' }),
  T(7, 'Follow-up, Fiftytwo Digital Ltd.', '2026-12-13', { related_label: 'Khan, Fiftytwo Digital Ltd.' }),
  T(8, 'Follow-up, Navitas', '2026-12-13', { related_label: 'Rafiqul Islam, Navitas' }),
  T(9, 'Follow-up, Prime Bank (FMS)', '2026-12-14', { related_label: 'Partha, Prime Bank (FMS)' }),
  T(10, 'Follow-up, Prime Bank', '2026-12-14', { related_label: 'Partha, Prime Bank' }),
  T(11, 'Follow-up, Nevian Lifescience PLC', '2026-12-15', { related_label: 'Nevian Lifescience PLC' }),
  T(12, 'Follow-up, MUJI', '2026-12-17', { related_label: 'MUJI' }),
  T(13, 'Follow-up, Tata Consumer', '2026-12-17', { related_label: 'Tata Consumer' }),
  T(14, 'Follow-up, Square Toiletries', '2026-12-17', { related_label: 'Square Toiletries' }),
  T(15, 'Follow-up, Uniqlo', '2026-12-18', { related_label: 'Uniqlo' }),
  T(16, 'Follow-up, Godrej Household', '2026-12-25', { related_label: 'Godrej Household' }),
  T(17, 'Follow-up, Swiss Biohygienic', '2026-12-27', { related_label: 'Swiss Biohygienic' }),
]
// 6 more "later this month" so the open count reads like the design (23 open)
for (let i = 0; i < 6; i++) tasks.push(T(18 + i, `Follow-up, Sample ${i + 1}`, '2027-01-05', { related_label: `Sample ${i + 1}` }))

// ── Meetings ──────────────────────────────────────────────────────────────────
const M = (n, title, date, time, mins, type, label, extra = {}) => ({
  id: id('meeting', n), org_id: ORG_ID, title, scheduled_date: date, scheduled_time: time, duration_mins: mins,
  status: 'Scheduled', type, organizer: 'Nabil', related_type: 'Lead', related_label: label, location: '', created_at: NOW, ...extra,
})
const meetings = [
  M(1, 'Follow-up call, Prime Bank (FMS)', '2026-12-14', '11:00', 30, 'Follow-up', 'Partha, Prime Bank (FMS)', { location: 'Phone' }),
  M(2, 'Negotiation, Nevian Lifescience PLC', '2026-12-17', '15:00', 45, 'Negotiation', 'Nevian Lifescience PLC (Novartis)', { location: 'In person' }),
  M(3, 'Product demo, Carnival Internet', '2026-12-24', '09:00', 60, 'Demo', 'Saidar Rahman, Carnival Internet', { location: 'Google Meet', starts_at: '2026-12-24T03:00:00.000Z', location_url: 'https://meet.google.com/abc-defg-hij', related_id: 'lead-902', description: 'Walk through payroll and attendance modules, confirm headcount and customization scope, agree the next step on the financial proposal.', attendees: [{ name: 'Saidar Rahman', email: 'saidar@carnival.example' }, { name: 'Rafiq Hasan', email: 'rafiq@carnival.example' }, { name: 'Tania Akter', email: 'tania@carnival.example' }] }),
]

// ── Leads ─────────────────────────────────────────────────────────────────────
const L = (n, name, p = {}) => ({
  id: id('lead', n), org_id: ORG_ID, name, company: name, email: '', phone: '', stage: 'New', source: '', assignee: '',
  priority: 'High', status: 'active', modules: [], otc: null, mmc: null, amc: null, recurring_type: null, headcount: null,
  created_at: NOW, converted_client_id: null, ...p,
})
const leads = [
  L(1, 'Robi', { otc: 700000, mmc: 80000, recurring_type: 'mmc', assigned_manager_name: 'Nabil', contact_name: 'Robi' }),
  L(2, 'Skyro', { email: 'existing@skyro.example', phone: '+8801700009999' }),
  L(3, 'bKash', { source: 'Recommendation' }),
  L(4, 'Navitas', { name: 'Rafiqul Islam · Operations Coordinator', otc: 50000, mmc: 10000, recurring_type: 'mmc', source: 'Web Search' }),
  L(5, 'Coats Bangladesh'),
  L(6, 'Nevian Lifescience PLC (Novartis)', { otc: 100000, mmc: 45000, recurring_type: 'mmc', source: 'Recommendation' }),
  L(7, 'Cathay Pacific', { source: 'Recommendation' }),
  L(8, 'Talent Centric', { otc: 100000, mmc: 80000, recurring_type: 'mmc', source: 'Recommendation' }),
  L(9, 'Chevron Bangladesh', { otc: 200000, mmc: 70000, recurring_type: 'mmc', source: 'Recommendation', priority: 'Medium' }),
  L(10, 'IPDC Finance', { name: 'Fahmida Apa', source: 'Other: SC', priority: 'Medium' }),
  L(11, 'Prime Bank (FMS)', { name: 'Partha', otc: 3150000, amc: 567000, recurring_type: 'amc', source: 'Tender' }),
  L(12, 'Godrej Household Products (BD) Pvt. Ltd', { name: 'Fatema Akter · Country Lead, HR', otc: 100000, mmc: 95000, recurring_type: 'mmc', source: 'Recommendation' }),
]
// filler so the tab counts match the design: Active 28, Paused 15, Unlikely 6, Lost 8 (All 57)
const fill = (status, count, start) => { for (let i = 0; i < count; i++) leads.push(L(start + i, `Sample company ${start + i}`, { status, priority: 'Medium' })) }
fill('active', 16, 100); fill('paused', 15, 200); fill('unlikely', 6, 300); fill('lost', 8, 400)

// ── Clients + commercial terms ───────────────────────────────────────────────
const C = (n, name, headcount, extra = {}) => ({
  id: id('client', n), org_id: ORG_ID, name, status: 'Active', assignee: 'Nabil', assigned_manager_name: 'Nabil',
  modules: n === 1 ? [] : ['HR & Admin Portal', 'ESS', 'Leave', 'Payroll', 'Attendance', 'Recruitment', 'Appraisal', 'Training', 'Assets'],
  headcount, created_at: NOW, ...extra,
})
const clients = [
  C(1, 'BMIT Solutions Limited', 80),
  C(2, 'Gulshan Club', 400, { monthly_override: 60000 }),
  C(3, 'Petromax LPG', 500, { contract_end_date: '2028-12-31' }),
  C(4, 'Ulkasemi Pvt. Limited', 501),
]
// client-detail design sample: Northwind Textiles Ltd. `_detail_only` rows are served only when asked for by id, so the
// Clients list keeps its four rows (see fakeSupabase.js).
clients.push(C(9, 'Northwind Textiles Ltd', 250, {
  _detail_only: true, assigned_manager_user_id: USER_ID, modules: ['Payroll', 'Attendance', 'Leave', 'Provident Fund'],
  signing_date: '2026-12-03', contract_start_date: '2026-12-09', term_months: 24, contract_end_date: '2028-12-08',
  subdomain: 'northwind.accordhrm.com',
}))
const client_commercial_terms = [{
  id: 'terms-3', client_id: id('client', 3), status: 'active', recurring_type: 'mmc', headcount: 500, tiers: [], selected_price: 75000,
  otc_amount: 0, start_date: '2026-01-01', lock_months: 24, increase_percent: 10, billing_frequency_months: 1,
  billing_timing: 'arrears', price_review_date: '2029-01-01',
}, {
  id: 'terms-9', client_id: id('client', 9), status: 'active', pricing_mode: 'flat_tier', recurring_type: 'mmc', headcount: 250,
  tiers: [{ up_to: 300, price: 30000 }], selected_price: 30000, otc_amount: 200000,
  otc_plan: [{ label: 'On signing', percent: 40 }, { label: 'On go-live', percent: 30 }, { label: 'On handover', percent: 30 }],
  start_date: '2026-12-09', lock_months: 24, increase_percent: 10, price_step_to_be_agreed: true, billing_frequency_months: 3,
  billing_timing: 'advance', payment_due_days: 15, price_review_date: '2028-10-09', renewal_mode: 'mutual',
  vat_software_percent: 5, managed_support_enabled: false, notice_termination_days: 30, notice_breach_days: 30, extras: [],
}]
const client_contacts = [
  { id: 'cc1', client_id: id('client', 9), name: 'Farhana Karim', role: 'primary', designation: 'HR Manager', phone: null, email: 'farhana@northwind.example', note: null, created_at: '2026-12-03T08:00:00Z' },
  { id: 'cc2', client_id: id('client', 9), name: 'Imran Sheikh', role: 'billing', designation: 'Accounts', phone: null, email: 'imran@northwind.example', note: null, created_at: '2026-12-03T09:00:00Z' },
]
const client_commitments = [
  { id: 'cm1', client_id: id('client', 9), text: 'Free customizations within one year of go-live', due_date: '2027-12-08', status: 'open', note: null },
]
const client_documents = [
  { id: 'cd1', client_id: id('client', 9), attachment_id: 'a1', doc_type: 'agreement', version_label: 'v2', doc_date: '2026-12-03', attachment: { filename: 'Northwind service agreement.pdf', storage_path: 'x/a1.pdf', size_bytes: 482000 } },
  { id: 'cd2', client_id: id('client', 9), attachment_id: 'a2', doc_type: 'proposal', version_label: 'v1', doc_date: '2026-11-20', attachment: { filename: 'Northwind proposal.pdf', storage_path: 'x/a2.pdf', size_bytes: 215000 } },
]

// ── Notifications ────────────────────────────────────────────────────────────
const notifications = [
  { id: 'n1', title: 'Overdue task: Follow-up, Carnival Internet', body: 'This task was due 6 days ago (2026-12-03).', is_read: false, is_pinned: false, created_at: new Date('2026-12-09T05:00:00').toISOString(), category: 'Tasks', type: 'task_overdue', entity_type: 'task', entity_id: 'task-2', actor: 'System', metadata: { dueDate: '2026-12-03', daysOverdue: 6 } },
  { id: 'n2', title: 'Saidar Rahman said Yes', body: 'Product demo, 24 Dec 09:00', is_read: false, is_pinned: false, created_at: new Date('2026-12-09T04:30:00').toISOString(), category: 'Meetings', type: 'meeting_answer', entity_type: 'meeting', entity_id: 'meeting-3', actor: 'Saidar Rahman', metadata: {} },
  { id: 'n3', title: 'Invoice due in 3 days: Petromax LPG', body: 'Billed in advance', is_read: true, is_pinned: false, created_at: new Date('2026-12-08T06:00:00').toISOString(), category: 'Clients', type: 'invoice_due', entity_type: 'client', entity_id: 'client-3', actor: 'System', metadata: {} },
  { id: 'n4', title: 'Overdue task: Follow-up, Carnival Internet', body: 'This task was due 5 days ago (2026-12-03).', is_read: true, is_pinned: false, created_at: new Date('2026-12-08T06:00:00').toISOString(), category: 'Tasks', type: 'task_overdue', entity_type: 'task', entity_id: 'task-2', actor: 'System', metadata: { dueDate: '2026-12-03', daysOverdue: 5 } },
  { id: 'n5', title: 'Overdue task: Follow-up, Carnival Internet', body: 'This task was due 4 days ago (2026-12-03).', is_read: true, is_pinned: false, created_at: new Date('2026-12-07T06:00:00').toISOString(), category: 'Tasks', type: 'task_overdue', entity_type: 'task', entity_id: 'task-2', actor: 'System', metadata: { dueDate: '2026-12-03', daysOverdue: 4 } },
  { id: 'n6', title: 'Overdue task: Follow-up, Selise + Sorborno', body: 'This task was due 57 days ago (2026-10-11).', is_read: false, is_pinned: false, created_at: new Date('2026-12-09T05:00:00').toISOString(), category: 'Tasks', type: 'task_overdue', entity_type: 'task', entity_id: 'task-selise', actor: 'System', metadata: { dueDate: '2026-10-11', daysOverdue: 57 } },
  { id: 'n7', title: 'Rafiq Hasan said Maybe', body: 'Product demo, Carnival Internet, 24 Dec 09:00', is_read: true, is_pinned: false, created_at: new Date('2026-12-08T06:00:00').toISOString(), category: 'Meetings', type: 'meeting_answer', entity_type: 'meeting', entity_id: 'meeting-3', actor: 'Rafiq Hasan', metadata: {} },
  { id: 'n8', title: 'Reminder: Follow-up call, Prime Bank (FMS)', body: 'Today 11:00, Phone', is_read: true, is_pinned: false, created_at: new Date('2026-12-06T06:00:00').toISOString(), category: 'Meetings', type: 'meeting_reminder', entity_type: 'meeting', entity_id: 'meeting-3', actor: 'System', metadata: {} },
  { id: 'n9', title: 'Deal won: Acme', body: '', is_read: false, is_pinned: false, created_at: new Date('2026-12-09T03:00:00').toISOString(), category: 'Deals', type: 'opportunity_won', entity_type: 'opportunity', entity_id: 'opp-1', actor: 'Nabil', metadata: {} },
]

// prospects-list design: 1,143 prospects over six categories; the page shows the first ten rows.
const prospectCategories = [
  ['c1', 'BASIS', 223], ['c2', 'BACCO', 472], ['c3', 'JCIAD', 163],
  ['c4', 'MNC Bangladesh', 225], ['c5', 'Airlines', 36], ['c6', 'HR Consultancy', 24],
].map(([id, name, n], i) => ({ id, name, status: 'active', sort_order: i, _n: n }))
const P = (n, company, cat, count, comment) => ({
  id: 'p' + n, org_id: ORG_ID, category_id: cat, category_name: prospectCategories.find((c) => c.id === cat).name,
  category_status: 'active', company_name: company, comment: comment || '', contact_name: null, contact_phone: null,
  designation: null, headcount: null, created_at: '2026-11-01T08:00:00Z', comment_count: count,
  last_comment_at: count ? '2026-12-01T08:00:00Z' : null, follow_up_count: 0, last_activity_at: count ? '2026-12-01T08:00:00Z' : null,
  status: 'prospect', client_id: null, lead_id: null, client_match: null, lead_match: null, total_count: 1143,
})
const prospectRows = [
  P(1, '1000 CARS COMPANY LIMITED', 'c2', 4, 'Asked us to call after Eid'),
  P(2, '20-20 Technologies Bangladesh Ltd.', 'c1', 0),
  P(3, '24/7 Virtual Assistants', 'c1', 2, 'Sent intro email'),
  P(4, '36 Holding Ltd', 'c2', 1, 'Wrong number, find new contact'),
  P(5, '360-Supports', 'c1', 1, 'Interested in attendance'),
  P(6, '9AM SOLUTION', 'c1', 0),
  P(7, 'A K Khan Telecom Limited', 'c4', 1, 'Called, will revert'),
  P(8, 'A. R. Corporation', 'c2', 0),
  P(9, 'A.O. Smith Bangladesh Private Limited', 'c4', 0),
  P(10, 'Aamra Networks Limited', 'c1', 1, 'Meeting requested'),
]

// prospect-detail design: the first prospect has a phone, a headcount and two comments.
Object.assign(prospectRows[0], { contact_phone: '01710112212', headcount: 30 })
const prospectCommentRows = [
  { id: 'pc1', org_id: ORG_ID, prospect_id: 'p1', body: 'Spoke to the HR head, asked to call back after Eid.', created_by: USER_ID, created_at: new Date(Date.now() - 23 * 3600e3).toISOString(), updated_at: new Date(Date.now() - 23 * 3600e3).toISOString(), author: { name: 'Nabil', avatar_url: null } },
  { id: 'pc2', org_id: ORG_ID, prospect_id: 'p1', body: 'Sent the product brief by email.', created_by: USER_ID, created_at: new Date(Date.now() - 26 * 3600e3).toISOString(), updated_at: new Date(Date.now() - 26 * 3600e3).toISOString(), author: { name: 'Nabil', avatar_url: null } },
]

const activities = [
  { id: 'act-1', type: 'task_created', actor: 'Nabil', action: 'created the task', subject: '', detail: 'From the lead History, imported follow-up', entity_type: 'task', entity_id: 'task-2', metadata: {}, occurred_at: '2026-11-11T08:00:00Z' },
]

// step116: attendee rows. meeting-1 exercises Resend / Not sent - Retry / every answer chip; meeting-3 (the meeting-detail design)
// carries the design's three people with answers (Batch 3). Older meetings with no rows still use the read fallback.
const meetingAttendees = [
  { id: 'att-1', org_id: ORG_ID, meeting_id: 'meeting-1', kind: 'external', user_id: null, email: 'partha@prime.example', name: 'Partha', legacy: false, rsvp: 'yes', rsvp_at: '2026-12-09T03:00:00Z', last_invited_at: '2026-12-08T05:00:00Z', last_invite_sequence: 0, last_send_error: null, created_at: '2026-12-08T04:00:00Z' },
  { id: 'att-2', org_id: ORG_ID, meeting_id: 'meeting-1', kind: 'external', user_id: null, email: 'accounts@prime.example', name: 'Accounts desk', legacy: false, rsvp: 'pending', last_invited_at: null, last_invite_sequence: null, last_send_error: 'The mail server refused the sender address. MAIL_FROM_ADDRESS must be the mailbox itself or one of its aliases.', created_at: '2026-12-08T04:00:00Z' },
  { id: 'att-4', org_id: ORG_ID, meeting_id: 'meeting-1', kind: 'external', user_id: null, email: 'rafiq@prime.example', name: 'Rafiq Hasan', legacy: false, rsvp: 'maybe', rsvp_at: '2026-12-09T04:00:00Z', last_invited_at: '2026-12-08T05:00:00Z', last_invite_sequence: 0, last_send_error: null, created_at: '2026-12-08T04:00:00Z' },
  { id: 'att-5', org_id: ORG_ID, meeting_id: 'meeting-1', kind: 'external', user_id: null, email: 'tania@prime.example', name: 'Tania Akter', legacy: false, rsvp: 'pending', rsvp_at: null, last_invited_at: '2026-12-08T05:00:00Z', last_invite_sequence: 0, last_send_error: null, created_at: '2026-12-08T04:00:00Z' },
  { id: 'att-6', org_id: ORG_ID, meeting_id: 'meeting-1', kind: 'external', user_id: null, email: 'imran@prime.example', name: 'Imran Hossain', legacy: false, rsvp: 'no', rsvp_at: '2026-12-09T05:00:00Z', last_invited_at: '2026-12-08T05:00:00Z', last_invite_sequence: 0, last_send_error: null, created_at: '2026-12-08T04:00:00Z' },
  { id: 'att-7', org_id: ORG_ID, meeting_id: 'meeting-3', kind: 'external', user_id: null, email: 'saidar@carnival.example', name: 'Saidar Rahman', legacy: false, rsvp: 'yes', rsvp_at: '2026-12-09T04:30:00Z', last_invited_at: '2026-12-08T05:00:00Z', last_invite_sequence: 0, last_send_error: null, created_at: '2026-12-08T04:00:00Z' },
  { id: 'att-8', org_id: ORG_ID, meeting_id: 'meeting-3', kind: 'external', user_id: null, email: 'rafiq@carnival.example', name: 'Rafiq Hasan', legacy: false, rsvp: 'maybe', rsvp_at: '2026-12-08T06:00:00Z', last_invited_at: '2026-12-08T05:00:00Z', last_invite_sequence: 0, last_send_error: null, created_at: '2026-12-08T04:00:00Z' },
  { id: 'att-9', org_id: ORG_ID, meeting_id: 'meeting-3', kind: 'external', user_id: null, email: 'tania@carnival.example', name: 'Tania Akter', legacy: false, rsvp: 'pending', rsvp_at: null, last_invited_at: '2026-12-08T05:00:00Z', last_invite_sequence: 0, last_send_error: null, created_at: '2026-12-08T04:00:00Z' },
  { id: 'att-3', org_id: ORG_ID, meeting_id: 'meeting-1', kind: 'external', user_id: null, email: null, name: 'Old Name', legacy: true, rsvp: 'pending', last_invited_at: null, last_invite_sequence: null, last_send_error: null, created_at: '2026-12-08T04:00:00Z' },
]

// ── step117a: offer versions (design-reference/lead-offer.html) and headcount by month (client-headcount.html) ─────────────────
const lead_offer_versions = [
  { id: 'ov-2', lead_id: 'lead-100', version: 2, recurring_type: 'mmc', one_time: 200000, recurring_amount: 30000, pricing_mode: 'flat_tier', rate_per_employee: null,
    covers_up_to: 50, billing_start_offset_months: 3, sent_date: '2026-12-04', proposal_label: 'v2', change_note: null, created_by: 'Nabil', created_at: '2026-12-04T09:00:00Z' },
  { id: 'ov-1', lead_id: 'lead-100', version: 1, recurring_type: 'mmc', one_time: 225000, recurring_amount: 25000, pricing_mode: 'flat_tier', rate_per_employee: null,
    covers_up_to: 50, billing_start_offset_months: 3, sent_date: '2026-11-12', proposal_label: 'v1', change_note: null, created_by: 'Nabil', created_at: '2026-11-12T09:00:00Z' },
]
const hcClient = (n, name, headcount, terms) => {
  clients.push(C(n, name, headcount, { _detail_only: true, assigned_manager_user_id: USER_ID, signing_date: '2026-12-03', contract_start_date: '2026-12-09', term_months: 24, contract_end_date: '2028-12-08' }))
  client_commercial_terms.push({ id: 'terms-' + n, client_id: id('client', n), status: 'active', recurring_type: 'mmc', headcount, otc_amount: 0, start_date: '2026-12-09', lock_months: 24,
    increase_percent: 0, billing_frequency_months: 1, billing_timing: 'arrears', payment_due_days: 15, price_review_date: '2028-10-09', renewal_mode: 'mutual', vat_software_percent: 5,
    managed_support_enabled: false, extras: [], ...terms })
}
hcClient(10, 'Per-employee sample', 47, { pricing_mode: 'per_employee', rate_per_employee: 600, tiers: [], selected_price: 28200 })
hcClient(11, 'Flat 50 sample', 50, { pricing_mode: 'flat_tier', tiers: [{ up_to: 50, price: 30000 }], selected_price: 30000 })
hcClient(12, 'Flat 54 sample', 54, { pricing_mode: 'flat_tier', headcount: 50, tiers: [{ up_to: 50, price: 30000 }], selected_price: 30000 })
const client_headcount_months = [
  { id: 'hm-12', client_id: id('client', 10), month: '2026-12-01', headcount: 47 },
  { id: 'hm-11', client_id: id('client', 10), month: '2026-11-01', headcount: 46 },
  { id: 'hm-10', client_id: id('client', 10), month: '2026-10-01', headcount: 45 },
]

// ── step117b: contracts ending soon (clients-ending-soon.html) and offboarding (offboard-dialog.html) ─────────────────────────────
// `_screen` rows are only served in lists while that design screen is open (fakeSupabase.js); by id they are always served.
const OLD = '2025-06-01T08:00:00Z'
const ending = (n, name, end, mgr, modules, extra = {}) => clients.push(C(n, name, 120, {
  _screen: 'clients-ending-soon', created_at: OLD, assigned_manager_name: mgr, assignee: mgr, modules, contract_start_date: '2025-12-01', term_months: 12, contract_end_date: end, ...extra }))
ending(20, 'Prime Bank (FMS)', '2026-12-28', 'Nabil', ['Payroll', 'ESS'])
ending(21, 'ACI Limited', '2027-01-15', 'Farhana Karim', ['HR & Admin Portal'])
ending(22, 'Petromax LPG', '2027-02-02', 'Nabil', ['Payroll', 'Attendance', 'Leave'])
ending(23, 'Navitas', '2027-02-28', 'Imran Sheikh', ['Payroll'])
ending(24, 'Rainbow Agro', '2026-11-30', 'Farhana Karim', ['Payroll'])
// the dialog sample (active, ended 30 Nov) and the offboarded sample (left 30 Nov)
clients.push(C(30, 'Rainbow Agro', 120, { _detail_only: true, created_at: OLD, assigned_manager_user_id: USER_ID, modules: ['Payroll'], signing_date: '2025-11-20', contract_start_date: '2025-12-01', term_months: 12, contract_end_date: '2026-11-30' }))
clients.push(C(31, 'Rainbow Agro (left)', 120, { _detail_only: true, status: 'Offboarded', created_at: OLD, assigned_manager_user_id: USER_ID, modules: ['Payroll'], signing_date: '2025-11-20', contract_start_date: '2025-12-01', term_months: 12, contract_end_date: '2026-11-30' }))
const client_offboardings = [
  { id: 'off-1', org_id: ORG_ID, client_id: id('client', 31), reason: 'Switched vendor', reason_note: 'Moved to another HR software provider after the renewal quote.', left_on: '2026-11-30', created_by: 'Nabil', created_at: '2026-12-10T08:00:00Z', reactivated_at: null, reactivated_by: null },
  { id: 'off-0', org_id: ORG_ID, client_id: id('client', 25), reason: 'Price', reason_note: null, left_on: '2026-12-02', created_by: 'Nabil', created_at: '2026-12-02T08:00:00Z', reactivated_at: null, reactivated_by: null },
]
clients.push(C(25, 'Offboarded sample Ltd', 60, { status: 'Offboarded', created_at: OLD, _screen: 'clients-ending-soon' }))

export const tables = {
  client_offboardings,
  company_settings: [{ org_id: ORG_ID, name: 'Accord Technologies Limited', website: 'accordhrm.com', phone: '+880 2-5566-7788', tax_id: '', address: 'Dhaka', currency: 'BDT', fiscal_year: 'July', default_vat_rate: 15, logo_path: null }],
  lead_offer_versions, client_headcount_months,
  meeting_attendees: meetingAttendees,
  profiles: [{ id: USER_ID, name: 'Nabil', email: 'nabil@example.com', department: 'Accord', avatar_url: null, is_active: true, role: 'Admin' }],
  org_modules: ['HR & Admin Portal','Payroll','Attendance','Leave','Provident Fund','Gratuity','FMS'].map((name, i) => ({ id: 'mod-' + (i + 1), org_id: ORG_ID, name, status: 'active', sort_order: (i + 1) * 10 })),
  memberships: [{ user_id: USER_ID, org_id: ORG_ID, role: 'Admin', is_active: true }],
  org_modules: ['HR & Admin Portal', 'Payroll', 'Attendance', 'Leave', 'ESS', 'Provident Fund'].map((name, i) => ({ id: `mod-${i + 1}`, org_id: ORG_ID, name, description: null, status: 'active', sort_order: i * 10 })),
  leads, prospects: prospectRows, prospect_comments: prospectCommentRows, prospect_categories: prospectCategories.map(({ _n, ...c }) => c), clients, client_commercial_terms, client_contacts, client_commitments, client_documents, tasks, meetings, notifications, activities,
}

export const rpcs = {
  client_delete_allowed: (a) => {
    const c = clients.find((x) => x.id === a.p_client)
    if (!c || c.status === 'Offboarded' || client_offboardings.some((o) => o.client_id === c.id)) return false
    return Date.parse(c.created_at) > Date.parse('2026-12-09T09:00:00Z') - 14 * 86400000
  },
  offboard_client: (a) => {
    const c = clients.find((x) => x.id === a.p_client_id); if (c) c.status = 'Offboarded'
    const row = { id: 'off-new', org_id: ORG_ID, client_id: a.p_client_id, reason: a.p_reason, reason_note: a.p_note, left_on: a.p_left_on, created_by: 'Nabil', created_at: '2026-12-09T09:00:00Z', reactivated_at: null, reactivated_by: null }
    client_offboardings.unshift(row)
    return row
  },
  reactivate_client: (a) => {
    const c = clients.find((x) => x.id === a.p_client_id)
    if (c) { c.status = 'Active'; c.contract_start_date = a.p_contract_start; c.term_months = a.p_term }
    const o = client_offboardings.find((x) => x.client_id === a.p_client_id && !x.reactivated_at)
    if (o) { o.reactivated_at = '2026-12-09T09:00:00Z'; o.reactivated_by = 'Nabil' }
    return o ?? null
  },
  set_client_headcount_month: (a) => ({ id: 'hm-new', client_id: a.p_client_id, month: a.p_month, headcount: a.p_headcount, created_at: '2026-12-09T09:00:00Z' }),
  revise_lead_offer: (a) => ({ id: 'ov-new', lead_id: a.p_lead_id, version: 3, recurring_type: a.p_offer.recurring_type, one_time: a.p_offer.one_time, recurring_amount: a.p_offer.recurring_amount, created_at: '2026-12-09T09:00:00Z' }),
  prospects_with_status: () => prospectRows,
  prospect_category_usage: () => prospectCategories.map((c) => ({ category_id: c.id, prospects: c._n })),
  my_organizations: () => [
    { org_id: ORG_ID, org_name: 'Accord Technologies Limited', org_slug: 'accord', org_role: 'Admin', is_current: true },
    { org_id: ORG2_ID, org_name: 'ACE Advisory', org_slug: 'ace-advisory', org_role: 'Admin', is_current: false },
  ],
  my_membership_status: () => [{ has_membership: true, org_count: 2, current_org: ORG_ID, current_org_name: 'Accord Technologies Limited' }],
  my_pending_invitations: () => [],
}

// ── lead-detail design (step115b batch 3): "Carnival Internet" replaces one filler lead (lead-100, still Active, so list counts hold) ──
Object.assign(leads.find((l) => l.id === 'lead-100'), {
  name: 'Saidar Rahman', company: 'Carnival Internet', designation: 'Head of HR', phone: '+880 1700 000000', email: 'saidar@carnival.example',
  industry: 'Telecom and internet', address: 'Dhaka', headcount: 50, modules: ['Payroll', 'Attendance', 'Leave'],
  scope_of_customization: 'custom salary sheet format.', source: 'LinkedIn', priority: 'High', assigned_manager_name: 'Nabil', assigned_manager_user_id: USER_ID,
  pricing_mode: 'flat_tier', recurring_type: 'mmc', otc: 200000, mmc: 30000, billing_start_offset_months: 3,
  proposal_version: 'v2', proposal_sent_date: '2026-12-03', created_at: '2026-11-11T08:00:00Z',
})
tasks.find((t) => t.id === 'task-2').related_id = 'lead-100'
Object.assign(meetings.find((m) => m.id === 'meeting-3'), { related_id: 'lead-100', created_at: '2026-12-01T09:00:00Z' })
const act = (n, type, action, occurred, extra = {}) => ({ id: 'act-' + n, type, action, actor: 'Nabil', subject: '', detail: '', entity_type: 'lead', entity_id: 'lead-100', entity_label: 'Carnival Internet', metadata: {}, occurred_at: occurred, ...extra })
tables.activities = [
  act(1, 'lead_updated', 'Proposal V2 sent', '2026-12-03T09:00:00Z'),
  act(2, 'note_added', 'added a note', '2026-11-28T09:00:00Z', { metadata: { body: 'Asked for a quote that includes a custom salary sheet. Decision after the demo.' } }),
  act(3, 'lead_created', 'Imported from the lead tracker', '2026-11-11T09:00:00Z', { actor: '' }),
]

// Batch 4: the client RPCs answer like the database does (new client id), so the forms' save paths can be exercised.
rpcs.create_client_with_terms = () => ({ client_id: 'client-9' })
rpcs.convert_lead_to_client = () => ({ client_id: 'client-9' })
rpcs.save_client_terms = () => ({ ok: true })
applyMembers(tables, rpcs, { USER_ID, ORG_ID })   // Batch 5: members, invitations, modules

// step117a-fix: lead-2 (Skyro) has NO offer data and no stored version: the lead page shows "No offer recorded yet." + "Record offer".
// (Its proposal_version is the old default 'V1' on purpose: it must NOT produce a "Proposal v1" chip or a v1 row.)
Object.assign(leads.find((l) => l.id === 'lead-2'), { proposal_version: 'V1', headcount: 30 })

// step117a2 (C4): lead-3 (bKash) is the PER-EMPLOYEE lead (rate 600, headcount 47, one stored version); lead-100 is the flat lead with
// two versions; lead-2 (Skyro, above) has no offer. Screens: lead-detail, lead-detail-per-employee, lead-detail-empty.
Object.assign(leads.find((l) => l.id === 'lead-3'), {
  pricing_mode: 'per_employee', recurring_type: 'mmc', otc: 100000, mmc: 28200, rate_per_employee: 600, headcount: 47, billing_start_offset_months: 0,
  proposal_sent_date: '2026-12-02', proposal_version: 'V1',
})
tables.lead_offer_versions.push({ id: 'ov-p1', lead_id: 'lead-3', version: 1, recurring_type: 'mmc', one_time: 100000, recurring_amount: 28200, pricing_mode: 'per_employee',
  rate_per_employee: 600, covers_up_to: 47, billing_start_offset_months: 0, sent_date: '2026-12-02', proposal_label: null, change_note: null, created_by: 'Nabil', created_at: '2026-12-02T09:00:00Z' })

// step117a2 (B): lead-5 (Coats) has TWO stored versions and neither has a sent date (an email may date them); lead-4 (Navitas) has an
// offer only in its own columns (virtual v1, no sent date); lead-2 has none.
Object.assign(leads.find((l) => l.id === 'lead-5'), { pricing_mode: 'flat_tier', recurring_type: 'mmc', otc: 100000, mmc: 20000, headcount: 40, email: 'hr@coats.example', proposal_version: 'V2' })
tables.lead_offer_versions.push(
  { id: 'ov-c2', lead_id: 'lead-5', version: 2, recurring_type: 'mmc', one_time: 100000, recurring_amount: 20000, pricing_mode: 'flat_tier', rate_per_employee: null, covers_up_to: 40, billing_start_offset_months: null, sent_date: null, proposal_label: null, change_note: null, created_by: 'Nabil', created_at: '2026-12-05T09:00:00Z' },
  { id: 'ov-c1', lead_id: 'lead-5', version: 1, recurring_type: 'mmc', one_time: 100000, recurring_amount: 15000, pricing_mode: 'flat_tier', rate_per_employee: null, covers_up_to: 40, billing_start_offset_months: null, sent_date: null, proposal_label: null, change_note: null, created_by: 'Nabil', created_at: '2026-12-01T09:00:00Z' },
)

// step116d (A5): meeting-20 has ended and has no outcome notes (banner), meeting-21 ended but is Cancelled (never asked),
// meeting-22 ended and already has notes. All three belong to lead-100.
tables.meetings.push(
  M(20, 'Demo, Carnival Internet', '2026-12-08', '10:00', 60, 'Demo', 'Carnival Internet', { related_id: 'lead-100', starts_at: '2026-12-08T04:00:00.000Z', outcome_notes: '' }),
  M(21, 'Cancelled call, Carnival Internet', '2026-12-08', '12:00', 30, 'Call', 'Carnival Internet', { related_id: 'lead-100', status: 'Cancelled', starts_at: '2026-12-08T06:00:00.000Z' }),
  M(22, 'Kick-off, Carnival Internet', '2026-12-08', '14:00', 30, 'Call', 'Carnival Internet', { related_id: 'lead-100', starts_at: '2026-12-08T08:00:00.000Z', outcome_notes: 'Agreed the scope.' }),
)
