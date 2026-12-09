# Accord CRM design reference (v2: 33 screens)

Visual specification for the redesign. Each .html file is a static, self-contained mock: open it in a browser.
They are NOT code to copy. Rebuild each screen with the app's own React components, Tailwind setup, hooks and data.
All names, amounts and dates are SAMPLE data. Logos are text placeholders: use the real logo files.

## Screen map

| File | App screen |
|---|---|
| sign-in.html | /login |
| forgot-password.html | /forgot-password |
| set-password.html | invite sign-up (AcceptInvitePage) and forced first-login change (ForcePasswordChangePage) |
| dashboard.html | /dashboard: month calendar + agenda only |
| leads-list.html | /leads list |
| prospects-list.html | /prospects list |
| clients-list.html | /clients list |
| tasks-list.html | /tasks list |
| meetings-list.html | /meetings list |
| notifications.html | /notifications |
| analytics.html | /analytics, Overview tab |
| lead-detail.html | full page for one lead (replaces the side drawer) |
| client-detail.html | full page for one client, Terms tab shown |
| task-detail.html | full page for one task |
| meeting-detail.html | full page for one meeting |

## Tokens

- Font: Inter 400/500/600/700. Body 14px, line-height 1.45.
- Page background #F4F6F7. Surface #FFFFFF, border 1px #E4E7EB, card radius 12px (auth card 16px), button radius 8px, chip radius 999px.
- Text #16202A, muted #5B6672, secondary #43505C, faint #9AA5B1.
- Accent teal #0E7C6B (hover #095A4D), soft #E3F3F0, soft text #0B6556. Primary buttons are teal (replace the current blue).
- Chips: green #E6F4EA/#1B6E3C, amber #FFF3DC/#8A5300, red #FDECEA/#B42318, grey #EEF1F4/#43505C.
- Calendar: tasks #E8F0FE/#1F4FB2, meetings #E3F3F0/#0B6556, overdue #FDECEA/#B42318.
- Buttons min-height 44px (40px for small row actions, 48px on sign-in pages). Sidebar 224px, top bar 56px, page padding 24px.
- Status is never colour-only: every chip carries text.

## Behaviour changes shown in the mocks

- Leads: status tabs (Active default), five columns (Company, One time, MMC / AMC, Source, Priority), Assigned manager filter. Converted leads leave the list.
- Clients: columns Client, Assigned manager, Modules, Headcount, Monthly (without VAT), Billing, Contract end, Price review, Status. Group, Team lead and Payment are removed.
- Tasks grouped by due date, overdue on top.
- Meetings grouped by day with Yes / Maybe / No / No reply per row.
- Notifications: grouped by day, inline actions, one overdue notification per task (updates its day count instead of a new row each day), Deals removed, meeting answers added.
- Analytics: tabs Overview, Leads, Clients, Activity (Team tab removed), no rankings.
- Dashboard: calendar and agenda only.

## Rules for the rebuild

1. Reuse existing components, hooks and services. Change layout and presentation, not data access.
2. Map colours and spacing onto the existing Tailwind theme where a close token exists; add tokens only when none fits.
3. Detail views are full pages with their own route (for example /leads/:id), not drawers.
4. Keep sample-data notes and design notes out of the product.
5. Fields shown are the approved field lists. Do not add fields that are not in the mocks or the written spec.

## Added in v2 (screens that had no design before)

| File | App screen | Notes |
|---|---|---|
| members.html | /users, Team tab | row menu: change role, edit, reset password, deactivate |
| members-invitations.html | /users, Invitations tab | resend, copy link, revoke |
| add-member-dialog.html | Add member | invitation link OR temporary password (existing Edge Functions) |
| modules.html | /modules | rename and remove keep the usage guard |
| settings-profile.html, settings-security.html, settings-integrations.html | /settings | Notifications, Appearance, Preferences and Company keep their current content in the same layout |
| prospect-detail.html | /prospects/:id full page | comments stay with the prospect |
| prospect-dialogs.html | Add prospect, Manage categories | |
| lead-form.html | /leads/new and /leads/:id/edit | full page form, not a modal |
| client-form.html | /clients/new and edit client | full page form with live VAT totals |
| convert-dialog.html | Convert to client | opens the terms dialog next |
| terms-dialog.html | Edit commercial terms | |
| task-form.html, meeting-form.html | Add and edit dialogs | meeting form is the slim agreed one |
| menus-search-bell-company.html | Ctrl+K search, bell menu, company and user menu | switcher only for multi-company people |
| import-dialog.html | CSV import for leads, prospects, clients | three steps, duplicate handling |
| states.html | empty, loading, error, not found, delete confirm, toasts | use everywhere |

Behaviour notes for v2: Members and Settings screens show SAMPLE people. The meeting form text "invitations" belongs to Step 116; until then the button says Save meeting.

## Teal accent is mandatory
Primary buttons, active sidebar item, tabs, links and focus rings use the teal tokens above. The current app still uses blue: replace it everywhere.
