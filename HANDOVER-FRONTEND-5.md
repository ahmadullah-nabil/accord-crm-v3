# Accord CRM — Handover #5 (steps 057–068, and the verification baseline)

**Written 17 Aug 2026, step 069.** Continues `HANDOVER-FRONTEND-4.md`
(step050–056). `HANDOVER-FRONTEND-3.md` and `HANDOVER.md` (backend, database,
Edge Functions, integrations) still apply except where §6 below says otherwise.

**How this was written, and how far to trust it.** Every claim is tagged:

- **[diff]** — read from the commit's actual code diff.
- **[sql]** — read from the migration file itself.
- **[subject]** — inferred from the commit subject and `git show --stat` only.
  The diff body was not read. Treat as a lead, not a fact.
- **[unrun]** — a statement about the *live* system. **Nothing here was run
  against Supabase, Vercel or a provider.** The author had no live session.
  Every "applied" below is therefore *unknown* until
  `supabase/verification/069_migration_state.sql` has been run.

Companion files created in step 069:
`supabase/verification/069_migration_state.sql`, `VERIFY-CHECKLIST-069.md`.

If you are an assistant picking this up cold: read this, then **read the code**.
Every earlier handover contained claims that were wrong when checked.

---

## 1. Where things stand

| Item | State |
|---|---|
| Last commit | `3f251a7` step068, 17 Aug 2026 |
| `git status` at the start of step 069 | clean |
| Migrations in the repo | 001–031 (see §3). Which are *applied* is **unknown [unrun]** |
| Frontend redesign | complete since step049 (`HANDOVER-FRONTEND-3.md`); step057–063 are polish and primitives, not new modules |
| Verification baseline | **never taken.** The five VERIFY checks and the two-tenant runbook test are still unrun |
| Open since earlier handovers, unchanged | OAuth secrets unrotated; Google OAuth in Testing mode; RLS/permissions batch for Contacts and Tasks; 17 open write policies; `crm_entity_type` casing decision; dashboard 5-vs-6-row grid |

### Verification baseline results — *fill in*

Left blank on purpose. Use the table at the end of `VERIFY-CHECKLIST-069.md`.

| Check | Result | Date | First error verbatim |
|---|---|---|---|
| SQL script FAIL count | | | |
| B1–B5 (five VERIFY checks) | | | |
| C1 JWT carries `org_id` | | | |
| 4.1–4.7 | | | |
| D1–D8 | | | |

---

## 2. What each step did

Dates are commit dates. `Files` lists what `git show --stat` reports.

### step057 — Analytics fits the viewport · `bdaa371` · 14 Aug
- **Changed [diff, header comments only]:** the eight KPI tiles (≈150 px each,
  ~330 px of the Overview section) became a 46 px figure strip matching the
  Dashboard's. Removed per-tile icon chips, hover-scale, `TrendBadge`,
  "vs previous period" text and the accent bar. The stated reason: every
  `trend` from `getKpiSummary` is hardcoded `0`, so the badges and bar widths
  encoded nothing. Chart chrome made flat ("Twenty-style"). "Funnel arithmetic
  fixes" — **[subject]**, not examined.
- **Files:** `AnalyticsKpiGrid.jsx`, `AnalyticsPipelineChart.jsx`,
  `AnalyticsRevenueChart.jsx`, `ChartShared.jsx`, `AnalyticsPage.jsx`.
- **Migrations:** none.
- **Undocumented:** handover #4 listed "analytics chart components have not been
  through the redesign" as open item 14. step057 did that for four of them. The
  item is now partly stale.

### step058 — Members as tabs, Settings two-pane · `ec5958a` · 14 Aug
- **Changed [diff, header comment]:** the flat list of seven Settings sections
  became **two named groups, YOU and WORKSPACE** (`WORKSPACE_IDS = {company,
  integrations}`; everything else is "You"). The grouping is derived, so a new
  section appears under "You" instead of vanishing. Settings becomes a
  full-height two-pane shell. "Members as tabs" **[subject]** — `UsersPage.jsx`
  rewritten (+334/−…); not read.
- **Files:** `SettingsSidebar.jsx`, `SettingsPage.jsx`, `UsersPage.jsx`.
- **Migrations:** none.

### step059 — shared Modal + FormKit, four dialogs migrated · `ddc1505` · 14 Aug
- **[subject + stat]:** new `ui/Modal.jsx` (142 lines) and `ui/FormKit.jsx` (98
  lines); `ContactFormModal`, `LeadFormModal`, `OppFormModal`, `TaskFormModal`
  moved onto them. Net −100 lines across those four.
- **Migrations:** none.

### step060 — three-step stepper on create dialogs · `38f7da1` · 14 Aug
- **[subject + stat]:** new `ui/Stepper.jsx` (101 lines); the same four dialogs
  become three-step (the "Summary" step is the third). `FormKit.jsx` +15,
  `Modal.jsx` +22.
- **Migrations:** none.

### step061 — Continue no longer skips Summary · `7657121` · 14 Aug
- **Changed [diff, comment]:** a real bug. The footer rendered
  `{isLast ? <button type="submit"> : <button type="button">}`; React reuses one
  DOM `<button>`, so mid-click the button became `type="submit"` and the browser
  submitted the form instead of advancing. Second path: Enter in any field
  submitted from any step. **Fix:** the primary button is *always*
  `type="submit"`; only its label changes; every submit goes through
  `onFormSubmit`, which advances unless on the last step.
- **Rule to keep:** never swap a button's `type` across steps. `UserCreateModal`
  (step062) carries the same warning.
- **Files:** the four form modals. **Migrations:** none.

### step062 — `leads.contact_id`, flat timeline forms, logo links home, invite wizard · `21ec124` · 14 Aug
- **`027_leads_contact_id.sql` [sql]:** adds `leads.contact_id UUID` (nullable,
  no FK, partial index `leads_contact_id_idx`). Fixes the **Convert contact →
  lead** button, which wrote a column that never existed
  (`Could not find the 'contact_id' column of 'leads' in the schema cache`).
  `leadsService.convertContactToLead` had always written it. **[unrun] whether
  027 was applied.**
- **`UserCreateModal.jsx` [diff]:** the invite dialog moved onto
  `Modal`/`Stepper`/`FormKit`: **Person → Role → Access**, with a separate
  success screen with one action (Done) and no stepper.
- **[subject + stat]:** `FollowUpForm`, `MeetingNoteForm`, `NoteForm` flattened;
  `Sidebar.jsx` logo now links home.
- **Undocumented:** the migration says "RUN THIS IN THE SUPABASE SQL EDITOR. It
  does NOT arrive via git push." — the commit alone does not fix Convert.

### step063 — semantic ramps inverted in dark mode · `a0e26b0` · 14 Aug
- **Changed [diff]:** `tailwind.config.js` now routes `red, amber, emerald,
  blue, purple, orange` through CSS variables (via `ramp()`), so
  `bg-red-50 text-red-700` etc. **invert in dark mode like `gray` already did**
  — 352 usages with no component edits. New `text-onfill` token (`#ffffff`,
  never remapped) for text on saturated fills: `white` is a *surface* token and
  was rendering near-black on red buttons in dark mode.
- **[diff, header comment]** `AppearanceSection` rebuilt: theme tiles now render
  a miniature of the app in that theme's own colours with **fixed literals** —
  the one place a hardcoded colour is correct, because `bg-gray-900` is not dark
  in dark mode (handover #4 invariant 3). System tile is split down the middle.
- **[subject + stat]** `SettingsShared.jsx` (+240), `index.css` (+199,
  not read), `AttachmentPanel.jsx` and `PendingInvitations.jsx` one-line edits.
- **Supersedes handover #3 invariant 5** ("`slate-*` is NOT themed. Use
  `gray-*`"): that still holds, but the semantic colours are **no longer
  "fixed"**. #3 said *"Semantic colours (rose/red for errors, emerald for done,
  amber for warning) stay fixed"* — `red`, `amber`, `emerald`, `blue`,
  `purple`, `orange` now do remap. `rose` is **not** in that list; check before
  assuming it flips.
- **Migrations:** none.

### step064 — complete tenant isolation, harness, runbook · `f4aac8c` · 14 Aug
Three files, all new. **No frontend.** All **[sql]**; applied-state **[unrun]**.
- **`028_tenant_isolation_completion.sql`:** 023 isolated nine tables from a
  hardcoded array; the DB has more. 028:
  - adds `org_id` to `integration_accounts` and `integration_oauth_states`
    (backfilled from owner's oldest active membership; **raises** if an
    `integration_accounts` row has an owner with no membership; deletes orphan
    OAuth states), `NOT NULL`, `DEFAULT current_org_id()`, indexed;
  - **widens** the unique index to
    `(org_id, user_id, provider, provider_account_id)` — the same Gmail
    connected in two orgs is two rows;
  - child tables `integration_credentials` and `email_attachments` isolate
    **through their parent** with RESTRICTIVE EXISTS policies;
  - replaces the hardcoded array with a scan of `information_schema` — every
    public table with `org_id` gets `<table>_tenant_isolation` (RESTRICTIVE)
    **except** `tenant_isolation_excluded()`
    (`memberships, org_invitations, platform_admins, platform_access_log`);
  - adds `verify_tenant_isolation()` — returns one row per defect, empty = pass
    — and **fails the migration** if any remain.
- **`029_verify_tenant_isolation.sql`:** read-only, eight checks. Creates no
  objects. Proves the *schema*, not isolation (runs as superuser).
- **`MULTI-TENANT-RUNBOOK.md`:** hook proof (Part 1) + the two-tenant test
  (Part 2, checks 4.1–4.7).
- **Undocumented:** 028 and 030 each **redefine `tenant_isolation_excluded()`**.
  028's has four entries, 030's five. Re-running 028 after 030 would put
  `user_org_selection` under the isolation policy and **deadlock org
  switching**. 030 drops the policy defensively, but the order matters: never
  re-run 028 after 030.

### step065/066 — org switching, invitation acceptance, Edge Function tenant boundary · `25a77ed` · 16 Aug
One commit, two step numbers. Largest backend change since 023.
- **`030_org_switching.sql` [sql]:**
  - `user_org_selection (user_id PK, org_id, updated_at)`, own-row-only policy.
    **Must never carry the tenant-isolation policy** (switching *into* B needs a
    write while your claim still says A).
  - `resolve_acting_org(user_id)` — selection if still a live membership, else
    oldest active membership. Now used by **both** the JWT hook and
    `current_org_id()`'s fallback so they cannot disagree.
  - `custom_access_token_hook()` **redefined** to read the selection;
    `current_org_id()` **redefined**.
  - `set_current_org(uuid)`, `my_organizations()`, `my_pending_invitations()`,
    `accept_invitation(uuid)`. Accepting adds a membership but **does not switch
    you** into the org. All four `GRANT … TO authenticated`.
  - `accept_invitation` returns one generic error for wrong-email / used /
    expired / nonexistent (no enumeration oracle).
- **Frontend [diff]:** `hooks/useOrganizations.js` (new);
  `components/layout/OrgSwitcher.jsx` (new, 137 lines; **renders nothing for a
  single-org user**; mounted in `Sidebar.jsx` above Search);
  `components/auth/PendingInviteBanner.jsx` (new; mounted in `AppLayout.jsx`
  under `<Navbar/>`, renders null when nothing is pending).
  Switching = `set_current_org` **then** `supabase.auth.refreshSession()`, then
  `queryClient.clear()` (not invalidate — a cross-tenant flash otherwise).
  If the refresh fails the user is told to sign out and in.
- **Edge Functions [diff]:** new `_shared/tenancy.ts` with `activeOrgIds`,
  `assertOrgAccess`, `callerOrgId` (service-role-safe; calls
  `resolve_acting_org`, **never** `current_org_id()`). Wired into:
  `calendar-sync` (`assertOrgAccess` on the meeting's `org_id`),
  `integration-disconnect` (account's `org_id`), `integration-list` (filters
  `user_id` **and** `org_id`), `oauth-start` (stamps `org_id` on the state row),
  `oauth-callback` (reads it back; **upsert `onConflict` changed to
  `org_id,user_id,provider,provider_account_id`**), and `send-email/attachments.ts`
  (private `assertOwnership()` deleted, replaced by `assertOrgAccess`).
  Cross-tenant refusals return **404 "no longer exists"**, never 403.
- **⚠ Deployment dependency [unrun]:** a git push **does not** deploy these six
  functions. And `oauth-callback` **requires 028's widened unique index**: new
  function + old index = every reconnect fails with *"no unique or exclusion
  constraint matching the ON CONFLICT specification"*. Deploy functions only
  after 028 and 030.
- **`send-email/index.ts` itself was not changed.** It never calls
  `callerOrgId`; its org comes from the `fill_org_id` trigger (022a), which
  resolves "oldest active membership" for the service role — **not** the
  user's *selected* org. See §5 open question 1.

### step067 — lead modules + OTC/MMC pricing · `4a8ebc4` · 16 Aug
- **`031_leads_modules.sql` [sql]:** `leads.modules TEXT[] NOT NULL DEFAULT '{}'`
  (GIN index `leads_modules_gin_idx`), `leads.otc NUMERIC NOT NULL DEFAULT 0`
  (one-time cost), `leads.mmc NUMERIC NOT NULL DEFAULT 0` (monthly **rate**,
  annualise at point of use). `leads.value` deliberately untouched — it feeds
  `getKpiSummary`, the funnel, the pipeline strip, Kanban totals. **[unrun]
  whether 031 was applied; until it is, saving a lead from the new form fails.**
- **[diff]:** new `lib/modules.js` (the 15 canonical module names + helpers;
  free text allowed, so no DB CHECK); `leadsService.js` `toApp()`/`toDb()` carry
  `modules`, `otc`, `mmc`; `exportService.js` gains a per-field `format()` and
  three new CSV columns (OTC, MMC (monthly), Modules joined with `;`);
  `LeadRecordPage.jsx` — **company is now the record title, contact name the
  subtitle** (falls back to name when no company).
- **[subject + stat]:** `LeadFormModal` (+111), `LeadRecordContent` (+48),
  `LeadsTable` (+49), `LeadsKanban`, `LeadDetailPanel` — modules/pricing UI and
  company-as-label. Not read.
- **⚠ Undocumented, and almost certainly accidental:** this commit
  **re-created three files step050 had deleted** — `components/layout/GlobalSearch.jsx`,
  `components/contacts/ContactDetailPane_backup.jsx`,
  `hooks/useMeetings_backup.js` (`git show --summary 4a8ebc4` shows
  `create mode` for all three). They are **byte-identical** to their pre-step050
  versions and **imported by nothing** (`useGlobalSearch.js` *is* live — it is
  used by `CommandMenu.jsx`; only `GlobalSearch.jsx` is dead). Most likely cause:
  a zip built from an older working tree. See §6.

### step068 — auth revamp · `3f251a7` · 17 Aug
- **Changed [diff]:** `authStore.js` gets **`isBootstrapping`** (starts `true`,
  cleared only by `initialize()`) separate from `isLoading` (form actions).
  `GuestRoute` and the new `ProtectedRoute` guard read `isBootstrapping`. This
  fixes "reset email sent, then the form comes back": `GuestRoute` was swapping
  its subtree for a spinner whenever *any* auth action set `isLoading`,
  unmounting the page mid-request so `submitted` was set on a dead component
  (signup's "check your email" had it too). `ProtectedRoute` previously never
  waited for the session restore at all and only *looked* fine because
  `GuestRoute` bounced the user back.
  **Rule:** nothing but `initialize()` may write `isBootstrapping`.
- `SignupPage` loses its card/icons, gains one line: *"Use the address your
  workspace invited — signing up with a different one will not join you to the
  team."*
- **[subject + stat]:** `AuthShared`, `AuthLayout` (+105), `LoginPage`,
  `ForgotPasswordPage` restyled. Not read.
- **Undocumented tension [diff, unchanged context line]:** `SignupPage` still
  says *"Get started with Accord CRM — no credit card required."* and still
  asks for an optional **Company name**, while the product is invite-only
  (`024_org_onboarding.sql`: no invitation ⇒ an account with no organisation).
  The new helper line half-addresses it. The Company-name field is not wired to
  any organisation.
- **Migrations:** none.

---

## 3. Migrations — what exists, in order

| File | Purpose | Introduced by |
|---|---|---|
| `022_multi_tenant_foundation.sql` | organizations, memberships, platform_*, helpers, hook, `org_id` on 9 tables | pre-step057 (`HANDOVER.md`) |
| `022a_service_role_org_fix.sql` | `fill_org_id` trigger on `email_messages`, `meetings`, `activities` | pre-step057 |
| `023_tenant_isolation.sql` | RESTRICTIVE policies on 9 tables + `company_settings` + `profiles` | pre-step057 |
| `023a_fix_profiles_recursion.sql` | `shares_org_with()`; fixes profile-UPDATE recursion | pre-step057 |
| `024_org_onboarding.sql` | `org_invitations`, signup trigger, `provision_organization`, `my_membership_status` | pre-step057 |
| `024a_invitation_org_default.sql` | `org_invitations.org_id DEFAULT current_org_id()` | pre-step057 |
| `025_polymorphic_links.sql` | link indexes, UUID-shape CHECKs (`NOT VALID`), `crm_entity_type` domain (unattached) | pre-step057 |
| `026_attachments.sql` | private `attachments` bucket, metadata table, org-prefixed Storage RLS, `email_attachments` | pre-step057 |
| **`027_leads_contact_id.sql`** | `leads.contact_id` | **step062** |
| **`028_tenant_isolation_completion.sql`** | integration tables org-scoped; derived isolation set; `verify_tenant_isolation()` | **step064** |
| **`029_verify_tenant_isolation.sql`** | read-only harness | **step064** |
| **`030_org_switching.sql`** | selection table, `resolve_acting_org`, switch/accept RPCs | **step065/066** |
| **`031_leads_modules.sql`** | `leads.modules / otc / mmc` | **step067** |

`supabase/verification/069_migration_state.sql` checks tables, columns,
functions, triggers, policies, indexes, constraints, the Storage bucket and
policies for 022–031. **No migration from 022–031 creates a publication entry.**
The only one in the install is `notifications` in `supabase_realtime` (016).

Run order dependencies worth knowing: 023a immediately after 023; 024a after
024; 028 before 030 (030 calls `verify_tenant_isolation()` and redefines
`tenant_isolation_excluded()`); **never re-run 028 after 030**.

---

## 4. Undocumented behaviour, collected

1. **step067 resurrected three deleted dead files** (§2).
2. **028/030 both own `tenant_isolation_excluded()`** — order-sensitive (§2).
3. **`oauth-callback` ↔ 028 coupling** — function and index must ship together (§2).
4. **`send-email` was not given `callerOrgId`** (§5 Q1).
5. **`SignupPage` still markets self-serve signup** in an invite-only product (§2).
6. **step063 changed the colour rules** in handover #3/#4 (§2).
7. **Several create dialogs now depend on one footer trap** — step061's
   always-`type="submit"` rule is documented only in code comments
   (the four form modals and `UserCreateModal`).
8. **`OrgSwitcher` and `PendingInviteBanner` are invisible by design** for
   single-org users; "I can't see the switcher" is expected until a second
   membership exists.
9. **Unnumbered work before step033** (e.g. `e99ae5a` "Attachments phase 1b: send
   path across Gmail, Graph and Zoho", `49f3df1` "Files on contacts,
   opportunities, tasks and meetings", `28fb499` 026) shipped on 13 Aug.
   `HANDOVER.md`'s roadmap still lists **R14 Attachments** under "Then" — it is
   built (live behaviour **[unrun]**; see `VERIFY-CHECKLIST-069.md` B5).

---

## 5. Open questions this exposed (decisions, not fixes)

1. **Which org does `send-email` file a message under for a user in two orgs?**
   `fill_org_id` (022a) falls back to `org_id_for_user()` = *oldest* active
   membership, not `resolve_acting_org()`. A multi-org user who has switched to
   org B and sends mail may get the `email_messages` row stamped with org A.
   The sending *account* is correct (integrations are per-org since 028 and
   `integration-list` filters by org) but the log row's org may not be.
   **Partly verified:** `grep org_id` over `send-email/index.ts` and
   `compose.ts` finds nothing, so the function never names an org and the
   trigger decides. Whether the *selected* org is ever honoured on that path was
   not tested. Single-org users are unaffected, which is everyone today.
2. `accept_invitation_on_signup()` (024) still takes the newest pending
   invitation only; 030's `accept_invitation()` covers invitations that arrive
   *after* signup. Two orgs inviting the same address *before* signup: only the
   newest is auto-accepted; the other appears in the banner. Probably acceptable
   — worth a conscious yes.
3. **Handover #4's frontend list is still open**: inline field editing; filter
   state in URL; Leads on React Query; `localISODate` duplicates; dead dashboard
   components (still unimported — `LeadOverview`, `KpiCard`, `RevenueChart`,
   `PipelineFunnel`, `ActivityTimeline`, `TopPerformers`, `LeadsChart`,
   `MyWorkspace`, `QuickActions`; **not re-verified in step 069**).

---

## 6. Where the older documents are now wrong

| Document | Says | Actually |
|---|---|---|
| `MULTI-TENANT-RUNBOOK.md` §"What this still does not cover" | **Org switcher** — "nothing in `src/stores` or `src/hooks` reads `my_membership_status().org_count`, so a user holding two memberships has no way to choose" | **Stale.** step065/066 built `OrgSwitcher.jsx`, `useOrganizations.js`, `030_org_switching.sql`. (It reads `my_organizations()`, not `org_count`, so the literal sentence may still be true — the *conclusion* is not.) |
| same | **`accept_invitation_on_signup()` takes the newest only … needs an accept flow for invitations that arrive after an account exists** | **Stale.** `accept_invitation()` + `PendingInviteBanner` (step066). The signup-time trigger itself is unchanged. |
| same | **Edge Functions — "The only tenant boundary in that layer is `assertOwnership()` in `send-email/attachments.ts`"** | **Stale.** `assertOwnership()` was **deleted** in step065; the boundary is now `_shared/tenancy.ts` (`assertOrgAccess`, `callerOrgId`) used by six functions. `029_verify_tenant_isolation.sql` check 8 prints the same stale sentence. |
| same, 4.7 | integrations isolation | Now enforced in two places: RLS (028) **and** `integration-list` (`org_id` filter). Both need to be live. |
| `HANDOVER-FRONTEND-4.md` table | **step056 "pending"** | **Stale.** Commit `e161393` ("step056 … handover #4") exists, and that commit *contains* `HANDOVER-FRONTEND-4.md`. The status line was written before the commit. Whether Vercel deployed it **[unrun]** is the only open part. |
| `HANDOVER-FRONTEND-4.md` table | step050 "delete three dead files" | The deletion happened (`92a152a`: `ContactDetailPane_backup.jsx`, `GlobalSearch.jsx`, `useMeetings_backup.js`, −729 lines). **step067 re-added all three, byte-identical.** `HANDOVER-FRONTEND-3.md` items 9–10 ("safe to delete") are therefore **true again**. |
| `HANDOVER-FRONTEND-4.md` item 14 | analytics chart components "have not been through the redesign" | **Partly stale** — step057 restyled the KPI grid, pipeline chart, revenue chart and `ChartShared`. |
| `HANDOVER-FRONTEND-3.md` invariant 5 | semantic colours "stay fixed" | **Stale** after step063 (§2). |
| `HANDOVER.md` roadmap | R14 Attachments / R15–R16 "Then"; "No org switcher"; "No platform-support functions" | R14 built (§4 item 9). Switcher built (step066). Platform-support functions still **not** built (`platform_admins` referenced by nothing). |
| `HANDOVER.md` §DB state | "022a and 023 — NOT confirmed run" | Still unconfirmed in any document. 023a, 024, 024a, 025, 026, 028, 030 depend on them; the SQL script is the first thing that can settle it. |
| `HANDOVER.md`, `HANDOVER-FRONTEND-3.md` | local path `…\Downloads\accord-crm-complete\accord-crm-main` | This checkout is `c:\dev\accord-crm-v3`. |
| `HANDOVER-FRONTEND-3.md` header | references `HANDOVER-FRONTEND.md` and `HANDOVER-FRONTEND-2.md` | **Neither file is in the repository.** (`git ls-files` finds only `HANDOVER.md`, `-3`, `-4`, and the runbook.) Their content is lost to anyone without the original chat. |
| `SUPABASE_MIGRATION.md` | pre-RBAC schema, `TEXT` ids, `FOR ALL USING (auth.role()='authenticated')`, no `org_id`, `VITE_USE_REAL_BACKEND` | Not a valid install guide. The authoritative install is `supabase/clean-install/`. |
| `PHASE1_SEND_EMAIL.md` | "built, not yet run against a live provider" | Still true as far as any document says. |
| `HANDOVER.md` / `PHASE1_SEND_EMAIL.md` | "send path from step 14 phase 1b" in "Phase 1b is unblocked" | Built (commit `e99ae5a`); the doc was not updated. |

---

## 7. What to do first (in this order)

1. Run `supabase/verification/069_migration_state.sql`. Paste the FAIL rows back.
2. Apply whatever it says is missing, **in order**, never re-running 028 after 030.
3. Deploy the six Edge Functions if their *Last updated* date predates 16 Aug.
4. Work through `VERIFY-CHECKLIST-069.md` A → B → C → D.
5. Fill in §1's results table. Only then start the RLS/permissions batch for
   Contacts and Tasks — a failure after it must be attributable.

---

## 8. Working method — unchanged

Everything in handovers #2–#4 still applies: flat filenames plus a name→path
map; paste-ready PowerShell; `git log origin/main`, **not** `git log`; **pushed
is not deployed** (now also true of SQL migrations and Edge Functions — the
migration headers say so, and §2/step065 shows the cost). The recurring lesson
holds: *"the page loads", "the feature works", "the migration ran" and "the
function is deployed" are four different claims.* Test a **write**, not just a
read.

---

## 9. step070 — text size, sidebar and visual scale (UI only)

Status: **built (`npm run build` passes), not committed, not looked at in a browser.** No Supabase, auth, permissions or business logic touched. Manual screen checklist: `VERIFY-CHECKLIST-070-TEXT-SIZE.md`.

### What changed

| Area | Change | Where |
|---|---|---|
| Root size | 15px → **16px**. Display size: Compact 14 / Default 16 / Large 18 px. Stored values still `small` / `medium` / `large`, so saved preferences keep working. Label "Font size" → "Display size". | `src/index.css`, `AppearanceSection.jsx` |
| Type scale | `fontSize` overridden in Tailwind. Floor is `text-xs` = 12px; `text-sm` = 14px is body. Named aliases added: `caption`, `small`, `body`, `label`, `h4`–`h1`, `stat`. | `tailwind.config.js` |
| Arbitrary sizes | 233 `text-[Npx]` replaced: 9/10/11px → `text-xs`; 13px → `text-sm`; 15px → `text-base`; 22px → `text-2xl`; 26px → `text-3xl`. Inline chart `fontSize: 11` → 12. Zero `text-[…px]` left. | ~57 files |
| Controls | 36px minimum (`min-h-9`) on `.btn-*`, `.input-base`, FacetChips, ViewHeader buttons/selects, calendar filter chips, Today/prev/next, Agenda footer buttons. | `index.css`, those components |
| Table rows | Cell padding: compact 0.375rem, comfortable 0.5625rem, spacious 0.9375rem (was .3125/.5/.875); horizontal also +0.125rem. Comfortable row ≈ 38px. | `index.css` |
| Contrast | gray-400/500/600 retuned in light and dark (table below). | `index.css` |
| Sidebar | One token pair `--sidebar-w` / `--sidebar-w-collapsed`, exposed as `w-sidebar` / `w-sidebar-collapsed`. Consumer: `Sidebar.jsx` only (AppLayout has no content offset). Items 40px tall, `px-3` on header, org switcher, search, nav, footer. | `index.css`, `tailwind.config.js`, `Sidebar.jsx`, `OrgSwitcher.jsx` |
| Settings | Secondary column `w-44` → `w-52` (176 → 208px at 16px root). It was already narrower than the 200–220 target. | `SettingsPage.jsx` |
| By hand | ActivityCalendar (nav buttons, today circle, cell floor, Agenda rail width 276px → 19rem), Kanban columns (220px → 15rem, meta row wraps), calendar filter chips, command-menu `kbd`, ViewHeader search width, dashboard stat tiles (`text-h1`, 24px). | see commit diff |

### Before / after

| | Before | After |
|---|---|---|
| Root font size (Default) | 15px | 16px |
| Compact / Large | 13 / 17px | 14 / 18px |
| `text-xs` | 11.25px | 12px |
| `text-sm` | 13.1px | 14px |
| `text-base` | 15px | 16px |
| Smallest text anywhere | 9px (2 uses), 10px (101), 11px (108) | 12px |
| Dashboard stat number | `text-base` ≈ 15px | 24px |
| Sidebar expanded | 228px (`w-[228px]`) | 240px (`15rem`) |
| Sidebar collapsed | 52px | 64px (`4rem`) |
| Nav item height | ≈ 31px | 40px |
| Button / input / chip height | ≈ 30–32px | ≥ 36px |
| Settings secondary column | 165px at 15px root | 208px at 16px root |
| Agenda rail | 276px | 304px |
| Kanban column | 220px | 240px |

### Contrast (WCAG ratios, computed, not eyeballed)

| Token | Theme | Value | On card/white | On page (gray-50) | On gray-100 (sidebar, chips) |
|---|---|---|---|---|---|
| gray-400 | light | 163 → 108 | 2.53 → **5.27** | 2.42 → **5.04** | 2.30 → **4.78** |
| gray-500 | light | 115 → 92 | 4.75 → **6.71** | 4.55 → **6.42** | 4.32 → **6.09** |
| gray-600 | light | 87 → 80 | 7.2 → 8.09 | 6.9 → 7.75 | 6.6 → 7.35 |
| gray-400 | dark | 122 → 150 | 3.79 → **5.49** | 4.46 → **6.45** | 3.21 → **4.64** |
| gray-500 | dark | 150 → 166 | 5.50 → **6.67** | 6.47 → **7.84** | 4.65 → **5.65** |
| gray-600 | dark | 176 → 182 | 7.5 → 8.01 | 8.8 → 9.41 | 6.35 → 6.78 |

Computed with the WCAG relative-luminance formula using the real channel values from src/index.css (each token's blue channel is 3 lower than red/green). Surfaces: light card 255, page 250, gray-100 244; dark card 32, page 15, gray-100 45. The darkest dark surface, gray-200 (64), was not a text background and is not covered: gray-400 on it is ≈ 3.5:1. Re-measure after any palette edit.

Side effect to know about: light gray-400 is also used for disabled text, icons and `bg-gray-400` scrollbar thumbs. Those got darker. Disabled text is exempt from AA, but hierarchy between 400 and 500 is now narrower (5.04 vs 6.42 on the page background).

### Could not be fixed centrally

- **Chart text** (Recharts) uses hard-coded colours (`#94a3b8` ticks, `#64748b` legends) in LeadsChart, RevenueChart, ChartShared and the analytics charts. `#94a3b8` is ≈ 2.6:1 on white and does not follow the theme. Left alone: changing chart colours is a separate decision.
- **`MyWorkspace`, `LeadOverview`, `QuickActions`** are unimported (dashboard comment, DashboardPage.jsx:11). They got the mechanical size change only.
- **Inline-styled and `text-gray-300` text** (empty-state "—", past-month day numbers) is below 4.5:1 by design (decorative/disabled). Not changed.
- **Dashboard vertical budget at short windows.** Not measured. To protect the calendar's weeks, *Recent deals* is hidden when the viewport is under 760px tall (`[@media(max-height:760px)]:hidden`) and capped at 10.5rem otherwise. If you would rather keep Recent deals on a 1366×768 laptop, remove that variant and check the calendar for a scrollbar.
- **Sidebar "dead space"** was judged from source, not seen. Width was 228px against ≤ 13-character labels; now 240px with full-width items. If it still looks wide, lower `--sidebar-w` in one place.
- **Dense spots I did not verify** (timeline rows, badges, calendar chips, composer): sizes grew 9–11 → 12px, so wrapping is possible. They are on the checklist.

---

## 10. step071 — Clients module

Status: **built, `npm run build` passes, not committed, not seen in a browser, migration 032 NOT applied.** Existing, paying clients: which AccordHRM modules each uses, headcount, monthly amount.

### Do first
1. Read `supabase/clean-install/032_clients.sql`, then run it in the Supabase SQL Editor. Section 0 raises one error naming any missing function/table (it needs the 030 `current_org_id()`), and creates nothing if so. Safe to re-run.
2. Re-run `supabase/verification/069_migration_state.sql`. The new `032` group should be all PASS; the `ALL` group's "every org_id table has `<table>_tenant_isolation`" check now also covers `clients`.
3. Without step 1, `/clients` shows "Failed to load clients" (the table does not exist). Nothing else in the app is affected.

### Decisions made (from your answers)
Modules = `TEXT[]` (no junction, no per-module fee) · contact link = optional `contact_id` only · no third pricing model · all org members read · create = any member (becomes owner), edit/delete role-scoped · CSV only, no new dependency · `visit` and `signing_ceremony` TEXT plus a separate `signing_date` DATE · Registered PF / GF / Fund Management are nullable booleans · client group, status and payment status are free text with suggested lists.

### Database — `032_clients.sql`
- Only `id`, `org_id`, `created_at`, `updated_at` are NOT NULL. Everything else is nullable; blank = NULL. CHECKs: `pricing_model IN ('per_employee','fixed')` (NULL allowed), and all numeric columns ≥ 0.
- No `monthly_amount` column; the amount is computed.
- FKs `contact_id`, `opportunity_id`, `lead_id` are `ON DELETE SET NULL` (deleting a contact must not delete a paying client).
- Isolation: RESTRICTIVE `clients_tenant_isolation` (same text as 023), `clients_fill_org` trigger (`fill_org_id('owner_id')`), indexes on `org_id`, `(org_id,status)`, `(org_id,client_group)`, GIN on `modules`. It adds these itself because 028 must never be re-run after 030.
- Policies (permissive, ANDed with the restrictive one): SELECT any org member; INSERT Admin/AGM/Manager or `owner_id = auth.uid()::text`; UPDATE Admin/AGM, owner, assignee-by-name, or a Manager for a subordinate (by owner or assignee); DELETE Admin/AGM or owner. **`owner_id` is compared as text and never cast to uuid** (`owner_id IN (SELECT profile_id::text …)`), so a blank or malformed owner_id makes a policy false, not an error. No policy uses `auth.role()`.
- `updated_at` is maintained by a trigger (`clients_updated_at`).

### Verification script
`069_migration_state.sql` gained a `032` group: table, five dependency functions, 29 columns, `org_id` default, "only 4 NOT NULL columns", the pricing CHECK, four FKs with their delete actions, four indexes, RLS enabled, the RESTRICTIVE policy (cmd, shape, both `current_org_id()` and `is_org_member` in USING and WITH CHECK), the four permissive policies, no `auth.role()`, no `owner_id::uuid`, the three write policies check role and owner, `clients_fill_org` (BEFORE INSERT) and `clients_updated_at`, and that `clients` is not in `tenant_isolation_excluded()`. Still one read-only statement; parse-checked only, never run.

### App
| Area | Files |
|---|---|
| Data | `services/clientsService.js` (blank → null by type), `hooks/useClients.js` (React Query), `stores/clientsStore.js` (UI + null-safe filter/sort) |
| Pricing | `lib/clientPricing.js` — the ONLY place the monthly amount is calculated (list, record, summary, CSV) |
| Lists | `lib/clientsData.js` suggestions + colours; `HRM_MODULES` gained **Managed Service** (so the Leads form shows it too) |
| Pages | `pages/ClientsPage.jsx`, `pages/ClientRecordPage.jsx`; routes `/clients`, `/clients/:id`; sidebar item between Contacts and Opportunities; default-module option; command menu "Clients" and "New client" |
| UI | `components/clients/`: SummaryBar, Toolbar, Table, DetailPanel, RecordContent, FormModal, ConvertToClientButton |
| Permissions | `getClientPermissions` / `useClientPermissions` / `useBatchClientPermissions`. Client **delete** is Admin/AGM or owner only — narrower than `canDelete()`, to match the DB policy |
| Import/export | `services/clientImport.js`; `ImportModal` and `ExportButton` take `entityType="client"`; `exportClients` |

### Pricing rules
`monthly_override` set → it wins; `fixed` → `fixed_fee`; `per_employee` → `rate × headcount`; anything missing → `null` (shows "—", counts as 0 in totals — zero is a real price, null is a missing input). Fixed with headcount above employees covered shows an amber hint, never blocks saving. Totals are per currency and never added across currencies.

**Lead overlap (as proposed):** `leads.mmc` is one monthly figure = the *fixed* model. "Convert to client" copies company (falling back to contact), modules, assignee, contact, `otc`, `mmc → fixed_fee` with model `fixed`, notes, and sets `clients.lead_id`; headcount/covered stay blank. A lead that already has a client shows "View client" instead. Nothing is written to `leads`.

### Import (CSV)
Accepts all 18 headers you listed plus Signing Date (→ `signing_date`), OTC and Notes. **Signing Ceremony is a text field; Signing Date is a separate date.** Matching is exact after normalising case/punctuation against an alias list ("Company" or "Client Name"; each field binds to one header only); the mapping screen still lets you override. Tolerates `300 tk`, `৳300`, `1,20,000`, `40k`, `1.2m`, `2 lakh`; dates as `yyyy-mm-dd`, `d/m/yyyy` (**day first**), `5 Mar 2025`, Excel serials; Yes/No/Done; modules split on comma/semicolon. A value that cannot be read is left blank and **listed on the Validate step**; the row is still imported. Skipped: entirely blank rows, and any row the database rejects (listed on the last step). Team Lead must match a member name, otherwise blank + note. A blank Pricing Model with only a rate (or only a fixed fee) is inferred silently. Export writes the same columns plus **Monthly Amount** (calculated), and exports the *filtered* rows.

Unit-checked in Node (pricing helper, all parsers, header mapping, `toDb` blank handling): all passed. The import UI and the database were **not** exercised.

### Not done / worth knowing
- **No Timeline / Tasks / Meetings / Files / Emails tabs** on a client. Those hang off a related-type list that has no `Client`; its own step.
- **No global-search entry** for clients (command menu has the page and "New client" only).
- **XLSX is not supported** (no library installed). Export the sheet as CSV.
- **No activity-feed entry** for imports (the feed's types are a fixed list).
- `importLeads` still ignores `modules`, `otc` and `mmc` — an older gap, untouched.
- The create form pre-selects Status = Active and Currency = BDT; both can be cleared. Empty save works either way.
- Clients is Table only; no Kanban.
- A Manager's edit right over a subordinate's client is enforced by profile hierarchy in SQL (`get_visible_profile_ids`), like the leads policies — it is not tested here.

### Check by hand (needs 032 applied)
1. `/clients` loads empty; **New client** → click through all four steps → **Create** with nothing filled → a row appears as "Unnamed client" with "—" in every other column.
2. Per employee 300 × headcount 120 → ৳36,000 and "300 / employee". Fixed 40,000, covered 50, headcount 70 → ৳40,000, "40,000 fixed (50 emp)", amber hint. Add an override → it wins and the record says "manual override". Sort by Monthly and Headcount with blank rows present — blanks stay last, no crash.
3. Summary tiles and module/status chips update; chips filter the table; Group / Pricing / Module / Payment / Team lead filters work.
4. Record: open the panel, expand to `/clients/:id`, up/down arrows, edit, delete. Reload the full page directly.
5. Lead → **To client** → lands on the new client with company, modules, MMC as a fixed fee. Return to the lead: button reads **View client**. Click it again after deleting the client: the lead can be converted again.
6. Import your CSV: map step guesses sensibly; Validate lists unreadable values; Import reports skipped rows. Export → open in Excel.
7. Second user (Employee) in the same org: sees all clients, can create, can edit/delete only their own. A second org sees none of them (needs the second-tenant profile from `VERIFY-CHECKLIST-069.md`).

---

## 11. Step 072 — lead form: optional email, derived value, importer fix

UI plus a small data-handling change. Nothing committed; no SQL run. **One new migration to run yourself: `supabase/clean-install/033_leads_optional_email.sql`.**

### Findings
- **Email required in:** `LeadFormModal` (validation + `required` marker). That was the only place. `leads.email` was already nullable in the DB (no NOT NULL / CHECK / UNIQUE / trigger) but had `DEFAULT ''`.
- **Reads of `lead.value`:** table column + footer total, Kanban card + column total, record page + badge, panel "Convert to opportunity" prefill, My Pipeline, export, sort. The dashboard / Analytics "Pipeline value" tiles read **opportunities**, not leads, so they are unaffected.
- **DB requires on insert:** nothing (`value` nullable default 0).

### Decisions
- **Value is derived, and the column is kept and synced.** One helper, `src/lib/leadValue.js`: `value = OTC + 12 × MMC`. Why not "compute everywhere it is read": a dozen readers, SQL-side readers that can only see the column, and old leads that carry a typed value and no OTC/MMC. So:
  - **Read** (`leadsService.toApp`): `effectiveLeadValue` — derived when OTC/MMC exist, else the stored value (legacy leads keep their figure).
  - **Write** (`leadsService.toDb`): recomputes `value` whenever a write carries OTC/MMC. The form uses `valueForSave` (legacy value kept; cleared pricing on a priced lead → 0).
  - **DB** (033): trigger `leads_sync_value` enforces the same rule for any other writer, plus a one-off backfill.
- **Email blank = `null`** everywhere: form payload, `toDb`, contact→lead conversion, importer. A typed email is still format-checked; empty is always valid.
- Name, Company and Assignee are **still required** on the form (not asked to change).

### Changes
| Area | Change |
|---|---|
| `LeadFormModal.jsx` | Email optional (no asterisk, no "required"; format checked only if typed). Deal value input removed. Assignee stays; live "Est. value (OTC + 12 × MMC)" line under OTC/MMC; Summary row "Est. value". |
| `lib/leadValue.js` (new) | `computeLeadValue`, `effectiveLeadValue`, `valueForSave`, `toAmount`, label constants. |
| `leadsService.js` | email → null; derived value on read and write; contact→lead email null. |
| `importService.js` | New `validateLeadRows` (lenient) + OTC / MMC / Modules fields; `importLeads` writes nulls, modules, otc, mmc; template updated. |
| `ImportModal.jsx` | Leads use `validateLeadRows`; amber "left blank or adjusted" panel (shared with clients). |
| Labels | "Est. value" on table column, record page, badge tooltip, Kanban tooltip, footer "Est. pipeline", export header. |
| `leadsStore.js` | Search tolerates a missing email. |
| `033_leads_optional_email.sql` (new) | Pre-check; email DROP DEFAULT; `''`→NULL; value trigger; backfill; verify; single transaction. |
| `069_migration_state.sql` | New `033` group (5 checks). |

### Importer behaviour (leads)
Columns: Name, Company, Email, Phone, Stage, Priority, Source, Value, **OTC, MMC, Modules**, Assignee, Notes.
- Email blank → null; typed but malformed → **row skipped**, reason listed.
- OTC / MMC / Value unreadable → left blank, **row kept**, listed as a note. `৳`, commas, `50k`, `2 lakh` accepted.
- Value is **ignored when the row has OTC or MMC** (noted); used alone for legacy files.
- Modules: comma/semicolon separated, matched case-insensitively to the list; an unknown name is **kept as typed** and reported.
- Blank optional text → null. Skipped = blank rows, bad Stage/Priority/Source, malformed email, unknown Assignee, missing Name.

### Manual test list
1. New lead with only Name, Company, Assignee: saves; table shows "—" email; open panel + record page: "No email", mail button disabled with tooltip.
2. Type `abc` in Email → "Enter a valid email address" on Continue; clear it → continues.
3. Deal step has no Deal value field; typing OTC 1000 + MMC 100 shows Est. value ৳2,200 and the Summary agrees. After saving, table, Kanban card and column total show ৳2.2K.
4. Edit an old lead (stored value, no OTC/MMC): value unchanged after save. Then add OTC → value becomes derived. Clear OTC/MMC on a priced lead → value 0.
5. Convert a contact with no email to a lead; convert a lead to an opportunity (value prefilled from Est. value).
6. Search leads by text with some email-less leads (no crash). Export: header "Est. value", email cells empty.
7. Import a CSV with: a blank-email row, an `OTC` of `abc`, `Modules` with `payroll, Foo`, a Value plus OTC row, a malformed email. Validate step lists skipped rows and notes; imported leads show modules/OTC/MMC.
8. After running 033: re-run `069_migration_state.sql`, the `033` group should be all PASS; run 033 a second time to confirm it is idempotent.

### Not verified
Not opened in a browser; 033 not run (syntax-parsed only); the lenient validator and value helper were unit-checked in Node. Contacts still require an email (out of scope).

## 12. Step 074 — lead form: AMC/MMC, scope, Other source
- Run `supabase/clean-install/034_leads_amc_scope_source.sql` (after 033) BEFORE using the new form: it adds `recurring_type`, `amc`, `scope_of_customization`, `source_other` and replaces `leads_sync_value()` (value = OTC + 12×MMC, or OTC + AMC).
- `lib/leadValue.js`: `computeLeadValue` takes `recurringType`; new `recurringText`, `sourceText`. Form zeroes the unchosen fee on save.
- Sources gain "Tender" and "Other" (+ "Specify source" box); shown as "Other: text" in table, Kanban, panel, record page. Importer untouched (its Source list now also accepts these two).
- Manual: toggle AMC, enter 40000 + OTC 10000 → Est. value ৳50,000; switch back to MMC → 12× again; "Other" with text; scope text shows in panel and record page.

## 13. Step 076 — leads cleanup: stage off, designation, new sources, redesigned lead view
**Run `supabase/clean-install/035_leads_designation_sources.sql` (after 034) BEFORE using the new form** (adds `leads.designation`, remaps `leads.source`; transactional, idempotent, pre-checked; tested on a scratch in-memory Postgres, not on your DB). 034 must already be applied (033 → 034 → 035 order if any are missing).

- **Stage flag:** `src/lib/leadsConfig.js` → `LEADS_STAGE_ENABLED = false`. Hides stage column/dropdown/filter/chips/win rate, Table/Kanban toggle (Kanban code kept, unreachable), form + summary stage, stage badges, "Won" footer, stage in search results, Stage in export and import template (importer ignores a Stage column). `leads.stage` untouched; new leads get `'New'`; edits keep their stage.
- **Still uses stage (left working):** Analytics funnel/stats-by-stage (shows everything in "New" for new leads), My Pipeline stage counts, opportunity prefill stage (that is the opportunity's own stage). Dashboard strip → "Total leads" count.
- **Designation:** new `leads.designation` (contacts already had one; leads had none). In form (Contact step), table 2nd line, panel/record grid, export, importer. Contact→Lead carries it. Opportunities/clients have no destination field, so nothing to carry there.
- **Sources:** Web Search, Social Media, Outreach, Recommendation, Tender, Other (`lib/leadSources.js`). Recommendation/Other show a detail box stored in `source_other` (name kept). Importer maps keywords (fallbacks → Other + detail, reported on Validate). Analytics-by-source colours updated.
- **Lead view:** `LeadWorkspace` (header → collapsible info grid → activity area) shared by the 720px panel and the record page. Activity = existing notes/follow-ups (activities + tasks), calls (follow-ups of type Call), emails, meetings, tasks, files — no new fields; columns with no data are hidden. Esc/↑/↓ keys added (they did not exist before). RecordShell untouched (other modules).
- **Manual test:** stage gone everywhere in Leads; name+designation under company (one line, truncates); each source incl. both text boxes; old leads show remapped sources (after 035); panel for a lead with no email/phone/designation; Notes/Follow-ups reachable without scrolling past the info block; collapse the info chevron and reload (remembered); expand to record page; Compact/Default/Large sizes.

## 14. step078 — lead detail polish, single-page lead form, headcount

**Run order (one new migration):** `supabase/clean-install/036_leads_headcount.sql`, after 035 (which needs 034, 033 …). Adds `leads.headcount INTEGER NULL` + `leads_headcount_nonneg CHECK (>= 0)`; pre-check, transactional, idempotent (tested twice on in-memory Postgres; pre-check fires without 035). `supabase/verification/069_migration_state.sql` has two new 036 checks. Until 036 runs, saving a lead from the new form fails (the app writes `headcount`).

- **Only filled fields (detail panel + record page):** `lib/hasValue.js` (`hasValue`, `hasAmount`: null/undefined/blank/whitespace/empty array/NaN = none; money 0 = none). `LeadInfoGrid` renders a cell only when it has a value, in Contact / Deal / Ownership sections; a section with no cells loses its label. 2 columns in the panel, 3 on the page; Modules, Scope, Tags and Notes are full-width and only when present. Notes/Tags became read-only cells because the form no longer edits them (they were invisible after step076). Header: no Email button without an email, no Call button without a phone (hidden, not disabled); the action bar's "Send email" is hidden the same way; priority/source chips only when set. The Leads table is unchanged.
- **Overlap bug — cause and fix:** the Details block was `flex-shrink-0` with an inner `max-h-[28vh] overflow-y-auto` (clipped its last rows, own scrollbar), and the tab strip, action bar and activity list were separate flex siblings with a second scroll area. Now `LeadWorkspace` has ONE scroll container under the fixed header holding Details (natural height, no cap, collapsible, expanded by default, state remembered per user) → a sticky block (`sticky top-0 z-10 bg-white`, bottom border) with tabs + action bar → the table. The table header is no longer sticky (one sticky layer only). The record page uses the same component, so it is fixed too.
- **Type/weight changes (matched to Clients panel / Leads table):** header company `text-lg` → `text-base` (RecordShell); subtitle `text-sm` → `text-xs`; "Details"/section labels: uppercase bold gray-400 → `text-xs font-medium text-gray-500`; cell labels `text-xs` gray-500, values `text-sm font-medium` gray-900; activity table headers → DataTable style (normal case, medium, gray-500, `bg-gray-50`, `px-3`), `#` column `text-sm`; module chips → `.badge`; action-bar and Convert buttons `min-h-8` → `min-h-9` (as ConvertToClientButton). No monospace family existed in the lead view: dates were already Inter + tabular-nums (`tnum` / the global table rule). Note: the Clients panel shows values in regular weight; per your rule the lead values are medium.
- **Single-page form:** no stepper/Continue/Back/Summary. Contact: Full name*, Designation · Company*, Headcount · Email, Phone. Deal: Source (+ detail box for Recommendation/Other), Priority · Assignee* (default: me, if assignable) , Modules (dropdown multi-select + "anything else" box) · OTC, MMC/AMC toggle + one amount; Est. value line only when > 0. Details: Scope (2 rows). **Removed from the form:** Tags, Notes (still columns; an edit keeps them). Stage stays hidden. Enter in a single-line input does not submit; Ctrl/Cmd+Enter submits; Esc / X / backdrop ask "Discard your changes?" only when the form changed; focus goes to the first invalid field.
- **Headcount:** form (whole numbers, blank → null), panel/record page (only when present), Leads export ("Headcount"), importer ("Headcount", optional; unparseable → left blank + a note on Validate). Convert to client / To client copies it to `clients.headcount`; Convert to opportunity ignores it. No Leads table column (the table has no column-visibility control).
- **Tests run:** `npm run build`; ESLint no-undef / jsx-no-undef / rules-of-hooks over `src` (0 problems); Node tests for `hasValue`/`hasAmount` and `toHeadcount`; 036 on in-memory Postgres. **Not done:** nothing was viewed in a browser.

**Manual test list**
1. Lead with every field vs a lead with only name + company: only filled cells show, no dashes, no empty sections, grid has no holes.
2. Lead without email: no Email cell, no mail icon in the header, no "Send email" in the action bar. Without phone: no Phone cell or Call icon. OTC 0 / MMC 0 / AMC 0 show nothing; Est. value only if > 0.
3. Overlap: panel at ~720px and ~480px, Display size Compact/Default/Large, both lead types: Details never clipped; scroll the body — tabs + action bar stick at the top once Details is gone and never overlap rows; only one scrollbar. Repeat on `/leads/:id`.
4. Collapse Details, reload: remembered; expanded by default for a new user.
5. Fonts: compare panel header, labels/values, tabs, action buttons, chips and activity table with the Leads table and a Clients panel at the three sizes.
6. Create lead: single page, Tags/Notes absent, assignee defaults to you, Esc on a pristine form closes silently, after typing asks to discard, Enter in a text box doesn't submit, Ctrl+Enter submits, invalid submit focuses the first bad field, email format only when typed, headcount "12.5" rejected.
7. Edit a lead that has notes/tags: save, they are still there (read-only in the grid).
8. Headcount saves, shows in the panel and record page, appears in the export; CSV import with "Headcount" (good, blank, "abc").
9. Convert to client copies headcount; Convert to opportunity does not.
10. Contact → Lead prefill, duplicate detection and the step076 lead flows still work.

## 15. step079 — lead page: master-detail layout + one "Add activity" dialog (UI only)

**No migration, no SQL, no RLS/auth/permission changes.** Nothing was viewed in a browser.

**Navigation.** Table row click, row action "Open" and Kanban cards `navigate('/leads/:id')`. Search / command-menu results still call `openDetail(id)` on the store and land on `/leads`; `LeadsPage` forwards that to `/leads/:id` (so the Contacts "open converted lead" flow works too). `LeadDetailPanel` was only mounted by `LeadsPage` → deleted, along with the step076/078 `LeadWorkspace`, `LeadInfoGrid`, `LeadActivityArea` and the already-unused `LeadRecordContent`. Filters and sort live in `leadsStore` and survive the trip; `LeadsPage` records `<main>`'s scroll and restores it on Back (POP only). Keys on the page: ↑/K previous, ↓/J next, Esc back to the table (ignored while typing or with a dialog open).

**Files.** `pages/LeadRecordPage.jsx` (rewritten), `components/leads/{LeadRail,LeadInfoBlock,NextFollowUpLine,LeadHistory,AddActivityDialog}.jsx`, `lib/leadActivity.js` (pure logic), `hooks/{useLeadActivity,useLeadPageKeys,useFocusTrap}.js`, additions to `services/timelineService.js` (`logActivityEntry`, `logFollowUpStatus`, types `followup_done` / `followup_rescheduled`). Edited: `LeadsPage`, `LeadsTable`, `LeadsKanban`.

**Add activity → what Save writes** (all existing tables):
| Dialog | Written to |
|---|---|
| Note | `activities` `note_added` — `metadata.body` = Description |
| Call / Meeting / Email / Visit | `activities` `followup_logged`, `metadata.followupType` = the type, `metadata.outcome` = Description (the original contract) |
| Outcome | `metadata.result` |
| Date | `activities.occurred_at` (today → now; other day → noon, `metadata.hasTime=false` so the UI shows no time) |
| Next follow-up date + type | a **task** (`tasks`: type `Call` for Call, else `Follow-up`; title "<Type> follow-up — <company>"; due date; assignee = lead assignee; related to the lead) via the existing `useCreateTask`; the entry stores `metadata.followupTaskId` + `nextFollowupDate`. Tasks page, Dashboard and the Next follow-up line all read the task. |
| Files | existing attachment upload to the lead; file names also kept on the entry (`metadata.files`) |
| Created by | `activities.actor` / `actor_id`. (`metadata.createdAt` holds the real save time; the table's Date is the activity date.) |
- **Meeting type** is logged as an activity of type Meeting (it does not create a `meetings` row: the dialog has no time, attendees or invite). A follow-up date still creates a follow-up task. The Meetings tab also lists real meeting rows.
- An entry is only written when there is a description, an outcome or a file; a follow-up date alone creates just the task (it then appears as a "Follow-up" row).
- **Next follow-up line** = earliest open task of type Follow-up/Call with a date. Done → task Completed (`useToggleTaskComplete`) + a "Follow-up done" row. Reschedule → task due date (`useUpdateTask`) + a "Follow-up rescheduled" row.
- **Overdue** = date before today AND the backing task still open (text "Overdue" + red). Legacy "scheduled" entries have no task, so they are never flagged.

**Known limit — edit/delete of entries.** `activities` has no UPDATE/DELETE policy (append-only, `013_activities_rls.sql`) and this step must not touch RLS, so notes/calls/meetings/emails/visits logged as activities **cannot be edited or deleted**; those rows show no icons. Rows backed by tasks and real meetings do get Edit (opens the existing task/meeting form) and Delete (confirm), gated with `useBatchTaskPermissions` / `useBatchMeetingPermissions`. The dialog therefore has no "edit mode". If you want editable entries, that needs a policy change (a separate, reviewed step).

**Removed from lead pages:** Add-note card, Follow-up (Log completed / Schedule next) card, action-bar buttons Schedule meeting / Add task. Scheduling a real meeting (with attendees and calendar invite) is now done from the Meetings page. `NoteForm`, `FollowUpForm` and `TimelinePanel` are untouched (Contacts, Opportunities and others import them); `FollowUpForm` still has the optional `initialMode`/`initialType` props from step076 (now unused).

**Not changed:** Contacts, Clients, Opportunities, RecordShell, ui/Modal (the focus trap is a hook used only by the new dialog).

**Tests run:** `npm run build`; ESLint no-undef / jsx-no-undef / rules-of-hooks over `src` (0 problems); Node tests of `lib/leadActivity.js` (rows, tab filter and counts, hide system, visible columns, next follow-up, overdue, quick dates incl. year rollover, save rule, default follow-up type) and `lib/hasValue.js`.

**Manual test list**
1. Leads table → click a row → `/leads/:id`. Browser Back → table with the same filters/sort and scroll position. Also open from global search / ⌘K, and Contacts → convert → lands on the new lead.
2. Rail: search filters only the rail; "New" opens the create form; selected item highlighted and scrolled into view; Prev/Next; collapse/expand (remembered); ↑↓/J/K move, Esc returns; below the `lg` width the rail is hidden and the header back arrow works.
3. A lead with every field vs only name + company: no dashes/empty cells, groups reflow, Modules chips / Scope (3 lines + Show more) only when present; Details chevron remembered.
4. Header: no Email icon without email, no Call without phone; Edit / Convert / To client / Delete follow permissions; Priority and Source chips only if set.
5. Add activity: each type (Note, Call, Meeting, Email, Visit); placeholder changes; date; with and without Outcome; with a follow-up date via each quick chip and "Pick date"; follow-up type defaults to the activity type (Note → Other) until changed; attach one and several files (also a >limit/empty file to see the failure message); Ctrl+Enter saves; Esc asks to discard only after typing; Tab stays inside the dialog and focus returns to the button after closing. Save is disabled with nothing entered.
6. After saving: the row appears at the top at once and is briefly highlighted; counts/tabs update; Files tab appears only once a file exists; the follow-up task appears on the Tasks page and Dashboard.
7. Next follow-up line appears only with an open follow-up; overdue shows "Overdue" in red; Done logs "Follow-up done" and the line moves to the next open one (or disappears); Reschedule changes the date and logs a row.
8. Row actions: a task row and a meeting row show Edit/Delete on hover (always on touch); activity rows show none.
9. "Hide system updates" appears only when there are system rows and is remembered.
10. Display sizes Compact / Default / Large; 1366px with the rail visible and collapsed; tablet/phone single column.
11. Contacts and Clients pages unchanged (open a record, add a note on a contact).

## 16. step080 (UI only)
- Lead page Details is now its own card (`bg-gray-50`, `border-gray-200`, `rounded-xl`, 16px padding/margins, divider under the chevron header); History stays on white with a stronger tab-row bottom border. Same component serves wide, medium and single-column layouts.
- "Est. value" row removed from the Details block only (leadValue.js, leads.value, form hint, exports and table totals untouched). Remaining Deal rows reflow; no SQL, no schema change.

## 17. step077 — Module Management (managed AccordHRM module list)

**Run order (Supabase SQL editor, nothing was run by me):** `036` (if not yet) → **`037_org_modules.sql`** → **`038_org_module_functions.sql`** → `supabase/verification/069_migration_state.sql` (new 037/038 checks). 037 needs 030 and 032 applied first (it pre-checks and stops with a message). Both files are idempotent and transactional.

**Database.** `org_modules` (037): RESTRICTIVE `org_modules_tenant_isolation`, PERMISSIVE SELECT for org members, INSERT/UPDATE/DELETE for **Admin only** (there is no "owner" role; AGM is excluded to match the Admin-only `/users` and `/settings` routes), unique `(org_id, lower(name))`, index `(org_id, status, sort_order)`, fill_org_id + updated_at triggers; not in `tenant_isolation_excluded()`. Seeded for every existing org from the built-in list + "Managed Service". New organizations are seeded by an AFTER INSERT trigger on `organizations` (`provision_organization` in 024 is NOT edited; it is the only creation path found). 038: `org_module_usage(org)` (SECURITY INVOKER, respects RLS), `rename_org_module(id, name)` and `remove_org_module(id)` (SECURITY DEFINER, `search_path=public`, Admin + same-org checks; rename rewrites lead and client arrays case-insensitively without duplicates; remove returns `deleted` or `archived`). Tested in a throw-away PGlite with stubbed helpers (idempotent re-run, seed, new-org trigger, usage, rename incl. duplicate collapse, refusal of duplicate name / non-admin / cross-org, delete vs archive) — not against your real database.

**UI.** Administration → **Modules** (`/modules`, Admin only: sidebar link hidden and route blocked). Table: Name, Description, Status, Used by, row actions (Edit, Move up/down, Remove / Restore). Status segmented filter (Active default / Archived / All) and name search; reorder is disabled while a search is active. Rename shows "Renaming 'X' will update N leads and M clients" and needs a second click; Remove shows what will happen before the click (deleted vs archived); results show in a status banner (the app has no toast component; this is an `aria-live` banner that clears after 6 s).

**Wired to the managed list:** Lead form and Client form pickers (archived modules already on the record still show, marked "(archived)", and are saved back), Clients toolbar module filter and summary-bar chips (archived not offered; free-text names still listed), lead and client chips (known vs free-text split now comes from the managed list), both importers (`validateLeadRows` / `validateClientRows` take an optional `moduleNames`; ImportModal passes all names incl. archived). If the list cannot be loaded every picker shows the built-in list and a red notice; the Modules page shows an error with Retry. **Leads have no module filter today and none was added.** `HRM_MODULES` in `src/lib/modules.js` stays only as the fallback and seed source (comment added there). No other module (Contacts, Opportunities, Tasks, Meetings, Analytics, Dashboard) used it.

**How another module adopts the managed list.**
`import { useOrgModules } from '../hooks/useOrgModules.js'` then `const { modules, allModules, names, byName, getSelectableModules, splitModules, isError } = useOrgModules()`. Use `modules`/`names` (active, sort order) for filter choices, `getSelectableModules(currentSelection)` for a picker (active + archived-already-on-record), `splitModules(storedNames)` to separate managed from free-text chips, `byName.get(name.toLowerCase())` to look one up. Store module NAMES in a `TEXT[]` as Leads/Clients do. For a non-React importer take a `moduleNames` array like `clientImport.parseModules(raw, moduleNames)`; pure helpers (`validateModuleName`, `canonicalizeNames`, `getSelectableModules`…) are in `src/lib/moduleList.js`. A new table that stores module names must ALSO be added to `org_module_usage`, `rename_org_module` and `remove_org_module` in a new migration, or rename/remove will miss it. Never import `lib/modules.js` directly or query `org_modules` outside `services/modulesService.js`.

**Known limits.** Modules are matched by name, not id, so a record keeps working if the list is unreachable. Counts on the Modules page cover leads and clients only. Restoring is a plain status change. The managed list is per organization; the Leads store reloads after a rename/remove, an already-open lead tab elsewhere does not.

**Tests run:** `npm run build`; ESLint no-undef / jsx-no-undef / rules-of-hooks over `src` (0 problems); Node tests of `lib/moduleList.js` (normalization, duplicate detection, selectable-modules helper, split, canonicalize, reorder/renumber, messages); PGlite run of 037/038.

**Manual test list**
1. Run 037, 038, then 069: every new check PASS. Sign in as Admin: Administration → Modules lists the 16 modules in the old order. Sign in as a non-Admin: no sidebar link, `/modules` redirects.
2. Add a module "Recruitment" (blank name and a duplicate name are refused); it appears last and in the Lead and Client form pickers.
3. Select it on one lead and one client. Modules page "Used by" shows 1 lead · 1 client.
4. Rename it to "Recruitment Pro": the dialog says it will update 1 lead and 1 client; after confirming both records show the new name; counts unchanged. Rename to an existing name (any case): refused.
5. Remove an unused module: the dialog says it will be deleted; it disappears. Remove a used module: the dialog says archived; it shows with an Archived badge, still appears as a chip on its records, is gone from pickers and the Clients filter, and editing such a record keeps it ticked ("(archived)") and saves without error.
6. Restore it: back in pickers. Status filter Active / Archived / All, and search.
7. Move up / down: order changes, persists after reload, pickers follow.
8. Block `org_modules` (e.g. before running 037, or disconnect): pickers show the built-in list with a red notice; the Modules page shows the error and Retry.
9. Clients toolbar Module filter and summary chips offer the active modules; Leads have none.
10. Import a CSV whose Modules column holds the renamed module in a different case: it matches; an unknown name is reported as before.

## 18. step073 — company switcher at the sidebar logo (Accord Technologies Limited / ACE Advisory)

**Run order:** `037` + `038` (module list) → **`supabase/clean-install/039_org_ace_advisory.sql`** → `069_migration_state.sql`. **Before running 039 edit ONE line:** `v_admin_email CONSTANT TEXT := 'PUT-YOUR-LOGIN-EMAIL-HERE';` near the top. With the placeholder, or an e-mail that is not in `auth.users`, it raises and changes nothing. 039 is idempotent, transactional, pre-checked (needs 022 + 030). It creates the ACE organization (slug `ace-advisory`), gives that user an active Admin membership (re-activates an existing one), calls the 037 seed (37's trigger already seeds a new org; the call is a no-op then) and adds a `company_settings` row if that table exists. No RLS change. If 037 has not been run, 039 still works; run 037 later and it seeds every organization.

**Dashboard toggle to verify:** Authentication → Hooks → *Customize Access Token (JWT) Claims* → `public.custom_access_token_hook`. Switching works either way: with the hook ON, `set_current_org` then `refreshSession()` puts the new `org_id` claim in the token; with the hook OFF there is no claim, so `current_org_id()` falls back to `resolve_acting_org(auth.uid())`, which reads the stored selection (`user_org_selection`). Leave it ON (it is also what sign-in expects since 022). Proof: sign out and in, decode the access token, look for `org_id`.

**What already existed (step066) and what this step changed.** `set_current_org`, `my_organizations` (030), `useMyOrganizations` / `useSwitchOrg` and a "Workspace" row (`OrgSwitcher.jsx`) already existed. This step turns the row into the logo block itself, and fixes what was missing:
- **Switch sequence** (`useSwitchOrg`): `set_current_org` → `refreshSession()` → `queryClient.clear()` → `resetWorkspace()` (see below) → page remounts. If the token refresh fails after the selection changed, the error is shown AND everything is cleared and reloaded, so the screen never shows the old company under the new selection.
- **Org-scoped zustand stores reset** (`stores/workspaceStore.js`, list `WORKSPACE_STORES`): leads (holds the lead rows), clients, contacts, opportunities, tasks, meetings, notifications, analytics. Not reset: auth, ui (sidebar/theme are the person's). A half-finished leads load from the old company is voided (`invalidatePendingLeadsLoad`), and the notification recipient-name cache is cleared. Add any future org-scoped store to that list.
- **Remount, not just refetch:** `AppLayout` keys the routed page and the command menu on `workspaceStore.epoch`, so local state (open panels, search text, rail search) is dropped too; a record route (`/leads/:id`) goes to `/dashboard`, other pages stay put. The notifications realtime effect re-subscribes on the epoch.
- **Cache keys:** the module list and company-settings keys include the org id. The other query keys (`['leads']`, `['clients']`, `['users','workspace']` …) do NOT; they are made safe by `clear()` on every switch, not by the key. I did not rewrite every key.

**Hardcoded Accord things found.**
1. `settingsService.js` `WORKSPACE_ORG_ID = …0001` was used for every `company_settings` read/write. In ACE that would read nothing and fail every save (RLS). Fixed: it now asks `my_organizations()` for the active org (the constant stays as the fallback).
2. `memberships_sync_profile_role` (022) mirrors a membership role onto `profiles.role` **only for Accord**. `user.role` in the frontend (and so the sidebar "Administration" section and `lib/permissions.js`) comes from `profiles.role`, i.e. the Accord role, in every company. Fine for you (Admin in both). A person who is Employee in Accord and Admin in ACE would see Employee UI in ACE (the database would still treat them as Admin). Not changed (permissions code) — a later step should read the role from `my_organizations().org_role`.
3. `profiles` RLS (`shares_org_with`, 023a) matches ANY company you share, not the acting one. So the Members page and assignee pickers would list Accord staff while in ACE. Fixed in the frontend without touching RLS: `teamService.getTeamMembers` and `userManagementService.listWorkspaceUsers` keep only active members of the acting company (`orgMembersService.js`; if that lookup fails they show everyone, the old behaviour). This is display scoping, not a security boundary; real DB scoping of `profiles` would be a reviewed RLS change. The role column on the Members page is still `profiles.role`.
4. Invitations: `org_invitations.org_id` defaults to `current_org_id()` (024a), so invites go to the acting company. Unchanged.
5. The Navbar `PAGE_TITLES` map has no Clients/Modules entries (pre-existing, cosmetic).

**UI.** Sidebar logo block: active company's logo (by slug via `lib/orgBranding.js`: built-in Accord logo, else `public/brand/<slug>.svg`, `.png`, `.webp`, else a round initials badge — "AA" for ACE — using gray tokens; `onError` walks to the next candidate so no broken image) with the company name under it in small text. With 2+ companies a chevron appears and the block opens a listbox (logo/badge, name, role, check on the active one). Keyboard: Enter/Space/ArrowDown open, arrows/Home/End move, Enter/Space choose, Esc closes and returns focus, Tab closes; visible focus ring. While switching the trigger is disabled and the mark shows a spinner; a failure shows a dismissible red message. Collapsed sidebar: only the mark, under the expand button, opening the list to the side; a one-company user sees no chevron/menu and the collapsed sidebar is unchanged. Top bar: "· <company>" next to the page title and the browser tab title "<company> · Accord CRM" (only with 2+ companies); ACE gets a thin amber line along the bottom of the top bar (`ACCENT` in `orgBranding.js`, add a slug there to give another company one). Adding the ACE logo later = drop `public/brand/ace-advisory.png` (README.txt in that folder lists accepted names).

**step081:** the company name text under the logo is removed (logo or initials badge + chevron only); the name stays as the button's `title` / `aria-label` and in the open list, and the top-bar "· company", tab title and amber line are unchanged.

**Tests run:** `npm run build`; ESLint no-undef / jsx-no-undef / rules-of-hooks over `src` (0 problems); Node tests of `lib/orgBranding.js` (initials, candidate order, slug sanitising, accent), `lib/workspaceReset.js` (store reset list behaviour) and `lib/orgMembersFilter.js`; PGlite run of 039 (placeholder refused, unknown e-mail refused, ran twice, org + membership + settings row created). **Not verified:** any of it in a browser or against your real database/realtime.

**Manual test list**
1. Run 037, 038, edit and run 039, run 069 (new 039 checks PASS). Sign out and in. The logo block shows a chevron; the list shows both companies, roles, a check on the active one.
2. Switch to ACE: spinner, then Dashboard/lists are different or empty; Clients, Leads, Modules, Members show only ACE data; tab title and top bar say ACE with the amber line. Modules page shows the 16 defaults for ACE.
3. Add a lead in ACE; switch back: it is not in Accord. Switch to ACE again: it is there. Rename a module in ACE: Accord's module names are unchanged.
4. On `/leads/<id>` switch company: you land on the Dashboard. On `/leads` you stay on the page and it reloads for the new company.
5. Refresh the browser: the chosen company persists (stored in `user_org_selection`).
6. Collapse the sidebar: the mark sits under the expand button, opens the list to the side; keyboard operation works as above.
7. A user with one company: no chevron, no menu, logo links to the dashboard as before.
8. Notifications and search: after switching, the bell count, the notifications page, Ctrl+K results and the leads rail show only the new company; create a notification-producing action in each company and watch only that one arrive live.
9. Failure: turn off the network (or break the RPC) and switch: a red message appears, the app stays usable and shows consistent data (it reloads if the selection had already changed).
10. Settings → Company in ACE reads/saves ACE's own row (Admin only).
11. The "AA" badge shows now; add `public/brand/ace-advisory.png` and it replaces the badge (no code change).

## 19. step082 — sidebar width, minimal Dashboard, top spacing (UI only)
- **Sidebar:** `--sidebar-w` in `src/index.css` 15rem (240px) → **12.5rem (200px)**; the collapsed token (4rem) is unchanged. Logo row, search box, nav and user row now share one outer inset (`px-2`, was `px-3`/`p-3`) so both edges line up. Only `Sidebar.jsx` consumes the width (AppLayout is a flex row, no content offset), so the top bar, lead rail, sticky headers and the mobile drawer follow automatically. Widths are rem, so they scale with Compact / Default / Large.
- **Dashboard:** removed the greeting, the four figure tiles, the "Total leads" strip and the Recent deals table, plus their fetches: `useDashboardKpi` (KPI summary), `useDashboardPipeline` (per-stage lead counts) and `useOpportunities` (deals list). Hooks and services stay (Analytics/Opportunities/Leads use them). What remains is the calendar (toolbar, counters, Agenda, month grid) in the same page container Leads uses; it already fills the height under the top bar and scrolls inside itself. Recent deals was not on your removal list but "calendar only" implied it; it is a small block to restore from git if you want it back.
- **Other pages' top gap:** Contacts, Clients, Opportunities, Tasks, Meetings, Notifications, Members, Modules, Analytics and Settings all start directly in the shared AppLayout padding like Leads; none has an extra top margin, so nothing was changed.
- **Not verified in a browser:** widths at 14/16/18px root with the sidebar expanded and collapsed, the 768px and tall-monitor calendar fit, and the ACE amber line (unchanged code). Manual check: expand/collapse, longest labels ("Notifications", Ctrl K hint) on one line at all three display sizes, mobile drawer, both companies.

## 20. step083 — Dashboard filters and Clients summary removed (UI only)
- **Dashboard:** the calendar filter row (icon button, Type / Status / User) and its "Nothing matches these filters / Clear filters" message are gone; `ActivityCalendar` takes no props and shows every meeting and task. The filters only ever lived in the URL (`?type=&status=&owner=`, no localStorage), so `DashboardPage` now strips those three params from the URL on load; nothing reads them. Removed from the page/calendar: the `useCalendarFilters()` call and its five props, the `CalendarFilterBar` import and the `owners` value. Kept: `CalendarFilterBar.jsx` (LeadOverview still imports `FilterPopover` from it), `useCalendarFilters.js` (only its param-name constant is used now) and the service's `filterActivities`; the month header, counters, Agenda (+ Meeting / + Task) and grid are untouched. No queries were removed in this step.
- **Clients:** `ClientsSummaryBar` no longer renders the four tiles (Clients, Monthly revenue, Per employee, Fixed fee, "Override only"), the multi-currency note or the per-module count chips; it is now just the status chips (All, Active, Paused, Closed, Lost) as plain labels — `FacetChips` omits the number badge when `count` is not passed (other pages still pass counts). The module filter dropdown, search, Import/Export/New client, the table and its footer totals are unchanged, and `lib/clientPricing.js` (used by the table, record page, form and exports) is untouched; the summary component file stays because it is still the status chips. Not verified in a browser (display sizes, sidebar expanded/collapsed, both companies).

**step084 (collapsed sidebar logo):** collapsed mode now shows a 32px square mark — `public/brand/<slug>-icon.svg|png|webp` via `lib/orgBranding.js` (`iconCandidates`), else the initials badge ("A" for Accord, "AA" for ACE) — never the wide logo; expanded mode is unchanged. The project has no square Accord asset (`favicon.svg` is the same wide lockup and the brand note forbids cropping it), so Accord shows the "A" badge until `public/brand/accord-icon.png` is added. The company list is now portalled (`position: fixed`) beside the collapsed column (and under the expanded logo) so the narrow sidebar can't clip it, and the sidebar has `overflow-x-clip` so the wide logo cannot draw outside the column while the width animates. Not verified in a browser (both companies, three display sizes, the collapse animation).

## 21. step 1 of AUDIT-2026-12 — profiles column guard (migration 040, no frontend change)

**Run:** `supabase/clean-install/040_profiles_column_guard.sql` — paste the whole file into the SQL Editor and run it once (after 039; safe to re-run). Then re-run `supabase/verification/069_migration_state.sql`: the four new `040` rows must be PASS.

**What it does.** Adds a trigger `profiles_column_guard` on `public.profiles`. For a browser session (`authenticated`/`anon`) it rejects any change to `role`, `is_active`, `email`, `manager_id`, `team_id` unless the caller is an **Admin of the active company** (memberships, via `current_org_role()`) and the target is a member of that company or has no membership yet. It also rejects inserting a profile whose role is not `Employee`. Unchanged columns are ignored, so name/phone/department/avatar saves and `upsertProfile()` are unaffected. Statements run by SECURITY DEFINER functions (`sync_profile_role_from_membership`, `handle_new_user`, `accept_invitation_on_signup`), the SQL Editor, `service_role` and Auth are skipped. No policy was changed; no frontend file was changed.

**Known consequences.**
- An Admin of company B can no longer change the role/active/manager of a person who belongs only to company A (intended).
- `createWorkspaceUser` patches the new user's role right after `signUp`. If sign-up replaces the admin's session in the browser (dashboard "Confirm email" off), that patch now runs as the new user and is refused: the user stays Employee until an Admin sets the role on the Members page (audit item FE-14, not part of this step).
- An Admin by `profiles.role` who is not Admin by membership in the active company loses these edits until the membership role matches (per-org roles step).
- `profiles.name` is still self-editable (policies still match on it; separate step).

**How to test (after running 040).**
1. Sign in as a normal Employee. In the browser console on the app: `await supabase.from('profiles').update({ role: 'Admin' }).eq('id', '<your id>')` (or use the REST API with your token) → expect an error, code `42501`, "not allowed to change role". Reload: still Employee. Also try `is_active:false`, `email`, `manager_id` → same error.
2. As the same Employee, change your own name/phone on the Settings/profile page → saves normally.
3. Sign in as an Admin. Members page → change another member's role, manager, active flag → saves; the person's role changes after reload.
4. Admin in ACE Advisory (switcher) → change a member who is only in Accord → refused with a clear error; a member of ACE → works.
5. Company switch Accord ↔ ACE still works and the Members list stays correct (the guard never touches `user_org_selection`).
6. In the SQL Editor (runs as postgres): `update public.profiles set role = role where false;` and an actual role change both work (editor is exempt).
7. A membership role change for an Accord member (SQL or accept_invitation) still mirrors into `profiles.role` (the sync trigger is exempt).

Local verification: the migration was applied twice on a scratch PGlite database with stubbed org functions; 14 scenarios behaved as listed above (self-escalation blocked, own-profile saves, Admin edits, other-org targets, fresh sign-up, insert with role Admin, definer-function path). It was not run on the real database.

## 22. step 2 of AUDIT-2026-12 — roles come from the ACTIVE company's membership (migration 041 + frontend)

**Decision.** `memberships.role` of the company the user is acting in is the only role anything authorises with. `profiles.role` is kept **only as a legacy display copy**: the existing trigger `sync_profile_role_from_membership` (022) still mirrors the *Accord* membership into it; no policy, function or app check reads it any more (069: "no policy reads profiles.role"). Drop the column and that trigger in a later step.

**Run order (in the SQL Editor, paste the whole file each time)**
1. `supabase/verification/041_role_audit.sql` — read-only. **Fix by hand every `LOWER IN <company>` and `NO ACTIVE MEMBERSHIP` row for anyone who must keep admin rights** (the file header has the one-line `UPDATE public.memberships …`). `HIGHER IN <company>` rows are people who *gain* power there (e.g. ACE-only admins) — confirm they are intended. Re-run until clean.
2. `supabase/clean-install/041_roles_from_memberships.sql` (needs 022, 030 and 040). It changes no role and grants no role; it prints a NOTICE with the same people if you skipped step 1.
3. `supabase/verification/069_migration_state.sql` — the seven `041` rows (and the four `040` rows) must be PASS. The last 041 row ("still has at least that role") FAILs while someone from step 1 is unresolved.
4. Deploy the frontend. (Deploying it **before** 041 is harmless for reading but the Members page role change calls `set_member_role`, which exists only after 041.)

**What changed**
- *Database (041).* Policies that read `profiles.role` now read `current_org_role()`: leads / tasks / meetings / opportunities / activities (SELECT), company_settings (INSERT, UPDATE), profiles "Admins can update any profile" (Admin of the active company, only for someone in that company or with no membership yet). New `profile_manageable_by_org_admin(uuid)` (SECURITY DEFINER) — it also fixes a flaw in 040 (its inline "no membership anywhere" test ran under RLS and could not see other companies' memberships). The 040 guard is replaced: a browser session can no longer change `profiles.role` at all. New Admin-only RPC `set_member_role(user, role)`: Admin of the active company, target must be an active member, five valid roles, refuses to demote the last active Admin.
- *Frontend.* `authStore.user.role` — which every permission helper, `ProtectedRoute`, Sidebar and Navbar already read — is now the active-company membership role: set at sign-in from `my_organizations()` (`authService.fetchProfile` → `buildUser`; unknown → `Employee`, fail closed; `user_metadata.role` is no longer trusted), kept in sync by `useActiveRoleSync()` (mounted in `AppLayout`; follows switches, role changes, accepted invitations) and set explicitly inside the company switch **before** the caches are cleared. Members page / team lists: each person's role is the membership role in the active company (`orgMembersService.getActiveOrgRoles` + `lib/orgMembersFilter.scopeToOrg`); changing a role calls `set_member_role` (`userManagementService.updateUserRole`). Invitations are unchanged (they already store the role on `org_invitations` → membership). The unused `createWorkspaceUser` no longer sets a role.

**Known gaps (not part of this step)**
- AGM can still change `memberships` directly through the "Org admins manage membership" policy and mint Admin (audit A-06); `set_member_role` is Admin-only but that policy is untouched.
- Many policies still match people by **name** (`profiles.name`) — separate step.
- `analyticsService` still reads `profiles.role` for a *display* badge on the top-performers list; it decides nothing.
- Changing your **own** role on the Members page updates the sidebar after the next company-list refresh (≤ 60 s or window focus); the database applies it immediately.
- 040 for anyone who ran it before 041: its guard is replaced by 041; nothing to undo.

**Manual tests (after steps 1–4)**
1. *Admin in both companies:* sign in; sidebar shows Modules / Members / Settings in Accord; switch to ACE → still there; Members lists only ACE people with their ACE roles; edit company settings in each.
2. *Admin in Accord, Employee in ACE* (make one with: `UPDATE public.memberships SET role='Employee'` for ACE): in Accord → admin links visible, sees all leads, can edit company settings. Switch to ACE → admin links vanish immediately (no reload), `/modules` and `/users` URLs bounce to the dashboard, leads list shows only own/assigned rows, company-settings save is refused. Switch back → admin again.
3. *ACE-only Admin* (profiles.role Employee): in ACE they see everything and can manage Members/Modules.
4. *Employee:* no admin links; only own records; the console command `supabase.rpc('set_member_role',{p_user_id:'<self>',p_role:'Admin'})` → "Only an Admin of the active company can change roles."; `supabase.from('profiles').update({role:'Admin'})…` → "profiles.role is read-only".
5. *Members page (Admin):* change a member's role → saved, badge updates, after reload still the new role; try demoting the only Admin → "must keep at least one active Admin"; try changing a person who is only in the other company → not listed.
6. *Invitations:* invite someone as Manager in ACE, sign up with that address, switch to ACE → role Manager; accept an invitation for an existing account → role comes from the invitation, nothing to do with profiles.role.
7. *Company switcher:* after each switch the role badge in the Navbar menu matches the company's role; a failed refresh falls back to the old behaviour (sign out/in).
8. *Lock-out check:* with 041 applied, every Admin from `041_role_audit.sql` step 1 can still open Members and Settings.

Verified locally (not on the real database): 041 (and 040) applied twice on a scratch PGlite database with stubbed org functions and old-style policies; 17 scenarios pass (dual-company Admin/Employee data visibility, ACE-only Admin, company-settings write, `set_member_role` rules incl. last-Admin, profile guard, own-name saves) and the new 069 checks pass. `npm run build` passes; ESLint `no-undef` / `jsx-no-undef` / `rules-of-hooks`: 0 errors.

## 23. step085 — Clients open as a full page (UI only; no migration, no SQL)

**What it is.** Clicking a client (row, "Open" action) goes to `/clients/:id`, the same master-detail page the Leads have: left rail (280px, collapsible, hidden below `lg`), compact header, tinted **Details** card (only fields that have a value), History table with the single **Add activity** dialog, and the **Next follow-up** line. The side panel is gone (`ClientDetailPanel.jsx` and the old `ClientRecordContent.jsx` were deleted; nothing else imported them). `ClientsPage` still forwards `openDetail(id)` to the page, and restores the table's scroll position on Back; filters/sort live in `clientsStore`, so Back keeps them. Keys: Up/Down or J/K = previous/next client (the table's order), Esc = back to the table.

**Shared with the lead page (leads behave as before)** — `components/records/RecordRail.jsx` (LeadRail is now a thin wrapper, same labels/keys), `components/records/DetailsCard.jsx` (LeadInfoBlock now uses it; `Pair` / `ClampedRow` are exported from it), `LeadHistory` (new optional props `recordId`, `relatedType`, `noun`, `canAdd`; defaults = lead), `useRecordActivityActions` in `hooks/useLeadActivity.js` (`useLeadActivityActions` calls it with the lead's names), `NextFollowUpLine`, `AddActivityDialog`, `useLeadPageKeys`. New: `lib/clientDetails.js` (pure: which client fields show, as what text), `ClientInfoBlock`, `ClientRail`, `useClientTasks` / `useClientMeetings`. Contacts, Opportunities, Leads pages, the Clients table / search / filters / import / export / form are unchanged.

**What can be linked to a client today (investigated; no schema change).**
| Thing | Works? | Why |
|---|---|---|
| Tasks / follow-ups | yes | `tasks.related_type` is free text → `'Client'`; `related_id` is only checked to be a UUID (025) |
| Meetings (rows) | yes | same, `meetings.related_type = 'Client'`; none are created from this page (the Meeting entry in Add activity logs an entry, like on leads) |
| Files | yes | `attachments.related_type` is free text → `'client'` |
| Activity entries (note/call/meeting/email/visit, follow-up done/rescheduled) | **written yes, read back only by Admin/AGM** | `activities.entity_type` is free text, but the SELECT policy (013) has no `'client'` branch, so Manager/Executive/Employee cannot see those rows. The **Add activity button is therefore shown to Admin/AGM only** (`useIsSuperUser`); everyone else still sees tasks, meetings and files. Lifting this needs an RLS change (a `'client'` branch in "Activities SELECT — entity-scoped history", e.g. visible when the client is visible) — **not done here (RLS is out of scope); tell me when you want that migration.** |
| Sent e-mails | no | `email_messages.related_type` CHECK allows lead / contact / opportunity only. No Email button on clients; the Emails tab lists "Email" entries logged through Add activity |

**Details card.** Groups in order, each only if it has a value: Overview (Headcount, Monthly amount from `clientPricing.monthlyAmount` with its source, Status, Payment status), Pricing (Model, Rate per employee, Fixed fee, Employees covered, Monthly override, One-time cost; Currency only when any pricing value exists), Account (Group, Team lead — the client's `assignee`, there is no separate field), Onboarding (Visit, Signing ceremony, Signing date, Registered PF/GF, Fund management — a stored "No" counts as a value; unset does not). Then Modules chips (archived/unknown ones dashed, as on leads) and Notes (3 lines + Show more). 0, blank, `[]`, null are "no value". A client with only a name renders only the header and the History empty state. Collapsed state: `localStorage accord.clientInfo.collapsed`; rail: `accord.clientRail.collapsed`. The old "Links", "System" groups and the contact/opportunity links are not on the card; the originating lead appears as an "Original lead" button in the header when `leadId` exists.

**Tests run:** `npm run build` passes; ESLint `no-undef` / `react/jsx-no-undef` / `react-hooks/rules-of-hooks`: 0 errors. Node tests for the pure logic (field filtering incl. zero/blank/empty array, per-employee / fixed / override monthly display, currency rule, subtitle, next-follow-up selection incl. overdue and undated). A server-render smoke test of ClientInfoBlock (full and name-only), LeadInfoBlock, ClientRail and LeadRail. **Not verified in a browser** (layout at the three display sizes, sidebar collapsed/expanded, ACE amber line, scroll restore, keys).

**Manual tests**
1. Clients table → click a row → lands on `/clients/<id>`; the rail shows the table's order; the selected client is highlighted and in view. Also the row "Open" action. Browser Back → same filters, sort and scroll position as before.
2. Rail: search narrows the rail only (the table is unchanged); "New" opens the client form; Prev/Next; collapse to the strip and back (remembered). ArrowUp/ArrowDown and K/J move between clients, Esc returns to the table; typing in the rail search or a dialog does not trigger them.
3. A client with every field filled vs one with only a name (the name-only page shows header + History empty state, no empty card, no dashes).
4. Per-employee client (rate × headcount shown with "rate × headcount") and fixed-fee client (fixed fee shown, over-covered headcount not flagged here); a manual monthly override shows "manual override".
5. As Admin/AGM: Add activity of each type (Note, Call, Meeting, Email, Visit) with a date, outcome, a next follow-up and a file; rows appear at once and survive a reload; the follow-up appears as the Next follow-up line and on the Tasks page linked to the client. As Manager/Employee: no Add activity button; tasks/files still show.
6. Follow-up Done and Reschedule (overdue shown red and with the word "Overdue"); Edit a task row (the task modal opens on this page); delete a task/meeting row.
7. Header: Edit opens the client form on the page; Delete (only if permitted) goes to the next client; "Original lead" for a client converted from a lead.
8. Compact / Default / Large display sizes, sidebar expanded and collapsed, laptop width with the rail visible and collapsed; no overlap, one scroll container.
9. Switch to ACE Advisory: amber line, only ACE clients in the rail; Details/History work.
10. Leads page and a lead record, Contacts, Opportunities: unchanged (rail, Details card, History, Add activity on leads still behave as before).

## 24. step086 — Client form is one compact page

UI only. No SQL, no schema, no RLS/auth/permission change.

**What changed**
- `src/components/clients/ClientFormModal.jsx` rewritten: one scrolling modal (size `lg`, same as the lead form), used for Create and Edit. No stepper, no Continue/Back.
- Order: Client name (autofocus) · Status + Signing ceremony (Yes/No) · Modules + Headcount · Pricing · "More details (optional)" (closed by default).
- More details holds everything else the wizard had: Client group, Payment status, Team lead, Visit, Signing date, Fund management, Registered PF, Registered GF, Contact, Opportunity, Notes.
- NEW `src/lib/clientForm.js` (pure): signing-ceremony mapping, number typing/parsing.
- `LeadFormModal.jsx`: `ModulePicker` is now exported (and takes an optional `id`); the lead form is otherwise unchanged. The client form reuses it.
- `ui/Stepper.jsx` is NOT removed: Contact, Opportunity, Task and User forms still import it. Removed only the Stepper/StepHeading use in the client form (the four step panels lived inside that one file).

**Signing ceremony mapping** (column is free text; only value in the code/schema is "Done")
- Yes → `Done` · No → `Not done` · cleared → null.
- Stored `done`/`yes` (any case) shows as Yes; `not done`/`no` shows as No. Anything else is shown read-only with a Clear link and is left untouched until cleared.
- "Not done" is my choice: nothing in the table, importer or schema defined a not-done value.

**Behaviour**
- Nothing required. Blank name → hint "Add a name so you can find this client later." and the save still goes ahead.
- Numbers: digits and commas (amounts also one dot), no minus; blank → null, never 0; an entered 0 stays 0. Headcount / employees covered are whole numbers.
- Pricing: Model switch (unset by default; click active to clear). Per employee → rate; Fixed → fixed fee + employees covered. "Monthly amount" line only when `monthlyAmount()` can compute it, plus the over-coverage hint. "Override monthly amount" link reveals the override (auto-open when one exists); OTC always below it. Currency field only when an existing client has something other than BDT.
- Values hidden by the model switch are not cleared (a stored fixed fee survives flipping to Per employee).
- Enter in an input does nothing; Ctrl/Cmd+Enter saves; Esc/X/backdrop/Cancel ask "Discard your changes?" only if changed. Save button disabled while saving, a ref blocks double submit, failure shows in the red banner.
- Convert-from-lead / "To client": that button creates the client directly (`convertLeadToClient`) and opens it; there is no form step to prefill, so it is unchanged. Edit from the client page opens this same form.

**Tests:** `node` test of the pure helpers passes (mapping, typing, parsing, 300×50 = 15,000, 40,000 covering 50 with headcount 60 flags over-coverage). Build passes; ESLint (no-undef, jsx-no-undef, rules-of-hooks) 0 errors.

**Manual tests**
1. New client with only a name → created; client opens with only a name.
2. New client, blank name → hint appears, client is still created.
3. Modules + headcount 50 + Per employee 300 → "Monthly amount: ৳15,000 · 300 / employee".
4. Fixed 40,000 covering 50, headcount 60 → ৳40,000 and the over-coverage hint; saves.
5. Override link → type 12,000 → preview says manual override; OTC saves.
6. Signing ceremony: Yes saves `Done`; No saves `Not done`; click the active one again clears it (table/detail show nothing).
7. Edit an imported client: ceremony "Done" shows Yes; an odd value shows read-only with Clear; open More details and confirm group, payment, team lead, visit, dates, PF/GF, fund, contact/opportunity, notes are all intact; Save without changes leaves them as is.
8. Enter in the name field does not submit; Ctrl+Enter does; Esc after typing asks to discard, Esc on a pristine form closes.
9. Typing letters or "-" in number boxes is ignored; "1,500" accepted.
10. Convert a lead ("To client") still works; the new client opens and Edit shows the new form.
11. Compact / Default / Large display sizes; one column on a narrow window.
12. Repeat create + edit in Accord and ACE Advisory.
13. Import, table, filters, Export still work.

## 25. step087 — Prospects (categorised prospect lists, linked to Leads and Clients)

**Run order (Supabase SQL editor, in this order; each is one idempotent transaction):**
1. `supabase/clean-install/042_prospects.sql` — `normalize_company_name()`, `prospect_categories`, `prospects`, RLS, seeds the six categories for every company and for new companies.
2. `supabase/clean-install/043_prospect_functions.sql` — `prospects_with_status(...)`, `prospect_category_usage()`, `prospect_name_check(text)`.
3. `supabase/verification/069_migration_state.sql` — new 042/043 checks (all must PASS).
(041 and its `041_role_audit.sql` pre-run report must already be done; 042 only needs 022/022a/030/032.)
Deploy the frontend after 042 + 043, otherwise the Prospects page shows "Could not load prospects".

**What Contacts is (investigated, unchanged):** `/contacts` page = `ViewHeader` toolbar + `DataTable` + detail panel; whole list loaded client-side via React Query (`useContacts`) and filtered in a Zustand store; `contacts` RLS is "any authenticated member" for SELECT/INSERT/UPDATE/DELETE, no owner column; route open to every role; sidebar + command menu + global search entries; Import/Export are CSV via `ImportModal`/`exportService`. Prospects reuses `ViewHeader`, `Modal`, `FormKit`, the DataTable look and its `RowActionsMenu` (exported, and now supports `disabled`/`title` on an action — Contacts unaffected), `useFocusTrap`, `sanitizeNumberInput`. It cannot reuse `DataTable` itself because that is client-side with no inline expand or server paging.

**Leads / Clients facts used:** lead company = `leads.company`, contact person = `leads.name`; client name = `clients.name`; Clients table is keyed by `clients.id`. Conversion uses the existing `insertLead` + `ownershipStamp` (see decision below).

**Database**
- `prospect_categories` (like `org_modules`): everyone in the company reads, Admin writes; unique `(org_id, lower(name))`.
- `prospects`: `category_id` is NOT NULL (RESTRICT delete), `company_name` NOT NULL, everything else optional, blanks null, `headcount >= 0`, `lead_id`/`client_id` ON DELETE SET NULL, `name_key` maintained by trigger (never trusted from the client), unique `(org_id, category_id, name_key)`, indexes on `(org_id, category_id)`, `(org_id, name_key)`, `(org_id, created_at)`, trigram or `lower(company_name)` for search. A trigger refuses a category/lead/client from another company.
- **RLS matched to Contacts:** SELECT, INSERT, UPDATE = any org member (what "Contacts … — authenticated" allows); DELETE = **Admin only** (Contacts lets every member delete and has no creator column, so I took your "otherwise Admin only"). All policies use `current_org_role()` / `is_org_member()`; none reads `profiles.role` or `auth.role()`; no name matching. No other table's policy is touched.
- **Normalisation** (one SQL function, one JS helper `src/lib/companyName.js`): NFC, lower-case, `&` → "and", delete `. ' ’ ‘`, other punctuation → space, collapse spaces, drop TRAILING `ltd limited plc pvt private inc co company bd bangladesh` (repeatedly, only after a space, never a name that is only that word), fall back to the trimmed lower-case input if nothing is left. Bangla/Unicode text is kept as is (no case; no Bangla suffix words are stripped).
- `prospects_with_status()`: SECURITY INVOKER. Status = client (client_id set, or a client's normalised name equals `name_key`) else lead (lead_id set or a lead matches) else prospect; returns matched ids and `linked`/`name`. Client/lead names are normalised once per call and hash-joined (no per-row lookups). **Caveat:** the lead side follows the caller's own lead visibility (leads SELECT is role-scoped), so a Manager/Employee only sees "Lead by name" for leads they can see; an explicit `lead_id` always counts. The convert action refuses on the same status, and the unique rule cannot stop two people each creating a lead for a company the other can't see.
- **Convert to lead is done in the frontend, not SQL (decision).** The app's lead rules — owner/created-by stamp, derived value, activity log — live in `leadsService`/the leads store; an INSERT from SQL would bypass them. Flow: re-read the prospect → refuse if already lead/client → `insertLead` (company, contact name or company, phone, designation, headcount, comment → notes, source "Other" with the category name as source detail, priority Medium, you as assignee, value 0) → set `prospects.lead_id` → if linking fails the new lead is deleted again → activity entry "From prospect list: <category>". There is no `convert_prospect_to_lead` SQL function.
- No schema change to leads/clients; no index added to them either (an index on the normalised name cannot be used through their RLS).

**Frontend** (new): `src/pages/ProspectsPage.jsx`, `src/components/prospects/*` (toolbar, table, pagination, form, convert dialog, link picker, categories modal, import modal, category filter), `src/hooks/useProspects.js` (keys carry org id + filters + page), `src/services/prospectsService.js`, `src/stores/prospectsStore.js` (reset on company switch via `WORKSPACE_STORES`), `src/lib/{companyName,prospectsData,prospectImport,downloadCsv}.js`. Wired: route `/prospects`, sidebar item after Contacts (Workspace), command menu ("Prospects", "New prospect", search results), global search entity. Not added to Dashboard, Analytics, default-module list or anywhere else. Leads/Clients/Contacts pages unchanged.
- Page: server-side search (debounced, company/comment/contact name/phone), Category multi-select, Status select, 50 per page with page buttons and total, server-side sort (Company, Comment, Status). Row: Company (click = Edit dialog) + category chip, comment (one line, full text on hover), Status badge (Lead/Client link to the record; tooltip says "matched by company name" when not an explicit link), chevron to expand Contact name / Contact no / Designation / Headcount (or "No contact details yet. Add details"), actions: Convert to lead (disabled with reason when lead/client), Edit, Link to client…/lead…, Unlink, Delete (Admin).
- New/Edit dialog: Company (required), Category (required — the table needs it; preselected when exactly one category filter is active, otherwise you choose), Comment, collapsed More details. Inline "Already a client" / "Already a lead" (still saveable); same-category duplicate → "That company is already in this category."
- Bulk: select rows → "Convert N to leads" with a confirmation listing how many convert and how many are skipped. Manage categories (Admin): counts, add, rename, archive/restore, reorder (switch the list to "All"), delete only when empty.
- Import (Manager and above, like Contacts): Company required; Category, Comment, Contact Name, Phone, Designation, Headcount; headers case/space tolerant; BOM; quoted commas/newlines. Validate step: ready / skipped (with reasons) / headcounts left blank / unknown categories (per category: create it [Admin only] or put in an existing one); no Category column → pick one category; rows with a blank category go to a chosen category. Duplicates by normalised name in a category (file or database) are skipped, never overwritten. 500 rows per chunk with progress; a failing chunk stops and lists the rows not saved; re-running the same file is safe (database unique rule, `ON CONFLICT DO NOTHING`). Cells starting `= + - @` are stored as typed and prefixed with `'` in Export (and un-prefixed on import, so a round trip returns the original).
- Export CSV: the current filtered result, all pages (1000 per request), same columns as the import.

**"From prospect list: <category>" note on the lead:** not added — the new lead carries source "Other" with the category as source detail, which the lead already shows as "Other: <category>"; a manual "Other" lead is indistinguishable, so I added nothing to the lead UI.

**Tested**
- PGlite (a real Postgres in WebAssembly, stubbed Supabase helpers) on 042 + 043 applied twice: seeding for existing and new organisations; both companies separate; Employee cannot add categories or delete prospects, Admin can; case-insensitive duplicate category refused; same company twice in a category refused, in another category allowed; negative headcount, blank name, forged org_id and a category from another company refused; the status function with matched/unmatched names, client/lead by name and linked, a lead hidden from an Employee, link to another company's client refused; search, wildcard escaping, category/status filters, sort, total count; category delete refused while it has prospects; the new 069 checks all PASS; JS and SQL normalisation agree on 35 tricky names (Ltd./Limited, (Pvt.), &, extra spaces, tabs/NBSP, Bangla, combining accents); 3,000 prospects × 2,000 leads × 2,000 clients page query about 0.8 s inside PGlite (a WebAssembly build, far slower than real Postgres).
- Node tests: normalisation, CSV parsing (BOM, quoted commas/newlines, header aliases), headcount parsing, category matching, import plan (unknown categories, create/redirect, blank category, duplicates in file/database, same company in different categories), formula guard and export→import round trip, convert rules, pagination windows, plus a server-render smoke test of the table. `npm run build` passes; the undefined-identifier ESLint check reports 0 problems in the new/changed files (two existing unused-variable errors in `authStore.js` and `permissions.js` are not from this step).
- **Not tested:** anything against your real Supabase (nothing was run there), the browser UI (layout at Compact/Default/Large, sidebar states, the amber ACE line, focus trap, keyboard use), the convert flow against a real database (the lead insert and link), the CSV import through PostgREST upsert (`on_conflict=org_id,category_id,name_key`), pg_trgm availability (falls back to a `lower()` index with a NOTICE), the 5,000-row speed on a real project.

**Manual tests**
1. Run 042, 043, 069 → all PASS. Open Prospects in Accord and in ACE Advisory: six categories each, empty lists.
2. Add a prospect (name + category only); add another with comment and More details.
3. Category chips show on rows; archived category (after step 12) still shows on its prospects.
4. Chevron "See more": values appear; a row without details shows "No contact details yet" and the Add details link opens the form with More details open.
5. Import a ~5,000-row CSV: search, Category (multi), Status filters, sort, page 2…last; total count and speed feel instant.
6. Add a company whose name equals an existing client (try "Ltd" vs "Limited"): the dialog says "Already a client"; after saving the row shows a green Client badge linking to the client, tooltip "matched by company name".
7. Same with an existing lead (as Admin): blue Lead badge with link. As an Employee, a lead you cannot see does not show (documented caveat).
8. Convert one prospect: confirm dialog → lead appears (source Other: category, you as assignee), row turns Lead; Convert is disabled on Lead/Client rows with a tooltip. Select several incl. a client row → "Convert N to leads", dialog lists skipped.
9. Link to client… for a prospect with a different name: pick client → Client badge ("linked"); Unlink reverts. Same for lead.
10. Edit via clicking the company; duplicate in the same category shows the plain-words error; Esc with changes asks to discard; Ctrl+Enter saves; Enter in a field does not.
11. Delete: only Admin sees Delete; non-admin cannot delete.
12. Manage categories (Admin only button): add, rename, archive (disappears from pickers/filter), restore, reorder in "All", delete refused while it has prospects, allowed when empty.
13. Import a file with an unknown category: choose "create" (Admin) for one and "put in <existing>" for another; blank-category rows go to the chosen one; bad headcounts reported and left blank; re-import the same file: everything skipped, no duplicates.
14. Export CSV with a filter on: only that result, all pages; open in Excel — a company starting with "=" is shown with a leading apostrophe; re-import the export works.
15. Two companies are independent (switch with the company switcher; the list and categories change; no stale rows).
16. Global search / Ctrl+K: "Prospects" and "New prospect" commands; a prospect search result opens its edit dialog.
17. Compact / Default / Large display sizes, sidebar expanded and collapsed.

## 26. step089 — Prospects work like Leads and Clients: a prospect page with a comment history

**Supersedes parts of section 25:** the inline "See more" row and the Comment column are gone (the note lives on the page), the status word "Prospect" is now **Untouched** (the database value is still `prospect`), the multi-select Category dropdown became category tabs, and a search result opens the prospect **page** (no edit dialog). Everything else in section 25 (CSV import/export, convert, link, categories, DB design for 042/043) is unchanged.

### Run order (Supabase SQL editor, in this order, each once)
1. `supabase/clean-install/042_prospects.sql` and `043_prospect_functions.sql` — only if not already run.
2. **`supabase/clean-install/044_prospect_comments.sql`** (new) — creates `prospect_comments`, and **replaces** `prospects_with_status()` with the same function plus `comment_count`, `last_comment_at` and the sort key `activity`.
3. `supabase/verification/069_migration_state.sql` — the new `044` rows must all be PASS.
4. Deploy the frontend after 044. Before 044 the list still loads (the new columns are just absent: no counts) but comments cannot be read or saved.

**Do not re-run 043 after 044.** 043 recreates the old function and the list would lose its comment counts and the "Last activity" sort (the 069 row "prospects_with_status returns comment_count + last_comment_at" turns FAIL; re-running 044 fixes it). Nothing in 042/043 was edited.

### What 044 does
- `prospect_comments(id, org_id, prospect_id → prospects ON DELETE CASCADE, body 1–2000 chars trimmed, created_by → profiles ON DELETE SET NULL, created_at, updated_at)`; index `(prospect_id, created_at DESC)`.
- Tenant pattern of 042: `org_id DEFAULT current_org_id()`, `fill_org_id('created_by')`, RESTRICTIVE `prospect_comments_tenant_isolation`, PERMISSIVE policies with `current_org_role()` / `auth.uid()` (never `profiles.role`).
  - read + add: any member (the author is forced to be the signed-in user — nobody can post as someone else)
  - edit: the author only (body only; a trigger freezes prospect, company, author and created_at)
  - delete: the author, or an Admin for any comment
  - a comment on another company's prospect is refused by a trigger
- `prospects_with_status()`: comment stats come from ONE grouped pass over the company's comments (no per-row queries). Paging, filters, status logic and every existing sort are unchanged. New sort `activity` = newest comment first, prospects with no comment after them, then by creation date.
- Deleting a prospect deletes its comments. Deleting a person's profile keeps their comments (author becomes "Former member").

### Frontend
- Route `/prospects/:id` → `src/pages/ProspectRecordPage.jsx` (declared after `/prospects`). Same layout as the client page: shared `RecordRail` (fed by the list's CURRENT page — same filters, same cache), fixed header, one scroll area; Details card on the left, Comments on the right. `j` / `k` / arrows step through the rail, `Esc` goes back.
- Header: company, category chip, status chip (Lead / Client chips link to that lead or client). Actions: Edit, Delete (Admin only, asks first), **Set follow-up**, primary **Convert to lead** (disabled with the reason shown when the company is already a lead or client).
- Details card (`ProspectDetails`): only filled fields — contact, designation, phone, headcount, and the note as "About" (links/emails clickable, no innerHTML; clamped to 3 lines with Show more). Nothing filled → no card.
- Comments (`ProspectComments`): one always-visible box ("Add a comment…", Post, Ctrl/Cmd+Enter), newest first, 20 per page + "Show more", avatar + name + relative time (exact date on hover), line breaks kept. Optimistic add: it appears at once and is taken back (text returns to the box, error shown) if the save fails. Author edits in place; author or Admin deletes, with a confirmation. "No comments yet." when empty.
- **Set follow-up**: tasks can already point at any record (`tasks.related_type` / `related_id`, migration 025), so this was built. It opens the existing Add activity dialog and writes **only a task** (type Follow-up or Call, related to the prospect, assigned to you). It does not write an activity row: activity SELECT (013) has no prospect branch, so non-admins could not read it back. A date is required. The follow-up shows on the Tasks page with the type "Prospect".
- List (`/prospects`): whole row opens the page; company name is a real link (focus, Enter, middle-click). Columns: Company (contact muted under it, only if present), Category, Status, Comments (count only above zero), Last activity (relative; if there are no comments yet, the created time in muted text with "Added …" on hover). Row menu: Open, Convert, Edit, Link/Unlink, Delete (Admin). Category tabs with counts (company totals, so they do not move while searching), Status filter (All / Untouched / Lead / Client), Search (company, contact, phone — and the note text, as before), Sort (Last activity / Company A–Z / Newest). One **Add prospect** button; after saving you stay on the list and the new row (if it is on this page) is highlighted for about 2 seconds.
- Remembered: category, status and sort per company (`localStorage`, in try/catch). Search text and page are remembered while the app is open. Back to the list keeps filters, search, sort, page **and scroll position**.
- Removed: `CategoryFilter.jsx` (the dropdown). New: `StatusChip`, `CategoryTabs`, `ProspectRail`, `ProspectDetails`, `ProspectComments`, `LinkedText`, `lib/relativeTime.js`, `lib/linkify.js`, `lib/prospectView.js`.
- CSV import is unchanged. A long imported Comment shows on the page's About row, clamped with Show more.

### Not on the prospect page (deliberate)
Link to client / lead and Unlink stay in the list's row menu (they are rare); the page shows the link through the status chip. Stepping past the last row of a 50-row page goes through the list's pager, not the rail.

### Tested
- `044` on a scratch Postgres (PGlite, Supabase helpers stubbed), 042 + 043 once and 044 **twice**: two companies; RLS (read/add by members, ACE member and Admin-in-ACE see none of Accord's comments, forged `org_id`, forged author, other company's prospect all refused); author-only edit, Admin cannot edit others', non-author/non-member cannot delete, Admin can; cannot move a comment to another prospect / company / author; blank and 2001-char refused, 2000 ok; counts and `last_comment_at` correct and not mixed across companies; `activity` sort both ways; all older sorts, paging, `p_ids`, status and search unchanged; cascade on prospect delete; profile deletion keeps the comment; the new 069 rows all PASS, FAIL when 043 is re-run after 044, PASS again after re-running 044. Testing found and fixed one bug (the "frozen author" trigger blocked the profile-delete SET NULL).
- Node: relative time, link splitting (including `javascript:` / `<script>` / very long input), remembered-view parsing (corrupt, stale, blocked storage), status mapping, `toProspect` with and without the new columns. Server-render smoke of the table, details card and tabs.
- `npm run build` passes; undefined-identifier lint is clean on every changed file.

### NOT tested
Real Supabase and PostgREST (the `author:profiles!created_by(name, avatar_url)` embed needs the `created_by → profiles` foreign key from 044 and read access to profiles — if names show as "Former member" for everyone, check that); the browser (focus order, optimistic add/rollback, Ctrl+Enter, scroll restore, the three display sizes, collapsed sidebar); the follow-up task flow; speed with thousands of prospects and comments on a real project.

### Manual tests
1. Run 044, then 069: all `044` rows PASS. Open **Prospects**.
2. Click anywhere on a row → the prospect page opens. Tab to a company name and press Enter → opens; middle-click → new tab.
3. Details card shows only filled fields; a prospect with only a name shows no card. A long imported note is clamped, Show more / Show less work, a URL and an email in it are clickable.
4. Post a comment (button, then Ctrl/Cmd+Enter): it appears at once at the top. Turn the network off and post: the comment disappears, the text returns to the box with an error.
5. Edit your own comment (pencil → Save / Cancel); "edited" appears. Delete your own (asks first).
6. Sign in as an Admin: delete someone else's comment (works). Sign in as a non-admin: no pencil or trash on someone else's comment; a non-Admin who is not the author cannot delete it.
7. Post 25 comments: 20 show, Show more loads the rest. Empty prospect: "No comments yet."
8. Back on the list: Comments column shows the count only for prospects with comments; Last activity shows "just now / 3h ago"; hover shows the exact time. Sort by Last activity: commented prospects first, newest comment on top.
9. A prospect whose company is already a client or lead shows a Client / Lead chip; clicking it opens that client or lead. Convert is disabled with the reason. On an untouched prospect, Convert to lead from the page: the chip becomes Lead and links to the new lead.
10. Set filters (category tab, Status = Untouched, Sort = Company A–Z, page 2, scroll down), open a prospect, press the back arrow: the same filters, page and scroll position return. Reload the browser: category, status and sort are remembered (search and page are not).
11. Untouched + Company A–Z, next 50 via the pager; open one, `j` / `k` step through the rail, back returns to the same spot.
12. Add prospect (category tab active → preselected): the dialog closes, you stay on the list, the new row is highlighted briefly. Empty company: calm "No prospects yet"; filter with no result: "Nothing matches" + Clear filters.
13. Set follow-up on a prospect: pick a date, Save; the task is on the Tasks page, related "Prospect". Without a date: an error asks for one.
14. Switch company: comments, counts and categories change; nothing from the other company shows, even for the same company name.
15. Delete a prospect as Admin (asks first): back on the list; its comments are gone. A non-admin sees no Delete.
16. Compact / Default / Large display sizes, sidebar expanded and collapsed (the rail collapses with the chevron; below the `lg` width it is hidden and the back arrow is used).

## 27. step090 — bugs and wrong numbers (Members, Analytics, Last activity, initials)

### Run order (Supabase SQL editor)
Step 090 and step 092 share ONE migration: `supabase/clean-install/045_prospect_attention.sql` (run after 042, 043, 044; then `069_migration_state.sql`, the two new `045` rows must PASS). Details are in section 29. **Never re-run 043 or 044 after 045** — each puts an older `prospects_with_status()` back; 045 can simply be run again to fix it (the 069 row says so).

### A1 Members shows "0 / No users found"
- **Cause, in 3 lines:** the RLS is fine (members of a company can read `profiles` and the `memberships` roster; nothing needs changing). The list was built from `useWorkspaceUsers`, which used `placeholderData: []` — so while loading (and after a company switch) the page printed "Members · 0 / No users found" as if it had finished; and `scopeToOrg` dropped every person when the company roster came back empty.
- **Fix (frontend only):** no placeholder (a real skeleton shows while loading); the signed-in person is always in the list (`scopeToOrg(rows, roles, selfId)`, `getSelfId()` from the local session); "Nothing matches these filters" vs "No members yet." One word everywhere: "Members" (nav, title, "Add member", "Edit member", error text; the URL stays `/users`).
- **Could not reproduce against your database.** If it still shows 0 after this, send the browser console / Network response of `memberships?org_id=eq.…` — that would point at data (e.g. no active membership row), not code.

### A2 Analytics
- Stage is disabled, so every stage-based number is gone: the Lead Pipeline Funnel (replaced by a plain **Leads by priority** list), "Conversion", "Active leads" (now just "Leads" — a count of leads created in the range), and the Won/Lost bars in the Leads tab ("New leads" only).
- **Pipeline value** now comes from the derived lead value (`lib/leadValue.js`: OTC + 12 × MMC, or OTC + AMC; legacy leads keep their stored value only when they have no pricing), via `lib/analyticsMath.js`. Next to it: **Leads · OTC** and **Leads · recurring/yr** (12 × MMC + AMC) so a mix is never hidden in one number. One currency (BDT) — leads carry no currency field.
- **"Lead Status" does not exist in this app** (Active / Paused / Onboarded / Unlikely / Cancelled are not lead fields; Active/Paused/Closed/Lost are *client* statuses). I did not invent one. If you want a real lead status, that needs a new column and a form field — a separate step.
- Kept (computed correctly from the Opportunities module): Total revenue, Deals won, Avg deal size, revenue chart, task completion, meetings held.

### A3 Prospect "Last activity"
The table fell back to the created/import time ("25m ago"). It now shows only a real comment or linked follow-up time, otherwise "—". The `activity` sort keeps never-touched rows after touched ones in both directions (045 tested).

### A4 Initials
One helper `lib/initials.js`: letters and digits only, first two words ("Prime Bank (FMS)" → PB, "ACE" → AC, "(FMS) Ltd" → FL). Used by `Avatar` (leads, clients, prospects, rails) and `OrgMark` (sidebar fallback mark). The old Avatar rule (first + LAST word) is gone.

### Manual tests
1. /users as Admin: skeleton first, then your company's members; you are in the list; "Add member" button; empty search shows "Nothing matches these filters".
2. Analytics → Overview: no funnel, no "Conversion"; "Lead pipeline value" is non-zero when leads have OTC/MMC; OTC and recurring/yr tiles add up sensibly; "Leads by priority" lists counts.
3. Analytics → Leads: one "New leads" bar series, no Won/Lost.
4. Prospects: an imported, never-commented row shows "—" in Last activity; after a comment it shows "just now".
5. A lead named "Prime Bank (FMS)" shows "PB"; "ACE Advisory" shows "AA".

## 28. step091 — consistency pass (header, empty states, forms, dates, actions, shell)

### Run order
No SQL in this step.

### What changed
- **B1 header:** `lib/pageTitle.js` — the top bar always shows the section name ("Leads" on `/leads/abc`; Prospects, Clients, Modules, Members too).
- **B2 empty state:** one decision (`lib/emptyState.js`) rendered by `ui/ListEmpty.jsx` for Leads, Clients, Contacts, Meetings, Tasks, Opportunities (and Prospects, Modules, Members). Filters active → "Nothing matches these filters" + **Clear filters**. Truly empty → "No leads yet." + the main action (+ **Import** for managers where an import exists; it opens the page's own import dialog).
- **B3 form rule** (lead, client, prospect, task, contact, Add activity): required fields carry one red `*` (+ "required" for screen readers); the primary button is disabled until the required fields are valid and says why (tooltip and a short line left of the button); inline errors appear only after the field is touched. Client name is now required. Meeting and Opportunity forms were not in the list and are unchanged.
- **B4 toggles:** `SegmentedField` (Yes/No, Per employee/Fixed): the selected option is a raised white chip, focus ring, arrow keys move and select, "radio group" for screen readers; clicking the selected option again clears it. "Signing ceremony" → **Signing ceremony done** (form and client page).
- **B5 placeholders:** generic ("Company name", "Full name", "e.g. Head of HR", "name@example.com"); the Prospects search says "Search prospects". The placeholder colour is the existing `gray-400` token (the step070 contrast fix) — I did not make it lighter because that would fail contrast.
- **B6 truncation:** `Pair` value cells wrap instead of cutting (lead page Phone/Company, client page Group); rails let the company name use two lines; list cells keep one line with a tooltip (a long Source no longer makes a row taller). Phone numbers are click-to-copy with a small "Copied", and a separate small Call icon keeps `tel:`.
- **B7:** lead page: Delete and "Convert to opportunity" are in a "…" menu with words (confirmation kept); client page: Delete is there too. Every icon-only button found by a scan (28) got `aria-label`, plus the collapsed sidebar items, Search and Account menu.
- **B8:** "Add activity" appears once (page header); the history empty state no longer repeats the button (lead page too, same component).
- **B9 dates:** `ui/DateField` shows and parses the app format ("7 Dec 2026"; also 7/12/2026, Dec 7 2026, 2026-12-07 — always day-first), calendar button opens the browser picker; used in Add activity, follow-up, task, meeting, opportunity, client and timeline forms. Values stay ISO. The dialog height ceiling is now the viewport minus the gutter (was 85vh) and the footer is always visible; Add activity is a little tighter.
- **B10 money:** `lib/money.js` — ৳750, ৳1.5K, ৳300K, ৳2.35M (never rounds 1,500 to "2K"); MMC always "/mo", AMC always "/yr" as a small suffix. The Analytics formatter uses it too.
- **B11 Modules:** Description column hidden when no module has a description; empty state via the shared decision. Tabs/buttons already used the shared Segmented/ViewHeader/btn styles, so nothing else changed there.
- **B12:** "Skip to content" link (visible on focus) → `#main-content`.
- **B13:** the sidebar nav no longer hides its scrollbar (the app's thin quiet scrollbar shows), so Modules and Settings are reachable when collapsed. Logo mark untouched.
- **B14:** while the membership check runs, the shell (sidebar + header) is drawn with a content skeleton. Before sign-in is confirmed `ProtectedRoute` still shows its spinner (the shell needs to know who you are).

### Manual tests
1. Open `/leads/<id>`, `/prospects/<id>`, `/clients/<id>`, `/modules`: the header says Leads / Prospects / Clients / Modules.
2. Search "zzzz" on each list: "Nothing matches these filters" + Clear filters works. An empty module (or a new company): "No … yet." + the action (+ Import as manager).
3. New lead: the button is disabled with "Name is required · Company is required"; type a name, leave the field: no error; clear it and leave: the error shows. Same for contact (per step), task, prospect, client (name now required).
4. New client: click Yes/No — the choice is clearly highlighted; Tab to it, use Left/Right; click again to clear.
5. Add activity: the date reads "7 Dec 2026"; type "8/12/2026" → "8 Dec 2026"; type "abc" → red hint; at a ~630 px tall window the footer buttons stay visible and Attach files is reachable.
6. Lead page: Phone click copies and shows "Copied"; a long Company wraps; "…" menu has "Convert to opportunity" and "Delete lead".
7. Leads table: 1,500 → ৳1.5K; MMC shows "/mo", AMC "/yr"; a long "Other: …" source stays on one line with a tooltip.
8. Tab key from page top: "Skip to content" appears. Collapse the sidebar on a short window: scroll reaches Modules/Settings. Hover collapsed icons: tooltips.
9. Reload on any page: shell with skeleton, then the page.

## 29. step092 — Prospects list: needs attention, contact line, page size, next untouched (migration 045)

### Run order (Supabase SQL editor)
1. `042`, `043`, `044` — only if not already run.
2. **`supabase/clean-install/045_prospect_attention.sql`** (new; transactional, safe to re-run).
3. `supabase/verification/069_migration_state.sql` — the two `045` rows must PASS.
4. Deploy the frontend after 045. Before 045 the list still works (no follow-up awareness, "Needs attention" falls back to company order).
**Never re-run 043 or 044 after 045.** Nothing in 042 / 043 / 044 was edited.

### What 045 does
- `prospect_task_stats(uuid[])` — a narrow `SECURITY DEFINER` helper: for prospects of the caller's ACTIVE company only, returns (prospect id, number of linked follow-up tasks, latest created time). **Why:** the tasks SELECT policy is role-scoped, so a plain join would give different people different "untouched" lists. **Security impact:** a member can learn *that* a follow-up exists on a prospect (and when it was created) even when they cannot open the task; no title, assignee or status is returned, other companies are never touched, `anon` has no access, `search_path` is fixed. No policy was changed or weakened.
- `prospects_with_status()` replaced (same parameters/filters/status/sorts) with extra columns `follow_up_count`, `last_activity_at` (latest comment or follow-up task; NULL = never touched), `touched`, and sort key **`attention`**: untouched first (oldest added first), then touched by last activity, oldest first. `activity` now uses `last_activity_at` and keeps never-touched rows last in both directions.

### Frontend
- **C1:** default sort is "Needs attention"; the menu is Needs attention · Last activity · Company A–Z · Newest. A remembered sort per company still wins; a first visit shows the new default.
- **C2:** under the company name, muted and only when present: contact name · phone on one line. No owner column.
- **C3:** Rows per page 25 / 50 / 100 (remembered per **user**, not per company) and a sticky "Showing 1–50 of N" footer with the pager. Back from a prospect keeps filters, search, sort, page and scroll with the chosen size.
- **C4:** **Next untouched** on the prospect page: the next prospect with no comments and no follow-up in the current list order (same category, status, search, sort), looking past the loaded page (up to 2,000 rows); if none follows it wraps to the first untouched one before; "No other untouched prospects in this list." when there is none.

### Tested
- 045 on a scratch Postgres (PGlite), 042 + 043 + 044 once and **045 twice**: two companies; an employee who cannot read the task row still gets `touched` for a task-only prospect (policy intact); attention order (untouched oldest-first, then by last activity); activity sort both ways with untouched last; NULL last activity for untouched; company isolation (another company's tasks/ids never leak); old sorts, paging, search and `p_ids` unchanged; the two 069 rows PASS and the first FAILs when 044 is re-run afterwards.
- Node: initials, Last activity rule, EmptyState decision, money formatter, next-untouched selection, attention order logic, page-size parsing, date parsing/format, form rules, section titles, members scoping, analytics maths. Server-render smoke of the table, footer, DateField, SegmentedField, FormField, OverflowMenu, CopyText, ListEmpty, lead list, Avatar.
- `npm run build` passes; undefined-identifier lint clean.

### Not tested
Real Supabase/PostgREST; any browser behaviour (focus order, arrow keys, picker, clipboard, sticky footer feel, scroll restore, display sizes, 630 px height); speed with thousands of prospects; whether the Members page really shows people on your data (see section 27).

### Manual tests
1. Run 045 then 069. Open Prospects with no remembered sort: "Needs attention"; untouched rows first, oldest added first.
2. Add a comment to the top row → it moves below the untouched ones. Set a follow-up on another → it counts as touched too (also for a different user).
3. Last activity is "—" for untouched rows; sorting by Last activity keeps them last.
4. Contact row line shows only the parts that exist.
5. Rows per page 25 → footer shows 1–25; open a prospect, press back: same page size, page, scroll.
6. On a prospect: Next untouched goes to the next one; on the last untouched it wraps or says there is none.

## 30. step094 — Prospects list: Category, Status, Last activity hidden

Hidden, not deleted. `PROSPECT_LIST_COLUMNS` at the top of `src/components/prospects/ProspectsTable.jsx`:

```js
export const PROSPECT_LIST_COLUMNS = { category: false, status: false, lastActivity: false }
```

Set a flag to `true` to bring that column back (header, cells and loading skeleton all follow the flag). Company is now `w-full max-w-0`, so it takes the freed width and still truncates. Checkbox, Company + contact line, Comments and the row menu are unchanged. No database, list function, sort, filter, paging or prospect page change. The Sort select still offers Last activity and Needs attention; the Status filter and category tabs are untouched.

Manual tests: columns gone and no gap; Company wide and truncating on a narrow window; skeleton lines up; empty state unchanged; row click, new-row highlight, back-keeps-filters/scroll and export work; flip a flag to true and the column returns.

### step095 update (column widths, Contact and Phone)

`PROSPECT_LIST_COLUMNS` is now `{ category:false, status:false, lastActivity:false, contact:true, phone:true }`. Set `contact`/`phone` to false to drop them; with both false the muted "name · phone" line under the company name returns and Company widens to 70%.

Table is `table-fixed` with a `colgroup`: checkbox `w-9`, Company 40% (long names wrap to two lines, no stretching), Contact 20% (designation muted beneath, only if present), Phone 16%, Comments takes the remainder and is left-aligned, row menu `w-10`. Minimum table width `44rem`, so a narrow window scrolls sideways. Empty cells stay empty (no dash). Phone is one line and click-to-copy (`CopyText` gained an `oneLine` option); it does not open the prospect, any other click on the row does, and the company name is still a real link. Skeleton follows the flags.

Manual tests: Compact/Default/Large, sidebar expanded and collapsed, both companies: no gap before Comments; narrow window scrolls sideways with checkbox and Company readable; phone copy shows "Copied" and stays on the list; flip flags to check the fallback.

## 31. step095 — Prospects list: user-controlled columns (replaces the step094/095 flag notes)

**SQL: none.** `prospects_with_status()` (045) already returns contact name, phone, designation and headcount, and `toProspect` already maps them. No migration, no 069 change. Nothing in 042-045 edited (043 and 044 must still never be re-run after 045).

**What changed**
- `PROSPECT_LIST_COLUMNS` is gone. `src/lib/prospectColumns.jsx` lists every column once (key, label, defaultOn, alwaysOn, width, align, skel, render) plus the choice logic.
- Toolbar: the sliders icon is now a button (`ColumnsMenu.jsx`) opening a Columns panel: one checkbox per column, Company disabled ("always shown"), "Reset to default". Ticks apply immediately.
- Columns: Contact (name only), Designation, Phone, Headcount, Category, Status, Comments, Last activity. Default: Company, Contact, Phone, Comments. Category/Status/Comments/Last activity look as before.
- Choice is saved in localStorage per user AND company (`accord.prospects.columns.<user>.<company>`), safe parse: corrupt text, unknown keys, non-boolean values and missing keys fall back to defaults, so a future column never breaks an old choice.
- The muted "name · phone" line under the company is removed; nothing extra appears under the company name.
- Layout: fixed table layout; Company 38% (long names wrap to two lines), other columns fixed rem widths from the config, narrow checkbox and actions columns, and a spare column absorbs leftover width so no gap opens between columns. Table minimum width keeps Company readable; narrower windows scroll sideways. Header, cells and skeleton all read the visible list; the empty state and sticky footer are outside the table and unaffected.
- Phone: one line, click on the number copies it (step 091 helper) and does not open the prospect. Clicking any other part of the row (including the empty part of the phone cell) opens it; the company name is a real link. Empty cells are empty, no dash.
- Sort control and Status filter are unchanged and work with their columns hidden.
- **CSV export is NOT affected by the column choice**: it still exports everything.

**Add a column later:** add one entry to `PROSPECT_COLUMNS` (key, label, defaultOn, width, align, skel, render). The panel, header, cells and skeleton pick it up; old saved choices get its default.

**Tested:** Node test of the config (defaults, parse with unknown/bad keys, toggle, reset, Company always on, per-user/company storage, safe failures, empty cells), build, undefined-identifier lint. **Not tested:** any browser behaviour (panel focus/Escape, copy, sticky footer, widths at Compact/Default/Large, sidebar expanded/collapsed, both companies).

**Manual tests:** tick and untick each column and see it appear/disappear; Company can't be unticked; Reset restores Company, Contact, Phone, Comments; reload keeps the choice; switch company and back: each keeps its own; Tab to the button, Enter, Tab through boxes, Space toggles, Escape closes and focus returns; phone click copies and stays on the list; row click opens; export still has every column; Compact/Default/Large and sidebar collapsed show no overlap or gap.

## 32. step096 — Leads list: user-controlled columns (shared with Prospects)

**SQL: none.** All fields are already on the lead object. Nothing run on any database.

**Shared now:** `src/lib/tableColumns.js` (defaults, saved-choice parsing, toggle, always-on, per-user/per-company storage; pure, Node-tested), `src/hooks/useColumnPrefs.js` (loads the choice for the active user + company, saves only after that choice has loaded), `src/components/ui/ColumnsMenu.jsx` (the panel, takes `defs`). Prospects now uses all three through thin wrappers in `prospectColumns.jsx`; its saved-choice key (`accord.prospects.columns.<user>.<company>`) and defaults are unchanged, nothing migrated.

**Leads:** `src/lib/leadColumns.jsx` lists every column once; `src/stores/leadColumnsStore.js` holds the choice (a separate store because leadColumns imports leadsStore, which would make a cycle). Key `accord.leads.columns.<user>.<company>`. The Columns button sits in the Leads toolbar (table view only).
- **Default (changed in step101, see section 37):** Company (contact · designation under it), Headcount, Priority, One-time cost, MMC / AMC. *(Before step101 it was Company, Priority, Source, One-time cost, MMC / AMC, Assignee, Last activity.)* (Assignee is not in the list you gave, but it is on the table today, so it stays on by default.) Stage is not offered (disabled flag).
- **Optional:** Contact, Designation, Phone, Email, Headcount, Modules, Scope of Customization (one line, tooltip), Created. When Contact or Designation has its own column it leaves the Company sub-line, so nothing shows twice. New empty cells are empty; the existing columns keep their dashes.
- **Skipped:** Next follow-up. A lead has no follow-up field; tasks link to it only through the tasks table, which would need an extra query per list.
- **Totals** (footer strip): Total OTC shows only while One-time cost is visible; Total MMC / Total AMC only while MMC / AMC is visible; the Leads count always. Same numbers and formatting. Hiding a column leaves no gap.
- **Sorting:** unchanged. Sortable columns: Company, Contact, Designation, Email, One-time cost, MMC / AMC, Created, Last activity. If the active sort column is hidden the sort stays and a small note above the table says "Sorted by X — that column is hidden". Filters and search are unaffected.
- **Phone:** one line; clicking the number copies it and does not open the lead. `DataTable` got an opt-in column flag `interactive` for this (other tables unaffected). Any other click on the row opens the lead; the row's actions menu and checkbox are as before.
- **Widths** are now rem (same values as the old px at the default size).
- Company keeps today's single-line truncation with a title (not wrapped to two lines) so the default view does not change.
- **CSV export is NOT affected** by the column choice; it still exports everything. The lead page and the lead rail do not use this table or helper and are unaffected.

**Add a column:** one entry in `LEAD_COLUMNS` (key, label, defaultOn, width in rem, align, sortable, render). The panel, header, cells, skeleton and totals pick it up; old saved choices get its default. (A column that should be sortable needs a key the store's sort understands.)

**Third page (Clients) later:** write `clientColumns.jsx` with its defs and a prefix, keep `columns/setColumns/toggleColumn/resetColumns` in its store, call `useColumnPrefs` in the page, render `<ColumnsMenu defs=…>` in the toolbar, and map the visible defs in its table. Not touched now.

**Tested:** Node tests for the shared logic (defaults, parse with unknown/bad keys, toggle, reset, Company always on, per-user and per-company storage, storage failure), the Leads default set, empty cells, Company sub-line, totals-follow-columns, and that Prospects' key and defaults are unchanged; the step095 Prospects test still passes; build; undefined-identifier lint. **Not tested:** any browser behaviour.

**Manual tests:** default Leads view looks the same as before; tick and untick each column; reload keeps the choice; switch company, each keeps its own; Reset; phone click copies and stays on the list, other click opens; hide One-time cost → Total OTC disappears, hide MMC / AMC → totals disappear; sort by Last activity, hide it → note appears, order stays; Prospects columns panel still works with its saved choice; keyboard: Tab to the button, Space toggles, Escape closes and focus returns; Compact/Default/Large, sidebar expanded/collapsed, both companies.

## 33. step097 — Bulk delete

**SQL: none. No RLS or role rule changed.** Nothing run on any database.

**Which lists have row selection:** Leads, Contacts, Opportunities (DataTable checkboxes; before this step the only thing a selection did was show "N selected") and Prospects (own checkboxes; the bar offered Convert). Clients, Tasks, Meetings, Modules and Members have no row selection, so they get no bulk delete (Members and Modules are therefore also untouched: the signed-in user can't be selected there, and Modules keep the archive-or-delete rule).

**Why Leads had no bulk delete:** no action was built (not a role check, not a bug).

**Single delete today (reused, not bypassed):** Leads, Contacts, Opportunities: row delete on the same table, gated in the UI by the per-record permission (Leads, Opportunities: `canDelete`; Contacts: shown to all, the database decides); RLS is tenant + authenticated. Prospects: Admin only (RLS "Prospects DELETE — admin", UI `isAdmin`). Side effects are only what the database does: prospect comments cascade; clients/prospects that point at a lead/contact/opportunity lose the link (ON DELETE SET NULL); tasks, meetings and files that mention a record are NOT removed (same as the single delete). The dialog says exactly that.

**What was built**
- `src/lib/bulkDelete.js` (pure, Node-tested): chunking (100), the runner (progress, soft failure continues, first hard failure stops, never past the confirmed total), typed rule (10+ or all-matching needs `DELETE`), first-5 names, result sentence.
- `src/services/bulkDeleteService.js`: `delete().eq('org_id', active org).in('id', chunk).select('id')` on the same tables; the rows RLS refused come back missing and are reported as failed. `fetchProspectIdsPage` added to the prospects service.
- `src/components/ui/BulkDeleteDialog.jsx`: one dialog for every list. Names the module and exact count, says it cannot be undone, first 5 names + "and N more", what else is removed, "Export these first" (existing export services; prospects use the prospects CSV), DELETE box for 10+, red button, focus starts on Cancel, Escape cancels, Tab trapped and focus returns, progress "Deleting 200 of 640", cannot be closed while running, result "Deleted 120. 3 could not be deleted: <reason>" with the failed names listed. Rows that failed stay selected.
- `src/components/ui/BulkDeleteBar.jsx` + `DataTable` `selectionBar` slot: "N selected", Delete (hidden, not disabled, when none of the selected may be deleted by this person), Clear selection. If only some selected rows are deletable, only those are deleted and the rest are listed as "not allowed" in the dialog and result.
- Prospects page: Delete in the existing bar (Admin only). After selecting a whole page a banner offers "Select all N matching this filter?". In that mode the dialog shows the filter in words and the total, always needs DELETE, and the run asks the server for the next 100 ids of the same filter (`prospects_with_status`, ids and names only), deletes that chunk through the same prospects delete, and repeats, never past the confirmed total. Rows that fail are skipped by offset, so it cannot loop. A changed filter or search cancels the mode. Export first in that mode fetches the whole filter (an explicit user action).
- After delete: rows leave the list at once (leads store / React Query cache), counts refresh by invalidating `['leads']`, `['contacts']`, `['opportunities']`, `['prospects', orgId]`, `['prospect-categories', orgId]` (tab counts), `['clients']`, dashboard and analytics; one confirmation line; selection clears only on full success; a page that becomes empty goes to the last remaining page (existing behaviour).

**Honest limits:** "all matching" fetches ids a chunk at a time (not rows, not all at once) and deletes by id; it is not a single server-side delete by filter because the Status filter is computed by the list function and cannot be expressed on the table. Leads, Contacts, Opportunities cache keys are not organisation-scoped (the cache is cleared on a company switch); every delete request carries the active organisation id.

**Not tested:** real Supabase/PostgREST (RLS refusal, `.in()` with 100 ids, large volumes), any browser behaviour (focus trap, Escape, banner, DELETE box, progress, export download), both companies, the three display sizes and the collapsed sidebar. **Tested:** Node tests of chunking, partial and hard failure, "not allowed" rows, typed rule, filter-based runs (stuck rows, total cap), request building; build; undefined-identifier lint.

**Manual tests:** select 2 leads → Delete → dialog says "Delete 2 leads?", Cancel has focus, Escape cancels, delete works and the list/counts update; select 12 → Delete disabled until DELETE is typed (case matters); Export these first downloads a CSV of just the selection; as a user who cannot delete some leads, the action is hidden when none are deletable and, when mixed, those are listed as not allowed and stay selected; Contacts and Opportunities the same; Prospects: as Admin select a page, banner appears, "Select all N matching" → dialog shows the filter words (use a small test category) and needs DELETE, deleted count equals N, tabs and footer counts refresh, as non-Admin no Delete is shown; partial failure (e.g. a record deleted by someone else, or a role-refused row) → "Deleted X. Y could not be deleted: …" and the failed rows stay selected; company A then B: nothing from A can be deleted from B; keyboard: Tab to Delete, Enter, Tab cycles inside the dialog, Escape closes, focus returns; the dialog cannot be closed while running.

---

## 34. step098 — Login page redesign (visual only)

**Changed:** `src/layouts/AuthLayout.jsx` (now one centered card on `bg-gray-50`, no split screen, no dark panel, no marketing bullets, no footer or copyright), new `src/components/auth/AuthLogos.jsx`, `AUTH_BRANDS` in `src/lib/orgBranding.js`, `src/pages/auth/LoginPage.jsx`, small additive props in `src/components/auth/AuthShared.jsx`.
**Not changed:** sign-in, Forgot password, Remember me, mock/real backend switch, error text, redirects, session, Supabase/auth/RLS, logo files, the `/signup` route and page (only the link from login is gone). No migration, no new library, font or colour.

- **Layout is shared** by `/login`, `/signup`, `/forgot-password`, `/reset-password` and `/verify-email`, so all five get the same card, logos and no footer. Each keeps its own heading, text and logic.
- **Logos:** `AUTH_BRANDS` lists `accord` and `ace-advisory`; each is resolved by `logoCandidates(slug)` (Accord built-in black/white pair, then `/brand/<slug>.svg|png|webp`). If none loads the company name shows as a small text wordmark. Fixed height 2rem, `max-width` 7rem (phone) / 9rem, `alt` = company name. Today `public/brand` holds only `ace-advisory.svg`; Accord uses its built-in logo.
- **Login:** "Sign in" heading (h1 token, centred), no subtitle; email `autocomplete="username"`; Forgot password link on the Password label row; show/hide button is now in the tab order (`toggleTabbable`, login only; other pages unchanged); Remember me gets a visible focus ring; inputs `min-h-11` (2.75rem), button `min-h-12`; error shown under the form in the existing alert style inside `aria-live="polite"`; line "Need access? Ask your workspace admin." replaces the sign-up link.
- **Primary colour:** the app's primary button is teal (`btn-primary`), not blue; reused as is.
- **Tab order** follows the page: email, Forgot password, password, show/hide, Remember me, Sign in.
- **Dark mode:** Accord switches to its white logo; the ACE Advisory file has no light variant (not edited), so its navy artwork is low-contrast on a dark card.

**Reminder:** hiding the link does not disable public sign-ups. Confirm in Supabase (Authentication settings) that sign-ups are off.

**Checks run:** `npm run build` passes; undefined-identifier lint clean; the logo block was server-rendered in Node and shows both logos with alt text and the divider.
**Not tested:** anything in a browser (mock and real mode, real Supabase sign-in, autofill, screen readers, the missing-logo fallback on screen, widths, sizes, zoom).

### Manual tests
1. Both logos visible, same height, balanced, divider between. 2. Rename `public/brand/ace-advisory.svg` temporarily: "ACE Advisory" text shows, nothing breaks. 3. Wrong password: same message as before, under the form. 4. Correct sign-in lands where it did before. 5. Remember me works; focus ring visible on its box. 6. Forgot password link works. 7. Show/hide toggles, label changes. 8. Enter submits; button disabled and loading while submitting. 9. Keyboard-only run through every control. 10. Phone width: card full width with margins, logos side by side, no overflow. 11. Compact / Default / Large: card centred, no page scroll at desktop height. 12. Browser zoom 200%. 13. No subtitle, no footer. 14. Forgot, reset, verify-email and sign-up pages (type `/signup`) show the same card and still work. 15. Browser autofill does not break the layout. 16. Dark theme.

---

## 35. step099 — Lead Status (filter, column, form, lead page, bulk, counts, export, import)

**RUN ORDER (important):** run `supabase/clean-install/046_leads_status.sql` **before** deploying this code. The app now reads and writes `leads.status`; the Dashboard lead counts and global search select the column explicitly, so without 046 they error. 046 is idempotent and transactional, pre-checks that `leads` and `org_id` exist, and can be run twice. Then run `supabase/verification/069_migration_state.sql` and read the four new `046` rows. No policy change; no older migration edited. Do not re-run 043/044 after 045.

**Field:** `leads.status` text NOT NULL DEFAULT `'active'`, CHECK in (`active`, `paused`, `onboarded`, `unlikely`, `lost`), index `(org_id, status)`. Existing leads become Active by the default itself. Labels (Active, Paused, Onboarded, Unlikely, **Cancelled / Lost**) and everything else about the field live in ONE file: `src/lib/leadStatus.js`. Stage is untouched (`LEADS_STAGE_ENABLED` stays false).

**Where it shows**
- **Filter:** "All statuses / Active / … " select next to Priority; part of Clear and of the Mine/All presets. Remembered per user and company (`useLeadStatusFilter`). The other Leads filters are *not* remembered today, so I did not change that.
- **Column:** "Status" chip in the Columns panel, default OFF; sortable (in the order above).
- **Form:** "Status" select in the Deal section, default Active; edit shows the current value.
- **Lead page:** chip beside Priority; with edit permission it is a one-click menu. It writes through `patchLead` (the edit path) and adds a History line "Status changed from X to Y" (activity type `lead_updated`).
- **Bulk "Set status"** in the Leads selection bar (only if at least one selected lead is editable): chunks of 100 via `patchLeadsStatusChunk` (one `UPDATE … WHERE org_id AND id IN (…)` per chunk, RLS decides rows). Leads you cannot edit are skipped and listed; rows the database did not update are listed as failed and **stay selected**; counts refresh. The result line sits above the table so it survives the bar closing. Bulk changes write no per-lead History line (one UPDATE per chunk).
- **Export:** "Status" column (label). **Import:** optional "Lead Status" column + in the template; labels/keys, any case, variants (Cancelled, Canceled, Lost, Cancelled / Lost, On hold → Paused, …); blank = Active; unknown (including "Won") = Active **plus a warning row** in the import result; files without the column work.
- **Search / lead rail:** status shown only when not Active.
- **Analytics:** the step090 "Leads by priority" list is now "Leads by status" (five statuses, zeros included; subtitle keeps the period total and adds the open count). No chart.

**"Open leads" — exactly where it is defined**
- The rule: `OPEN_LEAD_STATUSES = ['active']` in `src/lib/leadStatus.js`. **There is no separate thresholds file in this codebase** (the only thresholds are constants in `hooks/useIntelligence.js`), so the rule sits with the status definitions.
- Uses it: (1) Dashboard Lead Overview counts (`useLeadStageCounts`) — now open leads only, label "open"; clicking it opens Leads filtered to Active. (2) My pipeline (`usePersonalized`). (3) The inactive-lead notification scan (`useIntelligence`), also `.in('status', …)` in the query.
- Not present in this code: a Dashboard queue/briefing, "no next step", quiet-lead logic, "Dashboard V1". The Analytics KPI counts leads *created* in the period (not "open"), so it is unchanged.

**Convert to client:** `convertLeadToClient` only creates the client and links `clients.lead_id`; it does **not** mark the lead won/converted, so I did **not** set Onboarded (per your rule). Decision for you: set status to Onboarded on conversion, or leave it manual.

**Also fixed:** step097's bulk-delete bar cleared the selection the moment a run succeeded, which unmounted the dialog before its "Deleted N" result could be read. It now clears when the dialog is closed.

**Tests run:** Node tests (parsing labels/keys/variants/blank/unknown, open rule, filter, counts, remembered-key per user+company, importer with and without the column and with other columns, bulk runner partial failure and wording): all ok. `npm run build` passes; undefined-identifier lint clean.
**Not tested:** the migration (no local Postgres here: default applied to existing rows, CHECK rejecting a bad value, two companies, running twice — please run it twice and check 069); real Supabase for every write (RLS on bulk status, the History line); everything in a browser; the three display sizes.

### Manual tests
1. After 046: Leads default view unchanged (all leads, no Status column). 2. Status filter → Cancelled / Lost shows only those; reload and switch company: choice is remembered per company; Clear resets it. 3. Columns → Status on/off; sort by Status. 4. Edit a lead's status in the form; new lead defaults to Active. 5. Lead page: change status from the chip; History shows "Status changed from Active to Paused"; rail shows the chip only when not Active. 6. Select 5 leads → Set status → Paused; counts refresh; as a user who cannot edit some leads, those are listed and stay selected. 7. Dashboard Lead Overview and My pipeline exclude non-Active leads. 8. Analytics "Leads by status". 9. Export has a Status column. 10. Import a file with and without "Lead Status"; "Won" and a typo appear as warnings. 11. Global search shows a status only for non-Active leads. 12. Both companies; Compact / Default / Large.

---

## 36. step100 — Leads delete fails for an Admin ("Deleted 0 … may not be allowed")

**Status: cause is very probably a COMPANY MISMATCH between what the page says and what the session is; the app side is fixed, nothing in the database was changed. The diagnostic SQL below confirms it.**

### Diagnosis
- **Two different sources of "the current company".** The sidebar and every `org_id` the app sends come from `my_organizations()` → `useActiveOrg()`, which reads the stored selection (`user_org_selection` via `resolve_acting_org`). Row-level security uses `current_org_id()`, which reads the **`org_id` claim inside the signed-in session token** (minted by `custom_access_token_hook`); it only falls back to `resolve_acting_org()` when the token has NO claim (030). The token is re-minted only on login/refresh/`set_current_org` + `refreshSession`. If the two disagree (a selection changed outside the app, another tab/device, a refresh that did not happen), the page says Accord while the token says another company.
- **Your simulation lacked exactly that claim.** It set `sub` and `role` but no `org_id`, so `current_org_id()` fell back to the stored selection (Accord). The app's real token carries the claim. Evidence that the **app is closer to the truth**: in the simulation Admin + Accord sees 0 of that lead, in the app the same lead is visible, so the lead's `org_id` is not the Accord id and the app's token is on that company. The SELECT policy cannot hide an Accord lead from an Accord Admin (`current_org_role() IN ('Admin','AGM')`).
- **Why delete says 0:** step097's request is `DELETE … ?org_id=eq.<active company>&id=in.(…)`. The `<active company>` came from `useActiveOrg()` (Accord); the rows belong to the token's company, so the filter matched nothing → 0 rows, no error → "Deleted 0". The database owner delete worked because the owner bypasses RLS and the org filter was not applied.
- **The decision logic itself was not wrong**: it correctly reports what the response returns. What was wrong was the catch-all reason text, and that the single delete (lead page, contacts, opportunities) did not check the returned rows at all, so a 0-row delete looked like success and the lead "came back" on reload.
- Policies/functions read (latest versions): `current_org_id` (030), `current_org_role` / `is_org_member` (022), `resolve_acting_org` (030), `get_visible_profile_ids` (022), `fill_org_id` (022a), leads policies (009, 041). I found **no database defect** and made no database change.
- **Foreign keys to leads:** `clients.lead_id` and `prospects.lead_id` are `ON DELETE SET NULL`; nothing else has a foreign key to leads (tasks, meetings, activities, files link by text id). So a lead with activities, tasks, history, a client or a prospect cannot cause a 409. If one ever did, the message now names the constraint.
- Not confirmed (needs SQL I may not run): the 124 rows' real `org_id`s and whether they are a mix. **Run `supabase/verification/100_leads_diagnostic.sql`** (read only): leads per org, rows outside the Accord id, duplicates per org, the stored selection per user, memberships. Expected: the 124 leads sit under the other company's id, or the stored selection differs from the company in your token.

### Fix (frontend only)
- **Honest failure reasons** (`lib/bulkDelete.js`, `services/bulkDeleteService.js`): when a delete returns fewer ids than requested, ONE re-read of those ids (same RLS) decides per row: *"Still exists — the database refused the delete"*, *"Belongs to a different company than the one shown… sign out and back in"*, *"Already removed, or no longer visible to you"*, or the database error text (e.g. `Blocked by a link from another table (<constraint>)`, `permission`). A response without a body whose rows are gone afterwards counts as deleted. Ids compare case-insensitively. The old "may not be allowed, or already removed" catch-all is gone (also in Set status).
- **Mismatch warning on /leads:** `toApp` now carries `orgId`; if any loaded lead's company differs from the company shown, an amber banner names it and says to sign out and in. (The Leads store is a single cache that is reset on company switch, so I did not re-key it; rows are not hidden, because hiding them would show an empty list with no explanation.)
- **Single delete:** lead (page and table row), contact and opportunity deletes now check the returned row and report why; the lead page shows the message and returns to the lead instead of failing silently.
- **Kept from step097:** confirmation, typed DELETE from 10, export first, chunking, stop on a hard error, partial-failure list, org filter on every request (RLS is not loosened anywhere).
- **Contacts / Opportunities / Prospects bulk delete:** same service path, so they would have failed the same way under the same mismatch, and now give the same reasons. Prospects are Admin-only by their policy.

### The fix for YOU (not code)
Sign out and sign in again so the token's company matches the stored one, then retry. If the diagnostic shows the lead rows really belong to the other company, switch to it (sidebar) and delete there.

### Noted, not changed
"Leads DELETE - authenticated" lets any signed-in member of the company delete leads while the app hides Delete by role (the open-write-policies audit item; its own step).

### Tests
Node: 204 no body, 200 `[]`, 200 all, 200 some, 403, 409 foreign key, ids in a different case, the re-read reasons, a failed re-read, the runner with per-id reasons and with a thrown error. `npm run build` passes, undefined-identifier lint clean.
**Not tested:** anything against real Supabase (the actual response shapes, the re-read under RLS), the browser, and the mismatch scenario itself.

### Manual tests
1. Select 2 duplicate leads → Delete: removed, or each failure names a real reason. 2. Delete one lead from the lead page; force a failure and see the alert. 3. Delete a lead that has activities/tasks/a client: it deletes. 4. Switch company, then delete. 5. In a mismatch session (token on the other company): the amber banner shows and the failure says "different company". 6. Contacts / Opportunities bulk delete behave the same.

---

## 37. step101 — Prospect comments stay · Leads default columns · lists refresh after import

**SQL: none. No RLS, grant or role rule changed.** Nothing run on any database.

### Part A — prospect comments disappeared
**Cause (page logic):** `useAddComment` showed a `pending-…` row and relied on the refetch to replace it. The saved row never took the pending row's place, so any refetch that did not contain the comment removed it. A refetch can miss it when the session token is on another company than the page (the insert lands in the token's company; the read then cannot see it). The list query itself drops nothing (the profile join is embedded; a missing author shows "Former member").
**Check the mismatch theory** (read-only, you run it): `select c.id, c.org_id as comment_org, p.org_id as prospect_org from prospect_comments c join prospects p on p.id = c.prospect_id where c.org_id <> p.org_id;` — any row = a comment saved under another company (Part D explains how).
**Fixed** (`src/lib/commentCache.js`, `hooks/useProspects.js`, `components/prospects/ProspectComments.jsx`, `services/prospectsService.js`):
- The saved row **replaces the pending row in the same position**; a refetch can no longer drop it (comments we saved are remembered per list and put back on the first page until the server returns them, then forgotten: no duplicate). Only a real failure removes the pending row.
- Real failure: the text goes back in the box, the real error shows, with **Retry**.
- After saving, the service reads the prospect's `org_id`; if the comment's differs (or the prospect cannot be read), it is a failure with the reason, and our stray row is deleted best-effort.
- The next-page offset counts only rows the server gave us; rows are de-duplicated by id, so the 21st comment shows on top and "Show more" does not repeat one.
- Leads and clients do not use this component (activity timeline), so they are unchanged.

### Part B — Leads default columns
Default is now **Company, Headcount, Priority, One-time cost, MMC / AMC**. Source, Assignee, Last activity, Contact, Designation, Phone, Email, Modules, Scope of Customization, Created, Status are in the Columns panel, off by default. Headcount is **sortable** (numeric, blanks as 0), plain number, empty when blank, between Company and Priority. The Company sub-line still shows contact · designation while those have no column. Saved choices are not migrated or erased; a person who saved one keeps it (a saved choice with no Headcount entry gets Headcount on, since it is a default-on column that did not exist for them). **Reset to default** gives the new default. Totals footer still follows the visible columns. Tests updated (step096 test).

### Part C — lists refresh after an import
**Importers found:** Leads, Contacts, Clients (shared `ImportModal`) and Prospects (own modal). Meetings, Tasks, Modules, Opportunities have no importer.
**Cause for Leads:** the Leads list is a Zustand store; the toolbar only invalidated the React Query key `['leads']`, which that list does not read, so it needed a browser reload. Also, the toolbars closed the dialog the instant the import succeeded, so the result step was never seen; the dialog now stays until the person closes it.
**Fixed** (`lib/importRefresh.js`, `hooks/useImportRefresh.js`, `components/ui/ImportNotice.jsx`, `stores/importNoticeStore.js`): one helper for all four. After a successful import (full or partial, count > 0) it invalidates the right keys (org-scoped ones carry the active organisation id: `['prospects', orgId]`, `['prospect-categories', orgId]` = category tab counts and totals; plus Dashboard, Analytics, global search, timeline where they depend on it) and, for Leads, re-fetches the store quietly (`reloadQuiet`: no loading flash; a failed refetch leaves the rows untouched). When the dialog closes after a successful import: page 1 (Prospects), scroll to top, filters kept. If filters hide some new rows: "N imported. Some are hidden by your filters. Clear filters". A failed or empty import never calls the helper, so the list is not touched.

### Tested / not tested
**Tested (Node):** comment cache (success keeps row, refetch with the saved row no duplicate, lagging refetch does not remove it, real failure removes only the pending row, 21st comment on top, page 2 duplicate), the org check, Leads defaults / saved choice kept / headcount, the key table per module, hidden-by-filters maths; build; undefined-identifier lint; step095/097/099/100 tests still pass.
**Not tested:** anything in a browser; real Supabase (the saved row's org read, RLS); the real importers end to end; both companies.

### Manual tests
1. Prospect page: post a comment → it stays at the top, box clears; reload; leave and return; still there. Post 21+ comments: the new one is on top, "Show more" shows no repeats.
2. Break it (offline or a mismatched session): the text returns to the box with the real message and Retry.
3. Leads default view shows exactly five columns; Columns panel lists the rest off; tick Source → shows; Reset to default → five again. A person with a saved choice keeps it. Sort by Headcount both ways. Hide One-time cost → Total OTC disappears.
4. Import 3 leads (no reload): they appear; Dashboard and header counts update; the result dialog is visible until you close it, then the list is at the top.
5. Import into Prospects: category tab counts and totals update, list goes to page 1. Same for Contacts and Clients.
6. Filter the list so the new rows are hidden, import: the one-line notice with "Clear filters" appears and clears the filters.
7. Import a file that fails entirely: the list is unchanged.

---

## 38. step102 — Company session consistency

**SQL: none. Auth, roles, RLS and the access-token hook are unchanged.** Nothing run on any database.

**How it works today:** `set_current_org` writes `user_org_selection`; `custom_access_token_hook` (030) puts `org_id` into the token **at mint time**; `current_org_id()` (030) reads the token's claim and only falls back to the stored selection when the claim is absent. The sidebar and every request's `org_id` filter use `my_organizations()` = the stored selection.
**When they can differ:** (1) a switch whose session refresh fails — the old code left the new selection stored with the old token; (2) another tab or device switches company (this tab keeps its token); (3) the selection changes in the database while this tab keeps its token (an admin edit, a removed membership); (4) a refresh that fails silently; (5) a user's first sign-in after migration 039 if their token pre-dates the hook. Not confirmable from here which one hit you; (1)–(3) are covered below.

**Built** (frontend only):
- `lib/sessionOrg.js` (pure, tested): decode the token's `org_id` (read-only; only the id leaves the function; never logged or stored), compare, refresh once, the guard, and the switch steps.
- **Switch:** `set_current_org` → forced `refreshSession` → read the new token and check it carries the new company → only then the data and sidebar change. On any failure the **previous company is put back** (`set_current_org` again), the sidebar stays, and a clear error shows. Only if even that fails is it reported as "sign out and back in".
- **Checks** (`hooks/useCompanySessionWatch.js`, mounted once in AppLayout): on app load / after sign-in, whenever the shown company changes, on tab focus. A mismatch triggers **one** automatic refresh; if they now match the caches are dropped and the page reloads its data (as for a switch).
- **Write guard:** the Supabase client's `fetch` (`lib/fetchGuard.js`, one small addition to `supabaseClient.js`) holds every write (table POST/PATCH/PUT/DELETE, storage changes, the write RPCs `remove_org_module`, `rename_org_module`, `set_member_role`, `accept_invitation`) until the check passes (passes are remembered 15 s so a bulk action is one check). Reads, auth and the repair calls (`my_organizations`, `set_current_org`) are never held. If the mismatch survives the refresh the write **fails with** "Your session is on <A>, but this page shows <B>. Signing you in again." and the user is signed out after 5 s (the banner has a Sign in again button).
- **Banner:** the step100 amber banner on /leads is now the shared `CompanySessionBanner` in AppLayout, driven by the same check; it disappears the moment the two match. The old per-lead-row check was removed (it could not occur when the two match).
- **Hook off / no claim in the token:** treated as consistent (the database then uses the stored selection itself).
**Fails open on purpose:** if the check itself cannot run (network), the write goes ahead; RLS is the boundary, this is the explanation.

**Honest limits:** a write already in flight when another tab switches is not caught; a guarded RPC list is explicit (a new write RPC must be added to `WRITE_RPCS` in `lib/sessionOrg.js`); other tabs do not learn of a switch until they are focused; sign-out after a mismatch discards unsaved form text.
**Tested (Node):** token decode, match, mismatch, missing claim, unknown selection, refresh succeeds, refresh fails (once only), still-mismatched → blocked with the exact message, pass cached / mismatch never cached, concurrent checks share one, which requests are guarded, switch success / refresh failure rollback / stale-claim rollback / rollback failure. Build and lint clean. **Not tested:** real tokens, real refresh, two tabs, the hook, any browser behaviour, the sign-out timer.

**Manual tests:** switch company: data, sidebar title and a new record all agree; a switch with the network off (after the first request) keeps the old company with an error; two tabs, switch in tab 1, go back to tab 2 and (on focus) it refreshes by itself and shows the new company, or if it cannot, shows the banner; in tab 2 try a write while mismatched → the message and then sign-out; sign out and in; banner never shows in normal use; as a user with one company nothing changes.

---

## 39. step104 — Leads CSV import writes History, not a Notes field

**SQL / migration: none. No RLS, grant or role rule changed.** Nothing run on any database.

**How History works today (reused, nothing new):** a lead's History is the `activities` table filtered by `entity_type='lead'` plus its tasks, meetings and emails (`lib/leadActivity.js` builds the rows). A **Note** is an `activities` row of type `note_added` (`actor`, `actor_id`, `occurred_at`, `metadata.body`, `metadata.hasTime`). A **follow-up** is a row in `tasks` (type `Follow-up` or `Call`, `status` Todo/Completed, `due_date`, `assignee`, `related_type='Lead'`, `related_id`, title `"<kind> follow-up — <company>"`); the lead page's "Next follow-up" line and the Tasks / Dashboard lists read it. Overdue = `due_date < today` and not Completed.

**Before this step:** Notes was written into `leads.notes`. Already mapped: Name, Designation, Company, Headcount, Email, Phone, Priority, Lead Status, Source, Value (legacy), OTC, MMC, Modules, Assignee. **Not yet mapped (now are):** Source Detail, Recurring Type, AMC, Scope of Customization (the lead fields already existed; only the importer lacked them).

**New / changed** (`lib/leadImport.js` pure rules, `services/importService.js`, `services/timelineService.js` `logImportedNote`, `ImportModal.jsx`, `exportService.js`):
- **Columns** (all optional, exact header names): Name, Designation, Company, Headcount, Email, Phone, Priority, Lead Status, Source, Source Detail, Value, OTC, MMC, Recurring Type, AMC, Modules, Scope of Customization, Assignee, Notes, Last Update Date, Next Action, Next Follow-up Date. Header matching is exact-first for leads, so "Source Detail" never lands on Source, and the new columns are never guessed from loose names. A file without them imports as before.
- **Fields:** Source Detail → the lead's source detail (only for Recommendation / Other, otherwise ignored with a warning); Recurring Type MMC/AMC any case (blank → inferred like the lead form: AMC only when AMC is set and MMC is not; unrecognised → inferred + warning); AMC uses the existing money parser (text → blank + a warning per row); the lead keeps only the amount of its type, as the form does. Value stays legacy/ignored as today.
- **Notes → History:** no longer stored on the lead. One `note_added` row per lead with the text, dated **Last Update Date** at 12:00 Asia/Dhaka (stored 06:00 UTC, `hasTime=false`, so the day cannot shift); dd/mm/yyyy or yyyy-mm-dd; blank or invalid → import time (invalid = warning). Marked `metadata.imported = true` (the metadata column is free-form JSON; no new column). Attributed to the lead's Assignee if that person is a member (name + id), else to the person importing. Blank Notes but Last Update Date **and** Next Action → a short "Last update" note so the date is kept; otherwise nothing. Over 4000 characters: **cut to 4000 and reported** as a warning.
- **Next follow-up:** valid Next Follow-up Date **and** status Active or Paused → ONE open follow-up task (type Follow-up, status Todo, due that date, text from Next Action, default "Follow up", assigned to the lead's Assignee when given, linked to the lead). Onboarded / Unlikely / Cancelled-Lost → no task; the action goes into the note as "Next action: …". A Next Action with no date → in the note, no task. Past dates allowed and counted as overdue. A bad follow-up date → warning, no task.
- **Duplicates:** the importer already matched email and phone (with an "import anyway" tick; unchanged). Added: **same company name** (case- and punctuation-insensitive, in the company shown, plus a repeat inside the same file) → the row is skipped and listed; this cannot be overridden, so a second lead and second History are never created. Rows with no company are never name-matched.
- **Result dialog** (leads): leads created, History notes created, follow-up tasks created, of which overdue, rows skipped as duplicates, History/task failures, warnings (bad dates and amounts, unknown status or recurring type, long text) each with the row and company name. The "Validate" step shows the same warnings before importing.
- **Failure handling:** per lead, in order: lead, note, task. A note or task that fails is reported for that lead and the lead is kept; other leads are never rolled back. Writes go through the Supabase client, so the step 102 company check applies.
- **Template and export:** the template has all headers in the order above and one example row. The Leads export now writes Lead Status, Source (plain), Source Detail, MMC, Recurring Type, AMC, Scope of Customization with plain headers so it re-imports; **history is not exported**, and the Notes column of the export is the old lead field.
- **After success** the step 101 refresh helper reloads leads and counts and now also the Tasks list.

**Decisions to confirm:** (1) an **unknown Assignee still skips the row** with a clear error (today's behaviour, kept so existing files behave the same); say if you want it to import unassigned with a warning instead. (2) **No assignment notifications** are sent for the imported tasks (the Add-task hook sends one per task; 100 would be spam). (3) Import tasks do not write a separate "task created" activity row; they still show in the lead's History through the tasks list.

**Tested (Node, mock database):** header matching with and without the new columns, dates (dd/mm/yyyy, yyyy-mm-dd, invalid, blank, leap day), recurring-type inference, company key, note + task per status (Active, Paused, Onboarded, Unlikely, Cancelled / Lost), next action without date, default task text, overdue, long text, unknown assignee, a file without the new columns, duplicate skipping (existing and in-file), failure isolation (history fails, a lead fails); build; undefined-identifier lint; earlier step tests still pass. **Not tested:** real Supabase (RLS on activities/tasks, the real insert response), a real CSV through PapaParse and the dialog, any browser behaviour, the lead page showing the imported note, both companies.

**Manual tests:** 1) Download the template, fill 3 leads (one Active with a future follow-up, one Paused with a past follow-up, one Cancelled / Lost with notes and a Next Action), import: result shows 3 leads, 3 History notes, 2 tasks (1 overdue). 2) Open each lead: the History note is dated the Last Update Date (no time-of-day), text intact; Active/Paused show "Next follow-up" (the past one in red as Overdue); the Lost lead has "Next action: …" in the note and no follow-up. 3) Tasks page and Dashboard overdue list show the two tasks. 4) Import the same file again: 0 created, all 3 listed as skipped duplicates, no new History or tasks. 5) Rows with `31/02/2026`, `abc` as OTC, an unknown status, a 5000-character note: all import with warnings naming the company. 6) A file with only Name/Company/Email still imports like before. 7) Switch company and import: leads land in the company shown; with a mismatched session the write is blocked with the step 102 message. 8) Export, then import the export into an empty company: fields round-trip (status, source detail, recurring type, AMC, scope).

## 40. step105 — Leads open on Status: Active · five default columns

**Why everything showed.** The Status filter started as `'All'` and a hook saved that to localStorage per user and company, so every visit loaded "All" (and an old saved "All" would keep forcing it). The hook (`useLeadStatusFilter`) is deleted; nothing reads or writes a saved status any more.

**Status filter**
- `leadsStore`: `statusFilter` starts `'active'`, plus `statusChosen` (false until the person picks a status or All). `setStatusFilter` marks it chosen. `resetStatusFilter()` goes back to the untouched default. `clearFilters()` ("Clear" / empty-state "Clear filters") sets an explicit All.
- One selector (`getFilteredLeads`) feeds the table, the "x of y" count, Kanban, the lead page's next/previous and now the Export (the toolbar passes the filtered rows; it used to export every lead). There is no "select all matching" on Leads, so nothing to change there.
- The dropdown reads "Status: Active" (teal, as any set filter) and has "All statuses" to remove it.
- Search while the default is untouched looks at all statuses and shows "Showing all statuses for this search". Choose a status yourself and it is respected.
- Kept only in memory: lives while you navigate (lead page and back), resets on reload, sign-out (store subscribes to auth) and company switch (workspace reset). The All / Mine tabs go back to Active. The empty state now counts the status filter (before, an empty Active list said "no leads yet").
- Not changed: `OPEN_LEAD_STATUSES`, dashboard, tasks, Stage (still hidden). The Dashboard click-through still sets Active explicitly.

**Columns:** default = Company, One-time cost, MMC / AMC, Source, Priority. Headcount is now off (still in the menu). `LEAD_COLUMNS_VERSION = 2`; saved choices now store `_v`, and one with no `_v` or another version is dropped once, then saving works as before (per user and company). The version is optional in `tableColumns.js`, so Prospects is untouched. Reset uses the new default.

**Tests (Node):** default with nothing stored, a stored old "All" ignored, explicit All, each status, search with untouched vs chosen status, Clear filters, sign-out reset, column default set, v1 choice discarded, save after reset, per company/user, Prospects unaffected. `npm run build` and the undefined-identifier lint pass.

**Manual tests**
1. Sign in fresh: only Active leads, the dropdown reads "Status: Active", the count says "x of y".
2. Choose "All statuses": everything shows. Open a lead and go back: still All.
3. Reload the page: back to Active. Sign out and in: Active.
4. Leave Active untouched, type a Paused lead's name: it appears with "Showing all statuses for this search". Pick Active first, then search: it does not.
5. Pick Paused / Onboarded / Unlikely / Cancelled / Lost in turn: only those show.
6. Columns show exactly Company, One-time cost, MMC / AMC, Source, Priority (once; your old saved choice is dropped one time).
7. Add Email from Columns, reload: still there. Reset: back to the five.
8. Row click opens the lead, checkboxes select, Company is not stretched.
9. Export with Active chosen: only Active leads in the file.
10. Company with zero Active leads but some Paused: empty state offers "Clear filters", which shows them.

**Could not test:** the browser (look, widths with five columns, the dropdown text), a real sign-in/out cycle and company switch, and the Prospects columns in the app (only in Node).

## 41. step106 — prospect comments and refresh · invite-link sign-up · temporary password

### Read this first
- **Step 103 (create-user function, `user_admin_log`) is not in this repository.** The commit "step103-104" contains only the import work. There was no create-user function, no log table and no reset-password action, so they are built here (Part B).
- Public sign-up is closed in the **app**. The Supabase **endpoint** is closed only when you switch off *Authentication → Sign In / Providers → Allow new users to sign up*. Do that, or anyone can still call the API directly. (024's trigger `accept_invitation_on_signup` turns a pending invitation into a membership for whoever signs up with that email; with sign-ups off it cannot be reached.)
- Nothing is committed, no SQL was run, `custom_access_token_hook` and every existing policy are untouched.

### Run order
1. `supabase/clean-install/047_prospect_comment_org_from_prospect.sql`
2. `supabase/verification/106_prospect_comment_orgs.sql` (read only). Run `048_repair_prospect_comment_org.sql` **only** if it flags MISMATCH rows (it changes data: it moves those comments to their prospect's company; it is a no-op otherwise).
3. `supabase/clean-install/049_invites_and_password_flag.sql`
4. `supabase/verification/069_migration_state.sql` (new checks for 047, 048, 049).
5. Deploy the functions (a push does NOT deploy them):
```
supabase functions deploy create-invite
supabase functions deploy revoke-invite
supabase functions deploy accept-invite --no-verify-jwt
supabase functions deploy create-user
supabase functions deploy reset-user-password
supabase functions deploy clear-must-change
```
Secrets: none new. `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are supplied by Supabase to every function; `APP_URL` / `APP_URL_ALLOWED` (CORS) already exist. The service-role key is never in the frontend, a `VITE_` variable or the repo (a test scans `src/`). If a function is missing the app says which one and points here.

### Part C — prospect comments and refresh
**Cause: not proven from code, so no fix is claimed for it.** I traced add → insert → optimistic row → replace → refetch → merge. Read and write already use the same company in the database (RLS needs `org_id = current_org_id()` for both; 044's `check_parent` rejects a comment whose company differs from its prospect), the keys match (`['prospects', org, 'comments', id]` is loaded and invalidated), nothing filters or limits the new row, and a refetch cannot drop a saved row (step 101 merge). That leaves something only the live system can show, so:
- **Diagnostics (temporary):** in the browser console run `localStorage.debugProspectComments = '1'`, reload, add a comment. The console prints `[debugProspectComments]` lines: `write` (company used), `insert returned` (company the database returned), `org check` (comment vs prospect company), `read` (company used, query key, rows returned, the companies on those rows). Send back those lines (no comment text, no token is printed). Turn off with `localStorage.removeItem('debugProspectComments')`. Remove for good: delete `src/lib/debugProspectComments.js` and the lines marked `step106 debug`.
- **Read-only SELECT:** `supabase/verification/106_prospect_comment_orgs.sql`.
- **Hardening:** 047 makes the prospect the single source of the comment's company (the client never sends it); RLS still decides who may write, so nothing is loosened. A mismatch is refused with a clear message.
- **Composer:** the button shows "Saving…" and is disabled while a save runs; a second submit in the same tick is blocked; a failed save puts the draft back with the reason (inline, there is no toast system in the app). Two quick comments both stay.
- **Refresh:** `lib/prospectRefresh.js` is the one table of what reloads per change (comment, field/status/category/owner, follow-up, convert, delete, bulk delete, import, link), applied by `useProspectRefresh()`. Invalidation only: no page reload, no flicker, scroll, tab and draft stay. Convert also reloads the Leads store quietly (it used `initialize()`, which blanked the list). Setting a follow-up now refreshes the prospect, the list and Tasks (it did not before).

### Part A — invite link
- Reused `org_invitations` (024); 049 adds `full_name`, `token_hash`, `revoked_at`, `last_issued_at`. `accepted_at` = used, `invited_by` = created by. No second system.
- Functions: `create-invite` (also re-issue: the old link dies), `revoke-invite`, `accept-invite` (the only one without a session; `verify_jwt = false`). Token = 32 random bytes, URL-safe, stored as SHA-256, single use (atomic claim), 7-day expiry, constant-time compare. Every bad token (unknown, expired, used, revoked, deactivated or removed person) returns the **same** message after a 400 ms delay; rate limit 30/10 min per IP and 12/10 min per token. Role and company come from the invitation row; the caller's role is read from `memberships`, the company from `resolve_acting_org`.
- **A-06:** the server functions enforce "AGM cannot invite an Admin", and a trigger on `org_invitations` enforces it for direct browser writes too (only an Admin may set role Admin; browsers cannot write `token_hash` or mark an invite accepted). The Members page itself stays Admin-only (route unchanged), so an AGM has no form; the rule is the server's.
- An email that already has an account only gets the membership; their password is not touched and they sign in normally.
- `/accept-invite` (login layout, both logos): preview, password twice with the live rules, sign in, dashboard; a signed-in person is signed out first and told. The session company is consistent because a new person has exactly one membership, and the existing step 102 session check runs on load. `/signup` redirects to login with "Access is by invitation. Ask your admin for a link." The browser never calls `auth.signUp` (a test scans the code); `SignupPage`, `signUpWithEmail`, `createWorkspaceUser` and the old invite modal were removed.
- Members → Add member → *Invite link*; Members → Invitations lists pending / expired / used / revoked with created by and date, Re-issue link and Revoke. The link is shown once.

### Part B — temporary password
- **Flag location:** new table `user_password_flags` (049), **not** a `profiles` column. Reason: "Users can update own profile" lets a person write any column of their own profiles row and 040 guards only five columns, so a profiles flag could be cleared from the browser. The new table has no INSERT/UPDATE/DELETE policy and no write grant; only the service role (the functions) writes it. Default false, existing users and invite users are never flagged.
- `create-user` (Admin only) sets it in the same transaction; `reset-user-password` (Admin only, a member of your company, not yourself) sets a new temporary password and the flag. Both show the password once (the Admin typed or generated it) and never store or log it; `user_admin_log` has no free-text column.
- **Clearing:** the person calls `auth.updateUser({ password })`, then `clear-must-change`, which uses `auth.uid()` from the JWT only and clears the flag only if signing in with the new password succeeds. Then the session refreshes. Failure at any step leaves it on.
- **Gate:** `ProtectedRoute` renders only the Set-new-password page on every protected route (deep links, reloads, and the 404 route); no shell, no sidebar, no data. Sign out always works.
- **Backstop:** `fetchGuard` refuses table / storage / write-RPC requests while the flag is on. **Honest limit:** the gate and backstop live in the browser, and a person can still call the API directly with their token until the password is changed. A server-side lock is possible without touching the hook: a RESTRICTIVE policy using `auth.jwt() -> 'app_metadata'` (Edge Functions can set `app_metadata.must_change_password` with the admin API and it appears in the token). I did not add it: it needs a policy on every table and your approval.
- Members: "Must change password" badge until changed; row menu "Reset password".
- Shared rules `lib/passwordRules.js` (server copy `_shared/passwordRules.ts`, tested identical): at least 10 characters, not the email, not the name, not the temporary password (Supabase itself refuses the same password), not in a built-in list of 45 common passwords.

### Tests (Node, `t106` + earlier `t095`–`t105`, all pass; build and undefined-identifier lint clean)
Part C: same company for write and read, keys per mutation type (and that every key is under the company), draft restored after a failed save, two quick comments, no double submit. Part A: token shape/length, SHA-256 vector, constant-time compare, status logic, role guard (UI copy and server rule agree on every pair), identical message, URL helpers. Part B: gate decisions, sign-out always allowed, flag stays on failure and clears only after success, the write backstop (writes held, reads / auth / functions pass), the passwords rules in both copies, static checks of the functions (flag set on create and reset, clear after verifying, no secret in logs or `user_admin_log`, no service-role key or `signUp` in `src/`).

### Manual tests
**Prospects:** add a comment and it stays; leave the page and return; reload; switch company and back; the list's last activity updates; change status and the page updates without a reload; convert to lead updates both lists; two quick comments both stay; a failed save keeps the text.
**Invite:** invite a test email; open the link in a private window; a weak password is rejected; set one, land in the CRM with the right role and company; the same link again fails; an expired and a revoked link fail with the same message; an AGM cannot invite an Admin (direct call); a non-admin cannot see the form; `/signup` redirects.
**Temporary password:** create a user with a temporary password; in a private window sign in as them and see only Set new password; reload and use a deep link, still only that page; a weak password is rejected; set a new one and reach the dashboard; sign out and in with the new one; the temporary one no longer works; the Admin sees the badge before and not after; Reset password gates again; an invite-link user is never gated.
**Not deployed:** with a function not deployed, the dialog says which one and where to look.

### Could not test
The real database (RLS, the migrations, the triggers), the Deno functions themselves (only their shared logic and static checks), Supabase Auth behaviour (`email_confirm`, same-password refusal, `admin.createUser`), the browser (pages, copy buttons, the gate on reload, the private-window flows), and the Part C cause on live data (needs the diagnostics output).

## 42. step109 — nine modules · Prospect → Lead → Client with commercial terms · price-review reminders

### Read this first
- **Nothing is committed, no SQL was run.** `custom_access_token_hook`, migrations 042–045 and every existing policy are untouched. No new dependency.
- **Run migration 050 BEFORE using Convert to client.** Without it the dialog's Confirm fails with "function convert_lead_to_client … not found". The Clients list still loads without 050 (the price-review read is best effort).

### Run order
1. `supabase/clean-install/050_client_commercial_terms.sql` (idempotent, one transaction, pre-check).
2. `supabase/verification/069_migration_state.sql` (new `050` rows; all PASS).
3. Frontend deploy. No Edge Function, no secret, no pg_cron.

If 050 prints "some leads already have more than one client; unique index … NOT created", the rest still applied; clean the duplicates (older code could convert twice from two tabs) and re-run 050 to add the index.

### Part 1 — modules
- One switch: `src/config/modules.js` (`ENABLED_MODULES`, `DISABLED_MODULES`, `isModuleEnabled`, `redirectForPath`, `relatedTypeOptions`). Add `'contacts'` to `ENABLED_MODULES` to bring it back.
- Navigation now shows exactly **Dashboard, Leads, Prospects, Clients, Opportunities, Tasks, Meetings, Notifications, Analytics**. Members / Modules / Settings stay as admin pages.
- **Before, visible but now hidden: only Contacts** (the sidebar, the mobile menu uses the same list, the command palette's navigation + "New contact", global search results and its hint text, the dashboard quick actions "Add Contact" and "Send Email" (both went to /contacts), and "Contacts" as a default-module choice in Settings). Nothing else was removed: Prospects, Opportunities, Meetings, Notifications and Analytics were already in the list.
- `/contacts` and `/contacts/:id` redirect to `/dashboard`. A stored default-module of "contacts" falls back to the dashboard. Tables, data, policies and the Contacts code are untouched; import/export of contacts is left as is.
- **Checked with Contacts off:** Clients form hides the Contact picker (a client keeps its `contact_id`); Meeting attendees still accept typed emails, only the contact suggestions are off; Tasks and Meetings no longer offer "Contact" in *Related to* (a record already linked to a contact still shows it); lead page, Opportunities, dashboard widgets and Clients do not read contacts. Leads keep their own contact fields. Old tasks/meetings linked to a contact keep working.

### Part 2 — Prospect → Lead → Client
- **Convert to client** (lead page and panel) now opens a dialog, pre-filled from the lead: client name, account owner (lead assignee), headcount, MMC/AMC, price (as the first tier), OTC, modules. Sections: client details; recurring price by headcount (tier table: add / remove / edit rows, the row that applies is outlined; no tier → warning and Confirm blocked; OTC is a plain amount); lock months (default 24) and increase % (required, 0 allowed); payment terms (billing 1/3/6/12/custom months, due days, advance %, note); a live calculator (tier, recurring now / after the increase, bill now / after, price review date, first bill date, total contract value for the lock period = OTC + recurring for the lock).
- **Confirm = one RPC `convert_lead_to_client`**, SECURITY INVOKER (every statement runs under your own RLS), all or nothing. It: creates the client with the same fields the old conversion copied and keeps `clients.lead_id`; stores the terms; sets the lead to **Onboarded**; writes a History entry on the lead (existing `activities`, type `note_added`, `metadata.converted_to_client = true`, text "Converted to client. Headcount …; tier …; MMC; price locked …; +x% after; billed every n month(s).", now, your name); creates the price-review tasks. Then the shared refresh (clients, terms, tasks, dashboard, timeline, search, leads store) and it opens the client.
- **Atomic, so nothing is left behind** on any failure (rolled back). Errors are plain: "already converted" (the button becomes *View client*, and the dialog links to it if opened), Cancelled/Lost lead (needs the ticked confirmation), "you can create the client but not change this lead's status".
- **Double conversion** is blocked in the dialog, in the RPC and by a unique index (`clients_one_per_lead_idx`).
- The server **re-validates the tiers and re-picks the price** from headcount; the browser cannot store a price that is not in the tier table.
- The client row still gets `headcount`, `pricing_model = 'fixed'`, `fixed_fee` (monthly; AMC ÷ 12 rounded) and `otc` so the existing Clients screens and totals keep working; the active terms are the source of truth for the recurring price.
- **One decision for you:** if you can see a lead but may not edit it (RLS), the RPC refuses the whole conversion ("not changing this lead's status"). Previously such a user could create a client without the lead changing. I chose all-or-nothing as the spec asked for Onboarded. Say if you want the status change to be best-effort instead.

### Data model (050)
`client_commercial_terms` (one **active** row per client, partial unique index; older versions `superseded`) and `client_commercial_terms_history` (append-only: action created / edited / price_increase_applied, who, when, old / new values). `org_id` + `fill_org_id`, RESTRICTIVE tenant isolation, SELECT for members, INSERT/UPDATE for people who may edit that client (`can_write_client`, the clients UPDATE rule as a function), DELETE like clients (Admin / AGM / owner via `can_delete_client`); history has no UPDATE or DELETE policy. CHECKs: percent 0–100, months > 0, due days ≥ 0, price / OTC ≥ 0, tiers valid (non-empty, whole-number limits strictly ascending so sorted and non-overlapping), recurring type, status.

### Part 3 — price-review reminders
- Saving terms creates tasks for the account owner: "Price review: <client> — inform client of the new price (+X% from <date>)", **Follow-up** type, High priority, related to the client (`related_type 'Client'`), tag `price_review`, due 90 / 60 / 30 days before the lock ends; past dates skipped; lock ends in under 30 days (or already passed) = one task due today.
- Editing terms deletes the **open** price-review tasks of that client and recreates them; **completed ones stay** (the tasks table has no cancelled status).
- **Notifications are scanner-based here** (`useIntelligence`, every 30 min while someone is signed in), not event-based, so I extended that scanner: a price-review task due today gives a `price_review_due` notification to the person who has it; once overdue the existing overdue notification applies. **No pg_cron or DB function was built**, because it would not reach a person who is not signed in and the in-app scan already covers who is. The tasks already show in Tasks, the overdue count and the dashboard like any task. Say if you want a server-side job (I would write an idempotent function plus an optional pg_cron schedule for you to run).
- No email is sent. **Copy client message** (client page) opens an editable draft ("Dear <name>, as per our agreement the price for <company> will be revised from <date> to <price> per month/year, effective <Month Year> …") with a Copy button.

### Part 4 — Client page
- **Commercial terms** section: headcount, tier, recurring now / after the increase, OTC, start, lock, price review date + days left (amber within 90 days, red when passed and not applied), billing frequency with bill amounts, due days, advance, note.
- **Edit terms** (same form + calculator; saving writes history and recreates reminders; only people who can edit the client). A client with no terms shows "No commercial terms yet" and **Add terms** (same form, started from the client's headcount / monthly fee / OTC).
- **Billing schedule**: next 12 cycles (bill date, period, due date, amount; derived, not invoices). A cycle uses the increased amount when it **starts on or after** the review date; the first such cycle is highlighted "new price from here". If the lock is not a multiple of the billing frequency, the cycle that straddles the review date still bills at the old price.
- **Terms history** list (old → new values).
- **Apply price increase** (`apply_price_increase`): available from the review date (or any time to an Admin; the server enforces it). It supersedes the old version with a new one: every tier raised by the increase %, selected price = increased price, **start date = the review date**, a new lock period from there, OTC 0, history written, **open reminders cleared** (as specified; edit the terms to create reminders for the next review).
- **Clients list:** new **Price review** column (sortable; amber / red like the page; "No terms" when none) and a **Price review → Due within 90 days** filter (a passed, unapplied date counts as due). The Clients table has no column chooser in this app, so the column is always shown.
- Delete stays as today.

### Tests (Node, `t109` 46 logic tests + `t109s` 23 static tests, all pass; build and undefined-identifier lint clean)
Tier selection (below, exact, between, top, above, unsorted, blank); tier validation (empty, overlap, decimal, negative); increase and rounding (10%, half up, 0%, 7.5%); cycle amounts for 1 / 3 / 6 / 12 / custom months for MMC and AMC; calculator (full example, AMC contract value, headcount changes only the recurring price, no tier warning, required fields); review date including month-end clamping; reminder dates (far, past offsets skipped, under 30 days, exactly 30, exactly 90); editing removes only open reminders of that client; double conversion blocked; Lost needs confirmation; pre-fill from the lead; History summary text; client message; review state and the 90-day filter; billing schedule marker; module switch (nine modules, contacts redirects, turning it on restores). Static: nav files have no contacts, routes redirect, the SQL is transactional / idempotent / `array_append` only / RESTRICTIVE tenant policies / no open write policy / history append-only / RPCs SECURITY INVOKER and not callable by anon / CHECKs / server re-picks the price / hook untouched, one RPC call from the dialog, no secrets, no hardcoded px.

### Manual tests
1. Sidebar and mobile menu show exactly the nine modules plus Members / Modules / Settings; ⌘K has no Contacts; search hint has no contacts; dashboard quick actions have no Contact / Email.
2. Open `/contacts` and `/contacts/<id>`: you land on the dashboard.
3. Convert a Prospect to a Lead (unchanged). On the lead, **Convert to client**: add a second tier, 24-month lock, 10%, billing every 3 months; change the headcount and watch the tier, price and calculator move; a headcount above the top tier shows the warning and Confirm is disabled.
4. Confirm: you land on the client. The lead's History shows "Converted to client…" with the summary under your name, and the lead is Onboarded (hidden by the default Active filter; shown when you pick Onboarded).
5. Client page: terms, price review date and days left, billing schedule with the "new price from here" marker, history shows "Terms created".
6. Tasks: three price-review tasks (or fewer / one today when the lock is short), titled as specified, due 90 / 60 / 30 days before the lock end.
7. Edit terms: change the lock months; the open reminders move; complete one, edit again; the completed one stays.
8. Apply price increase (as Admin before the date; as a normal editor it is hidden until the date): price changes, history shows it, open reminders are gone.
9. An older client with no terms: "No commercial terms yet" + Add terms. Clients list: Price review column, the 90-day filter.
10. Convert the same lead again: the button is *View client*; a second tab shows the clear message. A Cancelled/Lost lead asks for the tick first.
11. Contacts off: edit a client (no Contact field), create a task / meeting (no Contact option), add a meeting attendee by typing an email.
12. Switch company: the terms, the Price review column and the History belong to the active company only.
13. Copy client message: the draft opens, can be edited, Copy puts it on the clipboard.

### Could not test
The real database: the migration, RLS and the three RPCs have never run (I wrote them against the existing policies and tested their text and the pure rules, not their behaviour; **run 050 and the manual steps 3–8 first and send me any error**). The browser (dialog layout, calculator feel, clipboard, redirects, filter). Notifications firing at the right time (the scanner runs in the app with a signed-in person). Concurrency (two tabs converting at once) beyond the unique index. A Manager / AGM / Employee permission pass on the new tables.

## 43. step111 — blank page on "Convert to client"

### Cause (reproduced)
`ConvertToClientDialog` renders `TermsFormFields`, which passed the **Recurring type** choice to `SegmentedField` as `[{ value, label }]`. `SegmentedField` takes `[[value, label], …]` and destructures each option as an array, so the first render threw `TypeError … is not iterable`. There was no error boundary anywhere in the app, so React unmounted the whole tree: a white page. It crashed on every lead, not only on odd data, and before the dialog showed anything. Reproduced in a Node render test (`t111`): the old option shape throws; the fixed form renders.
Not the cause (checked): the History renderer (a `note_added` entry with `metadata.body` renders like any note); the lead page with an Onboarded status and a linked client (status chip and *View client* button already handle it); Contacts references (none left in the dialog path); missing 050 (that is an async error, handled below).

### Fix
1. `TermsFormFields`: options are now `[['mmc', …], ['amc', …]]`.
2. **Error boundaries** (`components/ui/ErrorBoundary.jsx`): around the app routes (resets on navigation), the lead History, the Convert dialog (with a Close button) and the client Commercial terms section. They show a clear message, a **Reload** button and a "Details: <message>" line, and log to the console. Only render crashes reach them; API errors stay inline.
3. **Terms states:** loading placeholder, an inline error with **Retry**, and "No commercial terms yet" for missing or malformed terms (tiers that arrive as a string or null are parsed or emptied; the action buttons no longer assume the terms are computed).
4. **After Confirm:** the dialog waits for the function; a failure shows inline; it navigates only if the result carries a client id, otherwise it says so and stays.
5. **Migration 050 not run:** a missing function or table gives "The database is not ready for this yet: run migration 050_client_commercial_terms.sql in Supabase, then try again." in the dialog (and the terms read shows "No commercial terms yet" instead of an error). The Clients list already tolerated it.

### Tests and checks
`t111` (10): the repro; the form renders with a realistic lead, a null headcount, blank MMC/AMC, null OTC, an empty or null lead, empty tiers, blank strings and no covering tier; the calculator never throws on junk; tier parsing; missing-migration detection (and no false positive); the boundary shows the message, Details and Reload and passes children through. `t109` (46) and `t109s` (23) still pass. Build clean; undefined-identifier lint clean on every changed file.

### Manual tests
1. With 050 applied: Convert to client on a lead; the dialog opens (no blank page); confirm; you land on the client.
2. A lead with a blank headcount and blank MMC/AMC: the dialog opens, the calculator says to enter a headcount; fill it and Confirm.
3. A client without terms: "No commercial terms yet" and Add terms. An older client: same, nothing else changes.
4. Without 050 (or before running it): Confirm shows the "run migration 050" message in the dialog; the page stays.
5. Error boundary: temporarily add `throw new Error('test')` at the top of `ClientTermsSection`; the client page shows the small boundary message with Details and Reload and the rest of the page works; remove the line. Same on a route to see the full-page boundary; Reload reloads.

### Could not test
A real browser render (the Node test renders the form on the server; the dialog's Modal, the hooks and the live Supabase calls were not exercised), and the 050-applied conversion end to end (no database access).

## 44. step112 — 069 check for the 050 functions corrected · privileges made explicit in 050 · user_admin_log isolation in 049

- **Why the 069 check was wrong:** `save_client_terms` and `convert_lead_to_client` are SECURITY INVOKER and call `_write_client_terms` as the signed-in user, so `authenticated` must be able to EXECUTE it. The old rule forbade that. The "no grant" comment in 050 was also wrong, and `REVOKE … FROM PUBLIC` alone does not remove the direct EXECUTE grants Supabase's default privileges give `anon` / `authenticated`.
- **069:** the 050 RPC check now requires: all nine 050 functions exist; the four RPCs are not SECURITY DEFINER; `anon` and PUBLIC cannot execute any of the nine; `authenticated` can execute `convert_lead_to_client`, `save_client_terms`, `apply_price_increase`. Nothing forbids `authenticated` on `_write_client_terms`.
- **050:** new section 7c: `REVOKE ALL … FROM PUBLIC, anon` on all nine functions, `GRANT EXECUTE … TO authenticated` on all but the trigger function `client_terms_set_updated_at`. No function body or policy changed.
- **049:** adds `user_admin_log_tenant_isolation` (RESTRICTIVE, FOR ALL, `org_id = current_org_id() AND is_org_member(org_id)`, using and with check) before the existing SELECT policy.
- Not run anywhere. On your live database nothing needs to be re-run for the 069 fix (it is a read-only file); re-running 050 / 049 is optional and idempotent.

## 45. step113 — Opportunities disabled · converted leads leave the Leads section

### Run order
Run `supabase/clean-install/051_leads_converted_client.sql` in the SQL Editor (after 050). Idempotent, one transaction, pre-check first. It prints a NOTICE with the backfill row count ("linked N lead(s) to their client; M of them were set to Onboarded"). Then run `069_migration_state.sql` (four new `051` rows). No RLS, grant, role or `custom_access_token_hook` change. **Until 051 is run the app still works:** the Leads queries fall back to the old unfiltered query (the converted lead simply stays visible).

### Part 1 — Opportunities off (`src/config/modules.js`)
Removed from: sidebar, command palette (go-to and "New opportunity"), global search (and its hint text), dashboard quick action "New Deal", the default-module redirect map, the lead page "Convert to opportunity" and the Opportunity modal mounted on the lead and Leads pages, the client form's Opportunity picker (its query is no longer fetched), the stale-opportunity notification scan, and the Related-to choice on tasks/meetings (a task or meeting already linked to an opportunity still shows it). `/opportunities` and `/opportunities/:id` redirect to the dashboard. Tables, data, policies, `clients.opportunity_id` and all shared code are untouched. The settings default-module list already had no Opportunities.
**Analytics fallback (hidden, not replaced):** Total revenue, Avg deal size and Deals won tiles, and the Revenue chart, came only from won opportunities, so they are hidden (the lead-money tiles, Leads, Meetings, Task completion stay; the lead list widens). Team performance no longer queries opportunities: the deals, revenue and quota parts are hidden, and reps are ordered by meetings + tasks.

### Part 2 — converted leads
- **DB (051):** `leads.converted_client_id` (FK to clients, ON DELETE SET NULL), `leads.converted_at`, index `(org_id, converted_client_id)`; backfill from `clients.lead_id` (earliest client per lead) and set those leads to Onboarded; `convert_lead_to_client()` now also sets both columns in the same transaction (still SECURITY INVOKER, same signature, explicit REVOKE … FROM PUBLIC, anon / GRANT … TO authenticated; History entry unchanged).
- **One helper:** `src/lib/leadScope.js` (`notConverted`, `withNotConverted` with the missing-column fallback, `isConvertedLead`). Applied to: `getLeads` (this feeds the Leads list, Kanban, summary counts, next/previous, the Leads filters and their options, bulk selection and "all matching" delete, export, the leads store, and the Dashboard "my leads"/workspace widgets), `getLeadStageFacets` (Dashboard Lead Overview: stage counts), global search (leads group), the inactive-lead notification scan, and the prospect "link to a lead" picker.
- **Deliberately not filtered:** Analytics lead and conversion/win figures, `getLeadById` (direct link), and the importer's duplicate lookup. Status filter keeps its values; Onboarded now means Onboarded and not converted.
- **Import:** a company that matches a converted lead is skipped, reported as "already exists (converted to a client)".
- **Client deleted:** a `BEFORE DELETE` trigger on `clients` sets the origin lead back to Active (only if it is still Onboarded and linked to that client) and the FK then clears the link, so the lead reappears. This covers every delete path, no policy changed. The app reloads Leads after a client delete.
- **Pages:** the client page header button reads **Origin lead** (only when the client has a `lead_id`). A converted lead's page (opened by direct link or from the client) shows "Converted to client <name>" with an **Open client** button; Edit, the status menu and Convert to client are disabled. After conversion the app goes to the new client and refreshes Leads, Clients, tasks and the dashboard with the shared helper (as before).
- **Left out:** the optional "Include converted leads" filter (it would need a second query path for every count). Converted leads are reachable from the client.

### Tests and checks
`t113` (20): the filter in each place (list/counts source, stage facets, search, prospect picker), `getLeadById` unfiltered, fallback when 051 is missing, import skip of a converted lead (and when 051 is missing), module switch and route redirects, related-to options, no Opportunities entry in the nav files, and text checks of 051 (columns, FK, index, backfill, conversion sets both columns, trigger, REVOKE/GRANT, no policy change) and the 069 rows. Build clean; undefined-identifier lint clean on every changed file.

### Manual tests
1. Sidebar, mobile menu, Ctrl+K, global search, dashboard and lead/client pages: no Opportunities anywhere. A new task: Related to has no Opportunity.
2. Open `/opportunities` and `/opportunities/<id>`: you land on the dashboard.
3. Analytics: no revenue/deals tiles, no revenue chart; Team performance shows meetings and tasks.
4. Convert a lead: you land on the client; the lead is gone from the Leads list, Kanban, counts, search, Dashboard lead overview and a Leads export.
5. On the client, click **Origin lead**: the lead page opens with the "Converted to client …" banner; Edit, status and Convert are disabled; History shows "Converted to client".
6. Re-import the tracker with that company: skipped as "already exists (converted to a client)".
7. Analytics still counts the converted lead.
8. Delete the test client: the lead is back in Leads as Active.
9. Run 069: the four 051 rows are OK.

### Could not test
Migration 051 and the trigger (no database access): the text checks only; the backfill count is for you to read in the NOTICE. A browser run of the lead banner, Kanban and dashboard; the Analytics layout with the chart hidden.

## 46. Step 114: leads and clients data model, forms, commercial terms, reminders

### Run order
1. Run `supabase/clean-install/052_lead_client_extensions.sql` once (after 051). It is idempotent and transactional, with a pre-check. Read the NOTICE lines of the manager backfill (matched by assignee name / by owner_id / ambiguous left empty / still without a manager, for leads and for clients) and keep them.
2. Run `supabase/verification/069_migration_state.sql`. Expected: 368 previous rows + 108 new = **476 PASS, 0 FAIL** (count taken from the rows added, not from a run).

### What changed
- **Leads:** industry, address, pricing_mode, rate_per_employee, billing_start_offset_months, proposal_sent_date/version, assigned manager (id or name, never both), lost_reason/note. Form sections: Company / Contact / Source and owner / Interest / Offer / Proposal / Pipeline. Onboarded is not selectable (conversion only). Per employee: the form takes the rate, the app stores MMC = rate x headcount **at save time. MMC does not follow later headcount changes.**
- **Clients:** industry, address, assigned manager, subdomain, contract start/end, term (1 to 120). Removed from every client form and the convert dialog: client group, visit, registered PF/GF, fund management, signing ceremony, payment status, opportunity link (old columns stay in the database, the UI no longer uses them). Required in the form (nullable in the database): company, assigned manager, signing date, contract start, term, end date, modules, headcount, pricing. Term dropdown 12/24/36/Custom with no default; the end date follows start + term (clamped to month end, minus one day) until edited by hand.
- **Manual "Add client":** same form + terms through `create_client_with_terms` (one transaction), nothing prefilled, no lead touched. Conversion prefills from the lead.
- **Commercial terms:** per-employee pricing (cap, overage warning), one-time plan (must total 100) or waived, billing timing and start offset, price step (repeat / every N months / to be agreed), renewal mode (default mutual), VAT on software (5) and managed support (15), managed support fee, ITES exempt (informational only), notice periods, extras (informational only). Contract term/start/end are read from the client (single source), read-only in the terms dialog with a link to edit them. The tier table applies only to flat tier, a single tier is valid.
- **Calculator** (`src/lib/commercialTerms.js`): Without VAT / VAT / With VAT, half-up 2 decimals per line before summing, invoice schedule flagged invoiced/scheduled. Shown live in the terms dialog and on the client page.
- **Client page:** Contacts, Commitments, Documents (attachments bucket from 026; PDF, Word, images), Extras, Notes, each add/edit/delete, empty state when none.
- **Import:** template now has assigned manager, signing date, contract start, term months, contract end. Group, team lead and payment columns in an old file are ignored without error.

### Decisions to know about
- **"Other" manager (visibility limit, deliberate).** The existing client/lead RLS reads `owner_id` and the legacy `assignee` (profile name). Choosing a workspace member writes both `assigned_manager_user_id` and `assignee`, so visibility works. Choosing "Other" (free text) stores only `assigned_manager_name`: that person is not a user, so visibility falls back to the record's owner.
- **Advance % reconciliation.** The existing "advance %" column is kept. `billing_timing` ('advance'/'arrears') alone decides whether an advance-invoice reminder exists.
- **Reminders.** The 90/60/30 set is replaced by: price review (lock end minus 60 days; "Negotiate price increase with X" when to-be-agreed, else "Notify X of N% increase"), renewal (contract end minus 90 days), advance invoice (ONE task for the next invoice date, advance only, created by the scanner in `useIntelligence`), commitment (one per open commitment, by DB trigger; done/waived completes it). Idempotent per kind + client + due date. Existing open/completed tasks were not touched by the migration; open price_review/renewal tasks of a client are replaced the next time its terms are saved. I could not query which clients have terms or open price_review tasks, so run the read-only query below in the Supabase SQL Editor and keep the result (SELECT only, one row per client + open price_review/renewal reminder; clients with terms but no open reminder show empty reminder columns):

```sql
SELECT c.name                                                    AS client_name,
       EXISTS (SELECT 1 FROM public.client_commercial_terms t
               WHERE t.client_id = c.id AND t.status = 'active') AS has_active_terms,
       k.kind                                                    AS reminder_kind,
       k.title                                                   AS reminder_title,
       k.due_date                                                AS reminder_due_date,
       k.status                                                  AS reminder_status
FROM public.clients c
LEFT JOIN LATERAL (
  SELECT x.title, x.due_date, x.status, kind.kind
  FROM public.tasks x
  CROSS JOIN LATERAL unnest(ARRAY['price_review', 'renewal']) AS kind(kind)
  WHERE x.related_type = 'Client'
    AND x.related_id   = c.id::text
    AND kind.kind      = ANY (x.tags)
    AND x.status      <> 'Completed'
) k ON true
WHERE EXISTS (SELECT 1 FROM public.client_commercial_terms t WHERE t.client_id = c.id)
ORDER BY has_active_terms DESC, c.name, k.due_date NULLS LAST, k.kind;
```
- **Deletes.** Contacts and commitments are deleted through `can_write_client`; documents through `can_delete_client`.
- **Next follow-up** on the lead form is shown as a hint (no column was added).
- `npm run lint` is not runnable (the project has no ESLint config); an undefined-identifier lint was run with a scratch config instead (0 errors).

### Tests
`t114` (18): end-date maths and manual flag, required fields, manager helper (both columns / Other), RPC payloads, per-employee and waived payloads, advance-invoice planning, importer manager mapping and ignored old columns, text checks of 052 and 069. `t114c` (17): calculator tests 1 to 6 (Northwind figures, six-monthly +40%, to-be-agreed, per employee, managed support, end dates, plan not 100). `t113` (20) and `t109` (46, the module-count expectation updated for step 113) still pass. `npm run build` passes.

### Manual tests
1. New lead, pricing "Per employee", rate 100, headcount 250: saves with MMC 25,000; change headcount later: MMC unchanged.
2. Lead with Unlikely/Lost: reason and note appear; Onboarded is not in the status picker.
3. Convert a lead with Northwind figures (30,000 monthly tier, 250 heads, one-time 200,000, quarterly in advance, 24 months from 9 Dec 2026): per invoice 90,000 / 4,500 / 94,500; one-time 200,000 / 10,000 / 210,000; term 920,000 / 46,000 / 966,000; 8 invoices.
4. Clients > Add client: empty form, nothing prefilled, no lead changed; saving lands on the new client with terms.
5. Term dropdown has no default; pick 24 with start 9 Dec 2026: end 8 Dec 2028. Start 31 Jan 2027 + Custom 1: 27 Feb 2027. Edit the end by hand, change the term: end stays.
6. Managed support 10,000 at 15%: VAT 1,500, with VAT 11,500 per invoice line.
7. One-time plan not totalling 100: rejected in the form and by the RPC.
8. Reminders: saving terms creates price review and renewal tasks; advance billing creates ONE advance-invoice task; a commitment due date creates a task, marking it done completes it.
9. Client forms and the convert dialog no longer show client group, visit, PF/GF, fund management, signing ceremony, payment status, opportunity link.
10. Older clients still open and edit (missing dates show empty).
11. Import a file with the old Team Lead / Client Group columns: no error, those columns ignored.
12. Run 069: all 052 rows PASS.

### Could not test
Migration 052 and all RPCs (no database access; text checks and a read-through only); the backfill counts; the browser rendering of the new forms; the file upload in Documents. Step 115 (full redesign) is not started.

## 47. Step 115: screens rebuilt from design-reference/ (PARTIAL: stopped at a clean boundary after the five lists)

UI only. No SQL, RLS or RPC change. Nothing was committed or pushed.

### Where README and the prompt disagreed
`meetings-list.html` draws Yes / Maybe / No / No reply per meeting row (README "Behaviour changes"). There is no data behind those answers yet, and the prompt forbids drawing them (Step 116), so the Meetings list shows **no answer chips**. I followed the prompt. The Agenda in the dashboard likewise shows no "2 yes" text.

### Done (builds, tests pass; NOT visually checked in the app, see "Could not test")
1. **Foundation.** Tokens retuned in `src/index.css` (page #F4F6F7, borders, text ramp, accent teal #0E7C6B / hover #095A4D / soft #E3F3F0 / soft text #0B6556, 12px cards, 44px controls, 224px sidebar, 12px table cell padding). The existing theme mechanism was kept, so every screen picks the tokens up. Light sidebar with soft-teal active item, 56px top bar with org name and a "Notifications" label. Shared pieces restyled once: `ViewHeader` (title row, tabs slot, search and filters), `FacetChips` (pill tabs with counts), `Segmented`, `DataTable` (card, white header, keyboard-focusable rows).
2. **Auth** (sign-in, forgot, reset, accept invite, forced password change all share `AuthLayout`): 16px card, 48px controls, "Show / Hide" text toggle, darker labels, circled rule ticks with a screen-reader "Met / Not met", "Accord CRM" footer. Auth logic untouched.
3. **Dashboard**: calendar + Agenda only (`ActivityCalendar.jsx` rewritten, helpers in `src/lib/calendarView.js`). Chips in the cells (task blue, meeting teal, overdue red, "+N more"), legend and Pending / Completed / Overdue / Cancelled counts from real data, Agenda with today row and overdue-by-N-days headings. A task or meeting opens its full page.
4. **Lists**
   - Leads: status tabs (Active default, Paused, Unlikely, Lost, All) with counts from the real, non-converted lead list; Status dropdown removed; "Assigned manager" filter.
   - Prospects: category pills moved into the header, sort select moved to the filter row, raw error text removed.
   - Clients: tabs with counts; columns Client, Assigned manager, Modules, Headcount, Monthly ex VAT, Billing, Contract end, Price review, Status; Group, Payment and Signed columns and the Group / Payment / Pricing filters are gone; new Billing filter and a "No terms yet" price-review option; "N of M clients have no commercial terms yet" banner; row menu removed (Edit / Delete are on the client page, still gated by the same permissions). Monthly uses the active terms when there are any, else the old pricing fields.
   - Tasks: grouped by due date, overdue on top, complete circle, related record, priority, due text ("3 Dec, 6 days overdue"), assignee. Row opens `/tasks/:id`.
   - Meetings: Upcoming / Past / Cancelled tabs (kept in the store, so Back returns to the same tab), grouped by day, type chip, no answer chips.
5. **Full pages instead of drawers.** `useDetailRedirects` (mounted once in AppLayout) turns every `openDetail(id)` on the task and meeting stores (calendar, search, command menu, related lists, notifications) into `/tasks/:id` or `/meetings/:id`. `TaskDetailPanel` and `MeetingDetailPanel` are no longer mounted on any page. Lead and client rows already navigated to `/leads/:id` and `/clients/:id`; filters live in stores and scroll is restored on Back for Leads and Clients.

### NOT done (remaining, in this order)
- **Detail page layouts** (lead-detail, client-detail, task-detail, meeting-detail): the routes, loading / not-found / error states and permission checks already exist (`*RecordPage.jsx`) and take the new tokens, but the layouts are NOT rebuilt to the designs (lead stepper and Offer / Proposal / Status cards, client summary tiles and Overview / Terms / Billing / Commitments / Documents / History tabs, meeting attendees as a plain list).
- **Notifications** (one overdue notification per task, grouped by day, inline actions) and **Analytics** (Overview / Leads / Clients / Activity tabs, Team tab removed): untouched.
- **Meeting form** slimmed to Title, Related to, Date, Time, Duration (30), Type, Where, Link or address, Attendees, Agenda: untouched.
- **Dead code**: not removed. Unrouted since step 113 / before: `ContactsPage`, `OpportunitiesPage`, `OppRecordPage`, `ContactRecordPage` and their components; `TaskDetailPanel`, `MeetingDetailPanel`, `NotificationDetailPanel` are unmounted (the last still mounted on Notifications). Delete only after the screens above are done.

### Data gaps
- Meeting invitation answers (Yes / Maybe / No / No reply): no data, not drawn (Step 116).
- Leads: "Proposal date" and "Next follow-up" columns drawn as optional in the design are not added (no column was added in 052 for next follow-up).
- Agenda subline "Task · <person>" uses the related type, else the assignee name.

### Tests
`t115` (11): calendar grid and date-only maths, item kind, day headings, agenda sublines, task grouping and due text, meeting tabs / counts / grouping, client billing label / filter / monthly-from-terms, detail path. `t109` (46), `t113` (20), `t114` (18), `t114c` (17) all pass unchanged. `npm run build` passes; undefined-identifier lint: 0 errors.

### Manual tests (what is built)
1. Sign in, forgot-password, set-password (invite and forced change): card, 48px fields, Show / Hide, rule ticks; the must-change-password gate still blocks the app.
2. Dashboard: month title, legend and four count chips; Agenda lists today and every day with items, overdue days in red; click a day to narrow the Agenda, "Show month" returns; click a task or meeting: its full page opens; browser Back returns to the dashboard. "+ Meeting" and "+ Task" open the existing forms. At 1024 px wide the month grid hides and the Agenda stays.
3. Leads: tabs show real counts; Active is the default; a search still finds Paused and Lost leads; converted leads are absent; Mine / All; Import and Export work; click a row, then Back: same tab, filters and scroll.
4. Prospects: category pills with counts, status filter, sort select, Columns menu, pagination, Make lead.
5. Clients: no Group / Payment / Signed columns; Billing and Contract end come from the terms; "Add terms" chip and the banner for clients without terms; filters Module, Assigned manager, Billing, Price review (including "No terms yet"); row opens `/clients/:id`; Edit and Delete exist only on the client page and only for people who had them before.
6. Tasks: groups (Overdue first), complete circle toggles without opening the page, click a row: `/tasks/:id`; Back keeps the tab.
7. Meetings: tabs Upcoming / Past / Cancelled with counts, grouped by day, click a row: `/meetings/:id`; no answer chips anywhere.
8. Global search or Ctrl+K on a task or meeting: lands on the full page, no drawer.
9. Keyboard: Tab reaches every list row, Enter opens it; focus ring visible.

### Could not test
No browser session against the app (it needs a signed-in Supabase session, which I do not have). I viewed the 15 design files as screenshots but did **not** visually compare any rebuilt screen to its design: all screens are marked "not visually checked". 1280 and 1024 px behaviour is from the classes only.

## 47b. Step 115b: make the app look exactly like design-reference/ (in progress, Batch 1 done)

### How to run the design diff
- `npm run design:diff` (all 33 screens) or `npm run design:diff sign-in dashboard` (named screens).
- It starts `vite --mode design` on port 5199 (or reuses one), drives the installed Microsoft Edge/Chrome through `playwright-core` (devDependency, no browser download), pins the browser clock to Wed 9 Dec 2026 (the day every design was drawn on), and screenshots `design-reference/<screen>.html` and the real app at `/__design/<screen>` at 1440 px.
- Output (git-ignored): `design-diff/<screen>.side-by-side.png` (design left, app right) and `design-diff/<screen>.diff.png` (red = different). The table prints a mismatch percentage; a pixel counts when its colour differs by more than a small tolerance.
- `npm run design:serve` opens the same fixture app for a browser: `http://localhost:5199/__design/dashboard` (add `?guest` for signed-out screens).
- The harness is dev only: the fake Supabase client (`src/dev/design/fakeSupabase.js`), fixtures (`fixtures.js`), screen map (`screens.js`) and per-screen steps (`actions.js`) live in `src/dev/design/`, are swapped in only by `--mode design` (see `vite.config.js`), and are absent from `npm run build` (checked: no match in `dist/`).
- A screen is only called done when the side-by-side image has been looked at.

### Batch 1 manual checklist (tokens, shell, menus, states, teal)
1. Sidebar: 224 px, white, text-only items (no icons), Workspace / Administration labels (Administration only for Admin, as before), active item soft teal and bold, user block at the bottom with soft-teal initials. No search box, no company badge, no collapse button, no logout icon.
2. Top bar: title (bold 16 px) and the company name beside it in muted 13 px; "Notifications" text and the avatar on the right.
3. Click "Notifications": bell menu (Mark all read, up to three recent rows, See all notifications goes to /notifications).
4. Click the avatar (top bar or sidebar): company and user menu; company rows only if you belong to 2+ companies; Settings; Sign out.
5. Ctrl+K: search palette (Esc closes). Records first, then "Go to". There is no visible search button: search is keyboard-only.
6. Sign-in: subtitle, teal underlined "Forgot password?", "Password" placeholder, no arrow on the button, two-line help text, footer "Accord CRM".
7. Buttons are 44 px, radius 8; chips are pills; focus rings are teal; no blue or purple anywhere (blue/indigo/sky/cyan classes now render as the teal ramp, purple/violet as grey).
8. Empty / loading / error / not-found cards, the delete confirm and toasts exist as shared components (`src/components/ui/StateCards.jsx`, `ToastHost.jsx`, `toast.success()` / `toast.error()` in `src/stores/toastStore.js`). They are wired to every list and detail page in Batches 2 and 3.

### Batch 2 manual checklist (sign-in, forgot / set password, dashboard, five lists)
1. Lists share one header: 22 px title with a baseline count, All / Mine segment, 44 px buttons without icons, pill tabs with counts, search + drop-downs (the small ▾ at the right), then a card with a pale header row (12.5 px, semibold, muted) and 1 px row dividers. No vertical cell borders, no header icons; the sort arrow only shows on the column being sorted.
2. Leads: columns Company, One time, MMC / AMC, Source, Priority. **Proposal date** is a new optional column (Columns menu, off by default, sortable), nothing for next follow-up. Note under the table. Avatars use the six soft colour pairs, chosen from the name, so a company keeps its colour.
3. Prospects: default columns Company, Category, Status, Comments (Contact and Phone moved into the Columns menu). Comments shows the count and the prospect's own Comment text; there is no "latest comment text" in the list query. "Make lead" link on every row that can still be converted (the row menu keeps Open, Edit, Link, Delete). Pagination sits inside the card. Sort option reads "Company A to Z".
4. Clients: amber banner, "Add terms" chip, status chips in the design colours; footer totals use the Monthly figure the column shows (terms first). The banner link filters to clients with no terms.
5. Tasks: new **Related to** filter (a related type, or None for tasks without a record). Status tabs are plain text, the Overdue tab is red. Group headers, complete circle, 28 px assignee circle.
6. Meetings: new **Related to** filter (same idea). Every meeting type is the same soft-teal text chip: the word is the information. No answer chips.
7. Priority chips: Low grey, Medium amber, High and Urgent both red (the word tells them apart).
8. Tests: `t116` (avatar tone, Related-to filters on tasks and meetings, type chips, sort label) next to t109, t113, t114, t114c, t115.

### Batch 3 manual checklist (the five detail pages)
1. /leads/:id, /clients/:id, /tasks/:id, /meetings/:id, /prospects/:id are full pages inside the app shell (breadcrumb 'Leads / Name', 20 px gap, 32 px side padding). The old master-detail rail with Prev/Next is gone on leads, clients and prospects (owner decision); Tasks keep Previous / Next as drawn.
2. Open each page from the list, press refresh, and paste the link in a new tab: it loads by id. A wrong or deleted id shows the plain not-found card with a link back to the list. The breadcrumb link returns to the list with its saved tab, filter and search.
3. Lead: header card with Log follow-up, New meeting, Convert to client and a '…' menu (Edit, Email, Delete, same permissions); stepper Prospect > Lead > Client; About, next follow-up, History (note box, Add note, Log follow-up), Offer, Proposal ('Record a new version' opens the edit form), Status with Change. Unlikely or Lost opens a small reason dialog. Onboarded is not selectable. History uses a teal dot for events and grey for notes; every event type is readable text.
4. Client: header with dates and progress bar, four stat cards, tabs in the URL (?tab=): Overview (details, extras, notes, Edit client, Delete), Terms (terms grid, Totals Without VAT / VAT / With VAT, invoice schedule, apply price increase, copy message, terms history), Billing, Commitments, Documents (upload and download), History. Right column: Assigned manager with Change, Contacts, Modules, Open commitments. A client with no terms shows no stat cards and 'No commercial terms yet'.
5. Task: status cards, description, related card with Open (lead, client, meeting), timeline with notes and follow-ups, Previous / Next, Mark complete (Reopen when done). Meeting: plain attendee list (no answers, no invitation text), Join, Reschedule (opens the edit form), Cancel, Mark as completed, outcome notes, follow-up tasks, calendar sync card. Resend, answer chips and the Reminders card are left out until Step 116.
6. Prospect: About card shows phone and headcount; Website and Email appear only when the About text carries 'Website: ...' / 'Email: ...' (display only, lib/prospectAbout.js, nothing is stored differently). Comments add, edit and delete are untouched.
7. Tests: t117a (lead helpers), t117b (client view), t117c (task and meeting), t117d (relativeTimeLong), t118a (About split).

### Batch 4 manual checklist (forms and dialogs)
1. Lead form: /leads/new and /leads/:id/edit are full pages (Company, Contact person, Source and owner, Interest, Offer, Proposal, Pipeline status). Save is always enabled; pressing it with problems shows red text and a red border next to the field. Per employee pricing asks for headcount and the total is derived (one-time + 12 x monthly). Reason and Note only for Unlikely or Lost. Cancel after a change asks 'Discard your changes?'.
2. Client form: /clients/new and /clients/:id/edit. Term has no default; end date = start + term minus one day until edited by hand (Recalculate brings it back). Totals use the existing calculator: 200,000 one-time + 30,000 monthly, 3 months in advance, 24 months, VAT 5% shows per invoice 90,000 / 4,500 / 94,500 and whole term 920,000 / 46,000 / 966,000. One-time plan must total 100; Waived gives 0 / 0 / 0. Contacts, commitments, extras and notes work as in Step 114; documents are added on the client page after saving.
3. Convert dialog: what carries over, manager, headcount, signing date, contract start, term, end date; then the terms dialog (Save terms and convert). Terms dialog: same fields and totals; saving writes the history line and refreshes reminders as before.
4. Task and meeting dialogs: single-page task form; slim meeting form (Title, Related to, Date, Time, Duration 30, Type, Where, Link or address, Attendees, Agenda) with 'Save meeting'. CRM users go to participants, pasted emails to attendees as before; nothing is sent. Related to searches leads, clients and prospects.
5. Prospect dialogs and import: Add prospect (company, category, headcount, phone, notes; Contact and Designation under More details), Manage categories (add, rename, archive, delete only when empty), the three-step import for leads, clients and prospects with the duplicate choice (Skip it / Import anyway). Old Group, Team lead and Payment columns are ignored without an error.
6. Shared: Modal has a 16 px radius, 26 px padding and a right-aligned footer; FormKit errors are #B42318 text with a red border.
7. Tests: t118b (client form rules), t118c (task and meeting forms) and all earlier tests.

### Batch 5 manual checklist (notifications, analytics, members, modules, settings)
1. Notifications: grouped by day (Today, Yesterday, Earlier), tabs All, Tasks, Meetings, Clients, Leads, System (Deals is gone). Each task shows ONE overdue row with the day count worked out from the task's current due date; a completed or rescheduled task drops out. Open, Reschedule and Mark done appear when the task is loaded. Mark all read and Clear read work. Daily duplicate rows are still CREATED in the browser: runIntelligenceScan in src/hooks/useIntelligence.js calls notifyOverdueTask (src/services/notificationsService.js), which inserts a new task_overdue row per overdue task per day for every user who opens the app. Fix at the source later (update the existing row, or skip when an unread row exists).
2. Analytics: tabs Overview, Leads, Clients, Activity (?section=); no Team tab, no rankings, no revenue (it came only from Opportunities). Every chart is a labelled bar with its number. Lead pipeline value now counts active leads only; a lead with no source reads Not set.
3. Members (Admin only): Team table with Role, Department, Manager, Status and a row menu (Change role, Edit details, Reset password, Deactivate or Activate). Add member: Send invitation link (create-invite) or Create with temporary password (create-user), shown once. Invitations: New link (a fresh one-time link; an old link cannot be copied because only its hash is stored) and Revoke. Roles tab keeps its content. Role chips: Admin green, AGM and Manager teal, Employee and Executive grey, each with the word.
4. Modules (Admin only): Add, Rename (asks first, with counts) and Remove. A module in use is archived, an unused one is deleted; archived modules stay in the list with Restore.
5. Settings: left rail (You: Profile, Notifications, Appearance, Security, Preferences; Workspace: Company, Integrations). Profile has no Change photo (no upload exists). Security: password change with the shared rules (10 characters, not your email, not your name, not a common password, different from the current one) and This device / Sign out. The old two-factor, login-email and auto-logout preferences are not shown. Integrations: one row per connection (Gmail, Google Calendar, Outlook Mail, Outlook Calendar).
6. Batch 4 follow-ups: One payment / Instalments / Waived (default One payment, instalment boxes only for Instalments), Documents hint on New client, Price is revised / Price stays the same, custom-modules box on the lead form, 24-hour meeting time (09:00), Add prospect Save always enabled, Delete disabled with a tooltip for non-empty categories, import error 'Row 2: name is empty.'.
7. Tests: t119f (notifications), t119g (analytics), t119h (members), t119i (password change), t118e (24-hour time).

### Final per-screen manual checklist (all 33 design files)
Open each screen at 1440 wide next to its design file (npm run design:diff does this; dev only, vite --mode design).
- Auth: sign-in, forgot-password, set-password (4 real rules plus Sign out).
- Dashboard: month calendar and agenda only.
- Lists: leads, prospects, clients, tasks, meetings (Related to filter on tasks and meetings; Proposal date optional on leads).
- Details: lead, client, task, meeting, prospect (full pages; deep link after refresh; not-found card for a wrong id).
- Forms: lead-form and client-form (full pages), task-form and meeting-form (dialogs).
- Dialogs: convert, terms, prospect dialogs, import.
- Other: notifications, analytics, members, members-invitations, add-member-dialog, modules, settings (3 screens), menus-search-bell-company, states.
- Not built until Step 116: meeting invitations and Yes / Maybe / No answers.

### Batch 5 follow-ups and known items
1. Appearance no longer offers accent colours: the system is always teal (a saved accent value is ignored). src/index.css still defines the unused blue, purple and orange ramps; they can go in a later clean-up.
2. Integrations: one row per provider (Google, Microsoft), each with a Mail line and a Calendar line and a Connect or Disconnect button for each.
3. Modules: small up / down buttons on each active row reorder the list (this changes the order in the pickers).
4. Add member: Department and Manager are offered only for 'Send invitation link' and are sent to create-invite; they are hidden for 'Create with temporary password'.
5. Overdue notifications are fixed at the source: notifyOverdueTask (src/services/notificationsService.js) now updates the existing task_overdue row for the task (text, day count, created_at) instead of inserting a new one each day, and marks it unread only if it had been read before today. Old duplicate rows are not deleted; the UI dedupe (src/lib/notificationsView.js) stays. Test: t120l.
6. Settings: the 'Deal won' toggle is gone and the Company field reads 'VAT ID'. A 'Deal updates' toggle (deals won, lost or moved) is still in the In-App notification settings.
7. KNOWN ITEM, left on purpose: lead stage colours (STAGE_COLORS in src/stores/leadsStore.js: New blue, Contacted indigo, Qualified teal) all render teal after the colour remap. The stage feature is hidden behind a flag, so nothing shows it today. Fix them when the stage feature is switched on. The opportunities store has the same leftover classes (Opportunities is off).
8. Dead code: 62 unreferenced files are listed in delete-dead-code.ps1 in the repo root (run it, then delete it). The Node tests t109s and t113 skip a file that no longer exists.
9. Tests added: t120j (integrations grouping, accent), t120k (modules order, invite payload), t120l (overdue notification update).

## 48. Step 116: meetings engine (Batch 1 done: data and slim form; Batches 2-4 not started)

Goal of the whole step: meeting invitations with a calendar file, answer links, reminders, outcome and follow-up, all sent over SMTP
through one shared helper (`supabase/functions/_shared/mailer.ts`, provider chosen by the secret `MAIL_PROVIDER`). **Batch 1 sends no email.**
It only makes the data and the form ready. Never assume a team size, per-person ownership or rankings.

### What Batch 1 changed
- **SQL (run by the owner): `supabase/clean-install/053_meetings_engine.sql`.** Run after 052. Safe to re-run. 052 is untouched.
  - `meetings` gains `ics_uid` (stable, frozen by a trigger), `ics_sequence` (starts 0, +1 by trigger on every calendar-visible change:
    title, start, end, place, link, agenda, or Cancelled), `outcome_notes`, `starts_at` / `ends_at` (UTC, computed from date + time + `timezone`, default Asia/Dhaka, + `duration_mins`).
  - New table `meeting_attendees`: `kind` user|external, `user_id`, `email`, `name`, `legacy`, `rsvp` pending|yes|maybe|no, `rsvp_at`,
    `rsvp_token_hash`, `rsvp_token_prev_hashes`, `token_expires_at`, `last_invited_at`, `last_invite_sequence`, `last_send_error`.
    `org_id` + `fill_org_id()` + RESTRICTIVE `meeting_attendees_tenant_isolation` + `current_org_id()` / `is_org_member()`.
  - **The browser can only read (not the token columns), add (a fixed column list) and delete.** No update, so it cannot set an answer, a token or a send result.
  - **Token rule (owner decision A):** only the hash is stored; every send (first invite, resend, reschedule) makes a NEW raw token, stores its hash and moves the old hash to
    `rsvp_token_prev_hashes`, so the old link stops working and the RSVP page (Batch 3) can say "this link was replaced by a newer invitation".
    `token_expires_at` = meeting end + 7 days. Functions `meeting_attendee_rotate_token()` and `meeting_rsvp_lookup()` are for the service role only.
  - **Backfill (owner decision B):** each name in `meetings.participants` is matched (case-insensitive, trimmed) to ACTIVE members of that meeting's company.
    Exactly one match with an email gives a CRM-user attendee; none, several, or no email gives a legacy attendee (name only, no email, never mailed). No guessing.
    The counts and the unmatched names print as NOTICEs. `meetings.attendees` (the older typed-email list) is NOT copied: it is shown as a read fallback and adopted when that meeting is edited and saved.
  - "Meetings SELECT — role-scoped" is replaced by the same policy plus one branch: a CRM user who is an attendee can see the meeting (`is_meeting_attendee()`), because `participants` is no longer written.
- **Run order for the owner:** (1) `supabase/verification/053_backfill_preview.sql` (read only, before) - shows what the backfill will do; (2) `053_meetings_engine.sql`; (3) `supabase/verification/053_meetings_engine_state.sql` (read only, after) - every row should say PASS; the INFO rows list the legacy names.
- **App:** one attendee picker (CRM users and typed emails: format checked, lower-cased, de-duplicated, also against a CRM user with that address) saved to `meeting_attendees` by `useCreateMeeting` / `useUpdateMeeting`.
  `participants` and `attendees` are no longer written. If the meeting saves but the attendees fail, the dialog says so and its button becomes Close (a retry would create the meeting twice).
  Detail page lists the rows, falls back to the older data, shows "No email on file" for a name-only person, and hides the calendar-sync card when someone on the meeting can be emailed.
  "New meeting" from a lead pre-fills the lead as an attendee only if the lead has an email.
- **Tests:** `t121a` (attendee rules: normalise, dedupe, diff, legacy fallback, columns the browser may write), `t121b` (RSVP token rule: every token new, old link "replaced", expired, invalid, newest 20 kept).

### Manual checklist (Batch 1)
1. Run the preview, then 053, then the verification query. Every check row is PASS. Write down the legacy names from rows 51-52.
2. New meeting: add a CRM user (search by name or email) and a typed email; type the same email in capitals - "That address is already added."; type `abc` - it is refused. Save. Open the meeting: both people are listed.
3. Edit that meeting: both chips are there. Remove one, save: only that person is gone. Reload: still gone.
4. Open a meeting made before this step that had emailed attendees: they are shown. Edit and save without changes: they are now stored as attendees (check `select * from meeting_attendees`).
5. Open an old meeting that had only participant names: matched people show with their email, others show "No email on file". Nothing is sent to anyone (Batch 1 sends nothing).
6. A CRM user who is only an attendee (not the organizer): signs in and sees the meeting in the list.
7. Two companies: a user in company B cannot see company A's attendees (`select count(*) from meeting_attendees` as that user).
8. The calendar-sync card still shows on a meeting that has no attendee who can be emailed, and is hidden on one that has.

### Not verified by me
- 053 and both read-only scripts were run only in an in-memory Postgres stand-in (PGlite) with the Supabase pieces (auth.uid, current_org_id, memberships, roles) stubbed, never on a real Supabase project.
- The two-company isolation test (item 7) and the "attendee can see the meeting" policy against the real `get_visible_profile_ids` need a real project.
- The design shows two hint lines under "Link or address" and "Attendees" and the button "Save and send invitations"; they are left out until Batch 2 because they promise emails (the button stays "Save meeting").

### 48b. Step 116 Batch 2: invitations and the calendar file (built; the real send is UNVERIFIED until you confirm it)

**SQL (separate file, run after 053): `supabase/clean-install/054_meetings_engine_invites.sql`**, then `supabase/verification/054_meetings_invites_state.sql` (read only, every row PASS).
- Block A removes the browser's delete policy and grant on `meeting_attendees` (removal now goes through the function, which cancels first).
- Block B adds `last_invite_method` and `last_invite_key` (written only by the function).

**Mail provider.** All meeting email goes through ONE helper, `supabase/functions/_shared/mailer.ts` (SMTP via nodemailer; `send(message)` is the only door, so OAuth or per-company senders can replace it later). Provider presets: zoho `smtp.zoho.com:465` SSL, gmail `smtp.gmail.com:465` SSL, outlook `smtp.office365.com:587` STARTTLS, custom (host and port from secrets). Errors are typed: `not_configured`, `auth`, `relay_denied`, `rate_limited`, `network`, `invalid_recipient`, `unknown`. Existing invite emails: none exist (the invite functions return a link and send nothing), so no secret needs renaming.

**Secrets to create** (Supabase, Edge Functions): `MAIL_PROVIDER` (zoho), `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`; optional `MAIL_HOST` / `MAIL_PORT` (Zoho regions, e.g. `smtp.zoho.eu`). `APP_URL` must already exist: the Yes / Maybe / No buttons are built from it. `MAIL_FROM_ADDRESS` must be the mailbox itself or one of its aliases.

**Functions.** `send-meeting-invites` (`sync` / `resend` / `cancel`) and `mail-test` (TEMPORARY: an Admin sends one test email to their OWN address; removed in Batch 4 when the Settings card replaces it). Both `verify_jwt = true` (config.toml). Neither is deployed by a push.

**What the function does.**
- A new meeting: every attendee with an email gets an invitation (a calendar file, METHOD:REQUEST, the meeting's stable UID, SEQUENCE, UTC times, ORGANIZER = MAIL_FROM_ADDRESS), one after another with a 0.4 s pause.
- Changed meeting: people already invited get an updated invitation with the higher SEQUENCE. Their answer is reset to pending only if the start, end or place changed.
- Adding a person later invites only that person. Removing a person sends them METHOD:CANCEL (SEQUENCE above what they had), then deletes the row. Cancelling the meeting sends METHOD:CANCEL to everyone who was invited. Deleting a meeting that people were invited to cancels it first and refuses to delete if a cancellation could not be sent.
- A completed meeting, a meeting with no date and time, a meeting already over, and name-only people are never mailed.
- Every send or resend makes a NEW token (stored as a hash; the old link becomes "replaced"). The email is sent BEFORE the token is stored, so a failed send never breaks the link the person already has.
- A failed email is written to that person's `last_send_error`, named in a message after the save, and shown on the meeting page as "Not sent" with a Retry button. It never fails the save. Resend is allowed once a minute per person (checked in the function).
- The email body says "Please reply with these buttons so your answer is recorded in the CRM." directly above Yes / Maybe / No; the buttons open `APP_URL/meeting-rsvp?t=<token>&a=yes|maybe|no`, a placeholder page ("RSVP coming soon", records nothing) until Batch 3.
- A History line (meeting updated: sent invitations / rescheduled / cancelled) is written on the meeting and its related record, in the same way the existing "scheduled meeting" line is.

**Tests:** `t122a` (calendar file: UID, SEQUENCE, CANCEL, UTC, folding, escaping), `t122b` (provider choice from secrets, error classification, send), `t122c` (who gets which email: invite, update, reschedule, resend limit, remove, cancel; email wording; HTML escaping), `t122d` (real nodemailer builds a message with a text/calendar part, method=REQUEST / CANCEL; needs nodemailer installed, so it is not in the repo run).

**Manual checklist (after deploy).**
1. Run 054 and its check. Set the secrets. Deploy both functions. Run the test email (below). It arrives at your own address.
2. New meeting with your Zoho address and one Gmail address as attendees: "Save and send invitations". Both receive one email with Yes / Maybe / No and a calendar file. Open the Zoho and Gmail calendars: the event is there at the right local time.
3. Press a button in the email: the "RSVP coming soon" page opens and nothing is recorded.
4. Change the time and save: both get an updated invitation; the calendar entry MOVES (it is not duplicated). Change only the title: the entry updates, and answers stay.
5. Add a third person and save: only that person is emailed.
6. Remove a person and save: they get a cancellation and the event disappears from their calendar.
7. Cancel the meeting: everyone invited gets a cancellation.
8. Break MAIL_PASS on purpose, edit a meeting, save: the save works; the message names who was not sent to; the meeting page shows "Not sent" with Retry; after fixing the secret, Retry sends it.
9. Press Resend twice within a minute: the second is refused with a clear message.
10. A person with no email (name only) never gets anything and shows "No email on file".

**Not verified by me.** Everything that needs a real mailbox or a deployed function: the SMTP connection from Supabase (Supabase may block outbound ports 25 and 587 from Edge Functions; 465, which Zoho and Gmail use, is expected to work; Outlook on 587 may NOT), whether Zoho / Gmail / Outlook show the invitation as a calendar event, and that an update and a cancel REPLACE the same event. The function itself was not type-checked or run (no Deno here): only its pieces are tested in Node and its imports and syntax were checked with esbuild. Outlook is unverified.

---

## 48c. Meetings engine, Batch 3: answer links (RSVP) — step 116

**Run order:** 053, 054 (done), then **055** `supabase/clean-install/055_meetings_rsvp.sql`, then `supabase/verification/055_meetings_rsvp_state.sql` (every row PASS).

### What it is
- **Page:** `/meeting-rsvp?t=<token>&a=yes|maybe|no` is a public React route (no sign-in, no sidebar; the auth card). Edge Functions cannot serve HTML on supabase.co, so the page lives in the app.
- **Function `meeting-rsvp`** (verify_jwt = false, JSON only; CORS = APP_URL, plus APP_URL_ALLOWED if set):
  - `GET ?t=` returns state (current / replaced / expired / cancelled / invalid), title, time, status, the person's own answer and name. Nothing about other attendees, no emails, no tokens. **A GET never records anything** (the `a` in the link is read only by the page, to pre-select a button).
  - `POST {t, a}` records the answer. Only the page's Confirm button calls it. It writes only while the token is still the CURRENT one (a send a moment earlier wins).
  - Token check = `meeting_rsvp_lookup(hash)` (053). Precedence: invalid, cancelled, replaced, expired, current.
  - Failed lookups (unknown or malformed token) are counted per IP in `meeting_rsvp_failures`; 10 in 10 minutes gives 429 for that IP. Replaced / expired / cancelled are not failures.
- **A "No" never cancels the meeting.** The function's only write is the attendee's own row (rsvp, rsvp_at).
- **Meeting page:** per-person chip (Yes green, Maybe amber, No red, No reply grey), count chips, the "Answers come from…" line. Refetches every 30 s while open (no realtime). Chips show only for people who can answer (stored attendee, has email, was sent an invitation). The organizer is not an attendee row, so no answer is drawn for them. Resend shows only for someone who has not answered (the design); Retry still shows for a failed send.
- **History:** a line is written when an answer arrives (not when the same answer is repeated), and for invitations sent / rescheduled / cancelled. It goes on the related lead / client / opportunity when there is one, otherwise on the meeting. The lead and client History table shows these as quiet system lines (`metadata.engine = true`).
  - **Batch 2 bug fixed here:** Batch 2 wrote its History lines on the meeting, and invalidated the wrong cache key, so they never appeared on the lead's History tab. Lines written before this batch stay on the meeting only.

### Deploy
```
npx supabase functions deploy meeting-rsvp --project-ref gopcrwrprpfcieljdyjt --no-verify-jwt --use-api --yes
```
Then push the frontend to Vercel (the page and the meeting-page chips are frontend code). Until pushed, the email buttons open the old "RSVP coming soon" page.

### Manual checklist
1. Create a meeting with a Gmail and a Zoho attendee. Open the email, press **Yes**. The page opens with Yes selected and **nothing recorded** (meeting page still says No reply).
2. Press **Confirm my answer**. Page says "Thanks, you replied Yes". Within 30 s the meeting page shows Yes 1 and the person's chip. The lead's History shows "replied Yes…".
3. Press **Change my answer**, choose No, confirm. Chip becomes No; the meeting stays Scheduled. History shows "Changed from Yes".
4. Press **Resend** for someone, then open the OLD email's button: "This link was replaced by a newer invitation".
5. Cancel the meeting, open any button: "Meeting cancelled".
6. Open the link with a letter changed in the token: "Link not valid". Do it 11 times: the 11th says too many tries (wait 10 minutes).
7. Mail scanner check: open the page URL with `curl` or paste a GET to the function. The answer stays No reply.

### Not verified by me
The deployed function, the real send and link click, Zoho / Gmail link-scanner behaviour, 055 on the real project, the History line on a real lead (logic tested; not seen against the real database), the exact CORS reply from the deployed function.

---

## 48d. Meetings engine, Batch 4: reminders, bell notification, Complete meeting, Resend, Email sending card (step116)

### What was built
- **056_meetings_reminders.sql** (no extension needed). No new table: five columns on `meeting_attendees` (so the 053 tenant isolation still applies): `reminder_for` (the meeting start the reminder was for), `reminder_at`, `reminder_status` (sending / sent / failed), `reminder_error`, `last_send_error_at` (kept by a trigger). Plus `meeting_reminder_claim()` (service role only), the atomic "take the right to send". The browser can read these columns, not write them.
- **056b_meetings_reminders_cron.sql** (SEPARATE, run on its own): `pg_cron` + `pg_net`, the secret stored in Supabase Vault (not in the job text, not in the repo), one job `send-meeting-reminders` every 5 minutes. The service-role key is not used anywhere.
- **Function `send-meeting-reminders`** (verify_jwt = false). Refuses (401) any call without the header `x-cron-secret` equal to the `CRON_SECRET` secret, and refuses everything if `CRON_SECRET` is not set. Rules (`_shared/reminderEngine.ts`): one reminder per attendee per start time, from 30 minutes before until the start; to everyone who was invited and has not answered No (Yes, Maybe and no reply all get it); never for Cancelled or Completed; a changed start time allows a new one. A failure is stored (`reminder_error`) and shown with **Retry**; the clock does not retry it by itself (a wrong password would fail every 5 minutes). At most 100 emails per run; the rest go in the next run.
- **Reminder email**: "Starts in 30 minutes: <title>", When / Where, a Join button when there is a link, then the same Yes / Maybe / No buttons as the invitation. Each reminder makes a NEW token (same rules as an invitation), so the invitation's link then says "replaced by a newer invitation". Sent before the token is stored. No calendar file.
- **Meeting page**: header **Resend** (beside Reschedule, as in the design) re-sends the current invitation to everyone who has not answered, each person at most once a minute (someone sent one less than a minute ago is skipped and named). **Reminders card**: a sentence saying attendees get an email 30 minutes before (unless they answered No), then each person with Sent / Not sent (+ Retry) / Scheduled (time) / Not sent, answered No. **Outcome notes** is a text box while the meeting is open; **Mark as completed** saves it to `outcome_notes` and sets Completed. A completed meeting shows the notes as text, gets no reminders, and keeps its answers. The History line "completed meeting" now goes on the related lead / client (as the design says), as a quiet system line.
- **Create follow-up task**: opens the normal task form linked to the meeting's lead or client (else to the meeting). A task has one link, so the Follow-up tasks card finds it on the lead by its title "Follow-up: <meeting title>".
- **Bell notification** (in `meeting-rsvp`): when an answer actually CHANGES, the organizer gets "<Name> said Yes" (body: meeting title and time, type `meeting_answer`, Open meeting). The same answer repeated, even twice at once, notifies once (the write itself decides "changed"). The organizer is `meetings.organizer_id`, else the one active member of the company whose name equals the organizer name; none or several means nobody is notified. The organizer answering their own invitation is not notified.
- **Settings > Integrations > "Email sending"** (Admin only, read only): provider, sender address, set up / not set up (names of missing secrets, never values), **Send a test email to me** (to the signed-in Admin's own address only), and the last 5 send errors (invitations and reminders, with person, meeting and time). Function `email-sending`. The temporary `mail-test` function is deleted from the repo.

### Run order (do exactly this order)
1. `056_meetings_reminders.sql`, then `supabase/verification/056_meetings_reminders_state.sql` (rows 10-15 must say PASS; rows 30-33 say "no" until step 6).
2. Create the secret (a random value, 64 hex characters). Generate it: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Set it: `npx supabase secrets set CRON_SECRET=<that value> --project-ref gopcrwrprpfcieljdyjt`. Keep the value; step 6 needs the same one.
3. Deploy: `npx supabase functions deploy send-meeting-reminders --project-ref gopcrwrprpfcieljdyjt --no-verify-jwt --use-api --yes`, `npx supabase functions deploy email-sending --project-ref gopcrwrprpfcieljdyjt --use-api --yes`, `npx supabase functions deploy send-meeting-invites --project-ref gopcrwrprpfcieljdyjt --use-api --yes`, `npx supabase functions deploy meeting-rsvp --project-ref gopcrwrprpfcieljdyjt --no-verify-jwt --use-api --yes`.
4. Delete the old test function: `npx supabase functions delete mail-test --project-ref gopcrwrprpfcieljdyjt --yes`.
5. Push the frontend (only AFTER step 1: the meeting page now reads the new columns, so it errors until 056 is run).
6. Run `056b_meetings_reminders_cron.sql` on its own, after replacing `PASTE_YOUR_CRON_SECRET_HERE` with the value from step 2 (do not commit that edit). If the extensions cannot be created from SQL, turn on pg_cron and pg_net in Dashboard > Database > Extensions and run it again.

### Manual checklist
1. Settings > Integrations: the **Email sending** card shows your provider and sender. Press **Send a test email to me**: a green line, and the mail arrives.
2. Prove the secret check (from PowerShell): `Invoke-WebRequest -Method Post https://gopcrwrprpfcieljdyjt.supabase.co/functions/v1/send-meeting-reminders` must answer **401**. With the header `-Headers @{'x-cron-secret'='<your value>'}` it answers 200 with counts.
3. Create a meeting 40 minutes ahead with a Gmail and a Zoho attendee (invitations go out). Wait until 30 minutes before: within 5 minutes both get "Starts in 30 minutes". The Reminders card shows **Sent** with the time. Nobody gets a second one 5 minutes later.
4. One attendee answers **No** before that: they get no reminder; the card says "Not sent, answered No".
5. Move the meeting later by an hour (Reschedule, save and send): the updated invitation arrives, and 30 minutes before the NEW time a new reminder arrives.
6. Cancel a meeting (or complete it) before its reminder time: no reminder arrives.
7. Press the **Yes** button in a reminder, then **Confirm**: the organizer's bell shows "<Name> said Yes" within a moment. Confirm the same answer again: no second notification. Change to Maybe: a second one.
8. Header **Resend** on a meeting with someone who has not answered: they get the invitation again; pressing it twice within a minute names them as skipped.
9. Fail a reminder on purpose (temporarily wrong MAIL_PASS before the reminder time): the card shows **Not sent** with **Retry**, and Settings > Email sending lists the error. Fix the password, press Retry: **Sent**.
10. On an open meeting write notes in Outcome notes and press **Mark as completed**: the notes show as text, the lead's History has "completed meeting", and no reminder is sent for it.
11. **Create follow-up task** opens the task form with the lead (or client) already chosen.
12. Cron: `SELECT status, return_message, start_time FROM cron.job_run_details ORDER BY start_time DESC LIMIT 5;` then `SELECT status_code, left(content,200) FROM net._http_response ORDER BY created DESC LIMIT 5;` (200 = ran, 401 = the vault secret differs from CRON_SECRET).

### Not verified by me
The cron job itself (PGlite has no pg_cron / pg_net / vault), the deployed functions, any real email, the real Vault call, Zoho / Gmail delivery of the reminder, Outlook (never configured), the bell notification against the real `notifications` table (insert with explicit `org_id`), the History line on completing a meeting (the design harness does not apply updates), and Deno type-checking (only syntax and imports were checked, with esbuild). What WAS run: 23 Node checks (reminder rules, once-only, No / cancelled / completed, time change, overlapping runs, CRON_SECRET refusals, the email), 5 more for notifications (no duplicates), 7 for the card and follow-up helpers, 056 twice in PGlite with the claim, retry, tenant and browser-permission checks, and a browser run of the Reminders card, Retry, Resend and Mark as completed against the design harness.

---

## 49. Step 116b: meeting form (no Type, clock-style Time picker, button wording) and in-app confirm dialogs

No SQL. **One function must be redeployed: `send-meeting-invites`** (see 49b item 2). Everything else is frontend.

### A. Meeting form
- **Type removed everywhere it was shown or used** (the database column is kept; see below). Places changed:
  `src/components/meetings/MeetingFormModal.jsx` (field, `EMPTY.type`, import), `MeetingsTable.jsx` (type chip), `MeetingsToolbar.jsx` (Type filter), `src/stores/meetingsStore.js` (`typeFilter`, `setTypeFilter`, filter line, `clearFilters`), `src/components/ui/ListEmpty.jsx` ("no results" test used `typeFilter`), `MeetingDetailView.jsx` (type chip), `src/lib/meetingsData.js` (`MEETING_TYPES`, `TYPE_CONFIG`, `type:` in sample data), `src/services/meetingsService.js` (read and write of `type`), `src/services/calendarActivityService.js` (calendar colour by type: every meeting is now one "Meeting" colour; `type` no longer selected), `src/services/analyticsService.js` + `src/pages/AnalyticsPage.jsx` (the "Meetings by type" card is gone; "Meetings by status" stays), `src/lib/taskMeetingForm.js` (`meetingPayload` never sends `type`). Search, notifications, emails and History lines never used the type (checked in `src` and `supabase/functions`: no other hit).
- **Database**: `meetings.type` is `TEXT NOT NULL DEFAULT 'Discovery'` (005). New meetings are inserted without it, so the default is stored ('Discovery', never shown). Old meetings keep what they had. Column not dropped.
- **Time field** (`src/components/ui/TimeField.jsx`, rules in `src/lib/timeParse.js`): text box showing "3:30 PM" and a clock button that opens the picker (hour 1-12, minute in 5-minute steps, AM/PM, "Now", "Done"). Typing works: `9:30 AM`, `09:30`, `930pm`, `21:30`, `0930`, `9pm`, `9`. Enter in the box confirms the typed time (it does not also save the form). Esc closes only the picker; a click or tap outside closes it. The picker is drawn in a portal so the dialog's scroll area cannot clip it. The caption under the box is the meeting's zone (Asia/Dhaka). The value is still 24-hour `HH:MM` and the database trigger still turns date + time + zone into UTC (`starts_at`): unchanged. "Now" is the Asia/Dhaka time rounded up to 5 minutes. A minute typed by hand (9:07) is kept as typed; only the picker offers 5-minute steps. Error text is now "Enter a time such as 3:30 PM".
- **Save button**: "Save and send invitations" when the list has someone to invite, else "Save meeting". Behaviour unchanged.
- Also from the design: header line "Invitations go out as soon as you save.", Where and Link side by side with the hint "Used in the invitation email.", and the new attendees hint wording.

### B. Confirm dialogs (no more browser pop-ups)
- One dialog: `src/components/ui/ConfirmProvider.jsx` (mounted in `main.jsx`), hook `useConfirm()` (`src/hooks/useConfirm.js`) returns `ask(options)`, a promise: `false` (cancelled) | `true` | `'alt'` | `{ checked }` | `{ value }`. Rules in `src/lib/confirmCore.js`. Safe choice left, action right, red for deletes, teal for normal confirms; Enter confirms, Esc cancels; focus starts on the safe button for deletes; focus is trapped and returns to the opener; click outside cancels; 44px buttons.
- All 23 native calls replaced: client contacts / commitments / documents / extras delete, apply price increase, email link address (now a small dialog with a box), discard activity, delete history entry, delete lead (list and page, with "Set status to Lost" as the alternative; the old `alert` is now a toast), remove read notifications, delete empty category, delete comment, discard changes (prospect, client and lead forms), delete prospect, delete task, cancel meeting (tick box "Email the attendees that it is cancelled"; unticked = status changes, no email), delete meeting (says cancellations will be emailed when people were invited; if the existing cancel-first rule refuses, an info dialog with one button explains why).
- Removing an attendee who was already invited asks first ("Remove <name>?", in MeetingFormModal). Limit: after you ADD someone in the same edit, the other people lose their stored id in the form list (AttendeePicker re-cleans the list, existing behaviour), so removing them afterwards in that same edit does not ask. Removal of someone just added (not yet invited) never asks.
- Left as they were (already in-app dialogs, not native): `ConfirmDialog` in `StateCards.jsx` (modules, client, prospect, users, pending invitations) and `BulkDeleteDialog` (bulk delete, types DELETE from 10 items; the design says more than 10).
- **Test that fails on any native pop-up**: `npm run check:dialogs` (`scripts/check-no-native-dialogs.mjs`; ignores comments and strings).

### Manual checklist
1. New meeting: no Type field; header says "Invitations go out as soon as you save."; Where and Link are side by side. With nobody in Attendees the button says **Save meeting**; add an email and it says **Save and send invitations**.
2. Type `9:30 PM`, `930pm`, `21:30`, `09:30`, `12am`, `12pm` into Time and press Enter or Tab: each shows as 12-hour. Enter does not save the form. `soon` shows the error on Save.
3. Open the clock button: hour, minute (00, 05 ... 55), AM/PM; Now; Done. Try it on a phone (tap) and with the dialog scrolled. Esc closes the picker only.
4. Save a meeting for 3:30 PM Dhaka: the list shows 15:30 and the invitation email says 3:30 PM (09:30 UTC).
5. Meetings list, detail, calendar, Analytics: no Type anywhere. An old meeting still opens and saves.
6. Delete a task, a lead, a comment, a contact: a dialog, never a browser pop-up. Esc cancels; Enter deletes; the safe button has the focus first. Delete a lead: "Set status to Lost" works.
7. Cancel a meeting with attendees, tick box ticked: they get the cancellation. Untick: status changes, no email.
8. Delete a meeting with invitees: text mentions the cancellations. Make the mail fail (wrong MAIL_PASS): "The meeting was not deleted" with one Close button.
9. Edit a form, press Cancel: "Leave without saving?" with Keep editing (teal, left) and Discard changes (red, right).

### Not verified by me
Real emails (cancel with and without the tick), the cancel-first refusal against the real mail server, phone behaviour on a real device (tested with an emulated touch screen only), screen readers, the ten older suites that are bundles (re-run, pass) were not rebuilt from source.
### Known gaps / decisions

- No "note" box in the cancel dialog (not in your list; the backend has no place for it).
- Old test `t116` (meeting types have chips) is obsolete by design.

### 49b. Follow-up fixes (same step)
1. **Enter in destructive dialogs**: Enter now only presses the button that has the focus, and the focus starts on the safe button, so Enter cancels. Enter confirms directly only in non-destructive dialogs (a normal teal confirm, an info message). In a type-DELETE dialog Enter in the box does nothing; Tab to the red button and press Enter. Rule: `isDestructive` / `keyAction` in `confirmCore.js`. (This replaces the earlier "Enter confirms even on the safe button" decision.)
2. **A cancelled meeting never sends an invitation or update**, however often it is saved. The engine already refused invitations, updates, Resend and reminders for a cancelled meeting; the hole was "cancel without emailing" (box unticked): the invitees stayed recorded as "invited, not yet cancelled", so the next save emailed them the cancellation. Now the unticked cancel calls the function with `notify: false`, which sends nothing and records everyone invited as already told (`planSilentCancel` in `_shared/inviteEngine.ts`; `send-meeting-invites` action `cancel`; `afterMeetingSaved` in `useMeetings.js`). **Deploy needed** (ask first): `npx supabase functions deploy send-meeting-invites --project-ref gopcrwrprpfcieljdyjt --use-api --yes`. Until it is deployed an unticked cancel shows a toast that it could not be recorded. A cancellation whose email FAILED is still retried by a later save (a cancellation, never an invitation). Re-opening a meeting (status back to Scheduled) invites again, by design.
3. **Bulk delete** asks for DELETE for MORE than 10 items (11 and up; `TYPE_TO_CONFIRM_AT` in `bulkDelete.js`). 10 does not ask.
4. **t116b / t118c did not load**: the test files imported `'C:/dev/...'` (bare Windows paths), which Node's ESM loader rejects. The app was never affected. With file:// URLs t118c passes (6) and t116b passes except its obsolete `TYPE_CONFIG` test (Type was removed on purpose).

---

## 49c. Step 116c: our own date picker everywhere (design-reference/date-picker.html)

No SQL, no function deploy, no data touched. Frontend only. The stored value is unchanged (ISO `YYYY-MM-DD`).

### What was found
Only ONE browser date input existed in `src`: the hidden `<input type="date">` inside `src/components/ui/DateField.jsx` (line 60 before this step), which the calendar button opened. No `datetime-local`, `month` or date-range inputs anywhere. Every date field in the app already went through `DateField`, so replacing that one component replaced them all. The fields (all now use the new calendar):
meeting date (`MeetingFormModal`), task due date (`TaskFormModal`), lead proposal-sent date (`LeadFormPage`), client signing / start / end date (`ClientCoreFields`), client payment-plan due dates (`ClientDraftLists`, `TermsFormFields`), client commitment due date and document date (`ClientExtraSections`), activity date and follow-up date (`AddActivityDialog`), lead next follow-up (`NextFollowUpLine`), timeline follow-up form (`FollowUpForm`, two fields). There are no date filters and no date fields in the import / export dialogs.

### What was built
- `src/lib/datePick.js`: the rules (pure, tested): typed formats, "today in Asia/Dhaka", month grid (Sunday first, 42 cells), keyboard movement, min / max, quick choices.
- `src/components/ui/DatePicker.jsx`: the calendar. A 320px pop-up on a computer, a bottom sheet on a phone (46px cells, Done). Teal selected day, teal ring for today, grey other-month days, Clear and Today, month name opens the month / year chooser, arrows for months.
- `DateField.jsx` keeps its props (`value`, `onChange({target:{value}})`, `min`, `max`) and gains `quick`. Typing: `14 Dec 2026`, `14/12/2026`, `2026-12-14` (and the field's own text `Mon 14 Dec 2026`), accepted on Enter or when focus leaves. A date that does not exist (31/02/2026) shows "Enter a real date, for example 14 Dec 2026." and is not accepted. The field shows `Mon 14 Dec 2026` (the design's text) and the placeholder `Choose a date`.
- Quick choices (Today, Tomorrow, In 3 days, Next week = +7 days) appear only on: task due date, lead next follow-up (`NextFollowUpLine`), the follow-up date in `AddActivityDialog`, and "Next follow-up" in `FollowUpForm`.
- Keyboard: arrows move a day / a week, PageUp / PageDown a month (Shift: a year), Home / End the start / end of the week, Enter selects, Esc closes only the picker, focus returns to the field. Down arrow in the field opens it.
- Phone: the page behind the sheet is pinned (no scrolling, no jump) and put back where it was.
- Test that fails on any browser date input in `src`: `npm run check:dates` (`scripts/check-no-native-dates.mjs`).

### Manual checklist
1. New task: open Due date with the calendar button: our calendar, not the browser's. Quick choices Today / Tomorrow / In 3 days / Next week are there. Pick Tomorrow: the field shows the weekday text and the pop-up closes.
2. New meeting: Date has no quick choices. Pick a day; save; the meeting is on that day (list and email).
3. Type `14 Dec 2026`, `14/12/2026`, `2026-12-14` into a date field: each is accepted with Enter and with Tab. Press Enter after typing: the form is NOT saved by that first Enter. Type `31/02/2026`: red border and the error text; nothing is accepted.
4. Today has a teal ring (check against the clock in Dhaka after 18:00 UTC if you can), the selected day is teal, other-month days are grey, the week starts on Sunday.
5. Click the month name: month chooser with year arrows (try a contract end date two years ahead). Month arrows work.
6. Keyboard: arrows, PageUp / PageDown, Home / End, Enter, Esc. Esc inside the task dialog closes only the calendar; a second Esc closes the dialog.
7. Lead page > Next follow-up > Reschedule: past days are disabled (min is today); quick choices work.
8. Phone (or browser at 390px): the calendar is a bottom sheet with Done; 46px days; the page behind does not scroll; tap outside closes it.
9. Open any old lead / client / task / meeting: its dates show and save unchanged. Nothing in the database changes unless you pick a date.

### Not verified by me
A real phone (emulated touch only), iOS Safari, screen readers, a PC set to another time zone (tested with the browser zone set to Los Angeles and the clock fixed, so "today" came out as Dhaka's), the lead and client forms with the picker opened (the same component is used; I opened it in the task and meeting dialogs and in a test page), the follow-up dialogs on the lead page.

### Decisions applied afterwards
- Every date field, including the task and meeting forms, uses the placeholder `Choose a date` (the task-form and meeting-form designs still draw DD/MM/YYYY; you chose date-picker.html).
- The follow-up fields (`NextFollowUpLine`, the follow-up date and quick chips in `AddActivityDialog`) now take their minimum and their quick choices from the same Dhaka today as the picker (`todayDhaka()`), not the PC's own date. Test: browser zone Los Angeles, clock 9 Dec 20:00 UTC (9 Dec in Los Angeles, 10 Dec in Dhaka): 9 Dec is disabled, 10 Dec allowed, Tomorrow = 11 Dec.
- The design's typing hint is drawn once as a sample; it is not added under every field.

## 50. step117a — offer and proposal versions on leads, one Headcount on clients (migration 057)

Designs: `lead-offer.html`, `client-headcount.html` (plus `lead-detail`, `lead-form`, `client-form`, `client-detail`, `terms-dialog`, `convert-dialog` where they change).

### Database (migration 057, run it yourself; nothing is deployed)
- Files, in this order: `supabase/verification/057_*_preview.sql` (3 read-only previews, run BEFORE) → `supabase/clean-install/057_offer_versions_headcount.sql` → `supabase/verification/057_offer_versions_state.sql` (all rows must say PASS).
- Idempotent, one transaction, never deletes data. The old columns (`leads.otc/mmc/amc/...`, `clients.employees_covered`, `client_commercial_terms.employee_cap/overage_revises_price`) stay stored and are simply not read any more.
- `lead_offer_versions`: one row per version (v1, v2 ...). One-time, recurring amount and its type (monthly `mmc` or yearly `amc`, kept as entered, never converted), pricing mode, rate, "covers up to", billing start offset, sent date, proposal label, note. Users can read and add; there is no update or delete (a trigger also refuses UPDATE).
- Backfill: every lead with offer or proposal data gets v1 copied exactly from its old columns (preview file shows which).
- `revise_lead_offer(lead, offer)`: next version + the lead's old columns kept in step + History line "Offer revised to vN" (from v2 on), one transaction. An absent `billing_start_offset_months` carries forward.
- `client_headcount_months` + `set_client_headcount_month(client, month, headcount)`: monthly headcount; History line on the client "Headcount for Nov 2026 changed from 45 to 47"; keeps `clients.headcount` equal to the current month's value. `client_headcount_for(client, month)` = last known entry on or before the month, else the client's own Headcount.
- Triggers: editing `clients.headcount` while a history exists updates the current month's entry; a client whose active terms are per-employee is stored as `per_employee` with the terms' rate (the old terms save stored such clients as "fixed" with a frozen price).

### App
- Lead page: "Offer and proposal" card (`LeadOfferSection`) under the header: current offer, versions table with old prices next to the new one, "Revise offer" (`ReviseOfferDialog`: monthly or yearly, flat or per employee, covers up to, sent date, note, "Compared with vN"). The old Offer and Proposal cards are gone. A lead with offer data but no stored version shows a virtual v1 read from its columns; the first revision stores the real v1.
- Lead form: if an edit changes the offer or proposal part, it records a NEW version before the lead is saved.
- Convert to client reads the CURRENT version (`leadWithCurrentOffer`), falling back to the lead's columns.
- Clients: one Headcount. "Employee cap" and "Over the cap" are removed from the terms form (stored values are carried through unchanged on save); "Employees covered" is removed from detail, list, import and export. Client import accepts the old "Employees Covered" column and says in the mapping step and the Check step that it is ignored.
- Client Terms tab: `HeadcountCard`. Per employee: "Dec 2026: 47 employees × ৳600 = ৳28,200 before VAT", "Headcount by month" with Add month / Edit. Flat price: "Covers up to N employees · ৳X per employee" (N = up_to of the tier the active terms picked, X = monthly fee ÷ current headcount, display only) and the amber note when headcount is above N ("Edit the terms if the price should change").
- Billing: the clients list, analytics figure, terms cell and invoice schedule use the headcount of the month for per-employee terms; flat prices never change with headcount.

### Tests (scratchpad, not in the repo)
`t131/t131a.mjs` (32 logic checks, bundle with `t131/run.cjs`), `t131/t131b.cjs` (11 browser checks in the design harness), `pgl/t130.mjs` (migration, PGlite), `pgl/t129.mjs` (the three preview queries).

### Manual checklist
1. Run the three previews; compare with the numbers you already checked (31 leads get v1, 2 annual, 0 per-employee, 0 headcount differences).
2. Back up `leads`, `clients`, `client_commercial_terms`, `client_commercial_terms_history`, `activities`, `tasks`. Run 057, then the state file: every row PASS.
3. Open Prime Bank (an annual lead): it shows "per year" and its yearly amount; no monthly figure was made up.
4. Open any lead with an offer: v1 matches the old Offer card numbers. Revise offer: monthly 30,000 → 28,000, save: v2 appears as Current, v1 unchanged, the lead History says "Offer revised to v2", the lead list value follows.
5. Revise again and pick Yearly: it is stored as yearly.
6. Edit a lead's offer in the lead form and save: a new version appears.
7. Convert a lead that has 2 versions: the terms dialog starts from the newest one.
8. Client with flat price: "Covers up to N employees · ৳X per employee". Raise its headcount above N (edit client): amber note; the monthly bill does not change.
9. Per-employee client: Add month (next month, new headcount): the table, the top line and the clients list amount follow; History shows "Headcount for ... changed from A to B". A month without an entry uses the last one.
10. Import a client CSV with an "Employees Covered" column: the mapping step and the Check step say it is ignored; rows import.
11. Terms dialog: no Employee cap / Over the cap; saving terms keeps working.

### Not verified by me
Migration 057 and the three RPCs against the real Supabase (tested only in an in-memory Postgres with stand-in functions; RLS policies were checked from the catalogs, not exercised); the previews on your data (you ran them); real emails (none are sent by this step); phone layout of the new dialogs; the "Revise offer" and headcount screens next to the real database (only the fake Supabase of the design harness). design:diff for lead-detail and the other changed screens is measured against designs that still draw the OLD Offer / Proposal cards or the old terms fields. Several older scratch tests are stale and fail for reasons unrelated to this step (t109s nav and px, t116 meeting types) or because this step removed the behaviour they assert (t114c "3b" employee cap warning).

### 50b. Step 117a-fix — no empty offer versions (migration 057b)

**What was wrong (seen live after 057).** `leads.proposal_version` had a default of `'V1'` on the live database, so every lead counted as having "proposal data": the 057 backfill stored an all-dash version 1 for leads with no offer, and the app showed "Proposal v1" / "First offer" on new leads.

**Rule now.** An offer exists only when there is a one-time cost > 0, a recurring amount > 0, a rate per employee > 0 or a sent date. A pricing mode, a headcount or the proposal label alone is not an offer. The "Proposal vN" chip comes from the current stored version, never from `leads.proposal_version`.

**Database — `supabase/clean-install/057b_remove_empty_offer_versions.sql`** (after 057, one transaction, safe to run twice):
1. `leads.proposal_version` default dropped (column stays).
2. Empty version rows deleted, only when the lead has no other version with data (an empty v1 in front of a v2 with data is kept).
3. `proposal_version` set to NULL on leads left with no version and no offer data.
4. `revise_lead_offer` redefined: refuses an empty offer (`EMPTY_OFFER`); no lazy v1 from a label / pricing mode alone; a change to ONLY the sent date, the label or the note updates the current version in place and makes no new version (a null or empty value in the call never clears what is stored); any amount, pricing mode, fee type, headcount or billing start change makes a new version.
5. **Needed for point 4, and different from what you asked:** `lead_offer_versions` now allows UPDATE of exactly three columns (`sent_date`, `proposal_label`, `change_note`): a column grant, an update policy, and the "versions are final" trigger relaxed to refuse any change to the other columns. The prices of a version stay final. Users still have no DELETE.
6. **The trigger is never disabled.** The "versions are final" trigger fires on UPDATE only (057 left DELETE to the missing grant/policy), so the delete in 057b needs no trigger switched off; the script runs as the SQL Editor owner.

`057_offer_versions_state.sql` was adjusted for this (check 12: no DELETE policy instead of no UPDATE/DELETE policy; check 20 uses the new offer rule). New: `supabase/verification/057b_preview.sql` (read-only: SUMMARY row, then each row that would be deleted with the lead name, the version and why; empty rows that are kept are listed as KEEP-EMPTY) and `supabase/verification/057b_state.sql` (7 PASS/FAIL rows + 3 INFO).

**App.**
- Lead page, Offer and proposal card with no version: "No offer recorded yet." and a primary **Record offer** button (same dialog, titled "Record offer", saving makes v1, headcount prefilled from the lead). No chip, no versions table, no pricing line, no footnote.
- Revise / Record dialog: refuses an offer with nothing in it (message); when only the sent date or the note changed it says "updates version N, no new version is made" and the button reads "Update version N".
- Lead form: the Proposal card (Date sent, Version) is removed; the values the lead already has are carried through unchanged. Saving with the Offer at 0 creates nothing; a new version is made only when something that prices the offer changed (and the offer is not empty).
- Convert to client with no offer opens with an empty terms dialog (one-time cost empty, no price); nothing reads a missing version.

**Tests (scratchpad, not in the repo):** `pgl/t133.mjs` (in-memory Postgres: 057 then 057b over leads shaped like the live data, twice, preview and both state files, revise rules, grants from the catalogs), `t132/t132a` (11 logic checks), `t132/t132b` + `t132c` (browser, fake Supabase), `t131a` (32) and `t131b` (11) re-run.

**Manual checklist (add to section 50):**
12. After 057b: open a new lead and an old lead with no offer: "No offer recorded yet." and **Record offer**; no "Proposal v1" chip, no table.
13. Record offer with only a headcount: refused. With a one-time cost: v1 appears, no History line. Revise the amount: v2 and a History line.
14. On a lead with a version, set only the sent date in Revise offer: button says "Update version N"; afterwards the version count is unchanged and the sent date shows.
15. Create a lead with the Offer left at 0: no version. Edit a lead and change only the monthly amount: a new version.
16. Convert a lead with no offer to a client: the terms dialog opens empty.

**Not verified by me:** 057b on the real Supabase (tested only in an in-memory Postgres with stand-in functions, as superuser: row level security and the column grant are checked from the catalogs, not exercised as a real user); the preview and state files on real data; a lead form edit that zeroes the offer completely leaves the current version in place (the lead's own columns become 0, the version history stays; convert reads the version); the removed Proposal card against the design (lead-form diff went 5.30% to 4.00%, which looks like the design never had that card, but I did not open the design to confirm); re-running 057 after 057b would recreate empty versions from its backfill, so always run 057b after 057.

## 51. Step 116d — fixes from live testing (front-end only)

Design files `select-menus`, `add-activity-offer`, `meeting-outcome` and the v3d `lead-detail` / `lead-offer` were NOT in `design-reference/` when this was first built; they arrived afterwards and the **design-conformance pass is in 51d below**. Where the written brief and the design disagreed, the design won (list in 51d).

**A1 meeting form.** The code had ONE meeting form (`MeetingFormModal`); every entry point only sets the meetings store. It was mounted separately on six pages, so a page without it could not open it. It is now mounted once in `src/layouts/AppLayout.jsx` and removed from LeadRecordPage, ClientRecordPage, LeadsPage, DashboardPage, MeetingsPage, MeetingRecordPage. I could not reproduce "the old form from Clients" in code (client "New meeting" passed the same form); a stale deployed bundle is the likely cause, unverified. There was no second form to delete.

**A2 Select.** `src/components/ui/Select.jsx` (trigger like the field, popover, teal tint + tick, arrows/Enter/Space/Escape/Home/End/type-ahead, search box above 8 options, bottom sheet on phones, 44px rows). `SelectField`, `SelectControl`, `SelectInput` now render it; the other native selects were replaced. `npm run check:selects` fails if a native `<select` is in `src/`. Clients status tiles: already filter buttons (now a second click clears). Leads stage tiles exist but are hidden by `LEADS_STAGE_ENABLED = false`. Prospects has no status / Needs attention tiles (only category tabs; "Needs attention" is a sort option); nothing was invented. Deviations: search is "contains"; typing on a closed select opens it; selected row is slightly darker while highlighted.

**A3 helper text.** Removed (file — text):
LeadsTable "Leads you convert to clients leave this list…" · ProspectsPage "Make lead copies the company…" · ProspectRecordPage "A prospect becomes a lead through Convert to lead…" · UsersPage "Roles are assigned per member…" · PendingInvitations "Invitation links expire…" · MemberAddModal "Only Admins can add members." · ConvertToClientDialog "Saving writes a history line…" and "The commercial terms dialog opens next…" · TermsModal "Saving writes a history line…" · HeadcountCard "For companies whose staff numbers change…" · TermsFormFields "Per employee mode: one rate per employee…" · ClientFormPage "Add documents on the client page after saving." · LeadFormPage "With Per employee: a rate per employee box replaces…" · MeetingFormModal "Invitations go out as soon as you save." and "Used in the invitation email." · MeetingDetailView "Answers come from the Yes, No and Maybe buttons…" · CalendarSyncCard "Changes made in {provider} do not come back…" · CategoriesModal "A category with companies in it cannot be deleted…" · ProspectFormModal "A duplicate company name in the same category is blocked." · ConvertDialog (prospects) "Nothing is deleted…" · ImportProspectsModal and ImportModal ". Old columns such as Group or Team lead are ignored, not rejected." · ImportModal "Match your CSV columns…" · DatePicker "Pick a month…" · EmailComposer "Sent from your connected mailbox." · AnalyticsPage three subtitles/footnote ("Where companies are in the flow today", "Leads created in each part of the period", "Leads that become clients leave the Leads list…") + BarCards footnote prop · ModulesPage "The list used by leads and clients" · AppearanceSection (3 section subtitles) · CompanySection (2) · EmailSendingCard "Invitations, updates, cancellations and reminders…" · IntegrationsSection "Each person connects their own account…" · NotificationsSection (3) · PreferencesSection (5).
From the lead page (mine): LeadOfferSection "An offer belongs to one proposal…", LeadStatusCard "Active, Paused, Unlikely or Lost…", the "Lead: company" line above the offer card title.
Considered and KEPT (you decide): ConvertToClientDialog "This cannot be undone from the lead…" (warning) and "{name} carries over…" · ClientCoreFields end-date hints (auto-calculated field) · (HeadcountCard hints were later REMOVED, see 51d) · TermsFormFields field hints ("0 = from the contract start.", "0 is allowed.", "The percentages must add up to 100." …) and totals footer · ClientTermsSection empty states ("next 12 cycles, derived, not invoices" was later REMOVED, see 51d) · ClientDraftLists empty state · "Pick a CRM user, or choose Other…" (ClientDetailParts, LeadFormPage) · ClientFormPage "Informational items, not in any total." · LeadFormPage "Onboarded is set only by converting the lead to a client." · MeetingFormModal Attendees hint · MeetingDetailView Reminders card sentences · CalendarSyncCard states · MemberAddModal access-mode explanations · show-once password/link warnings · UserEditModal warnings · ProfileSection read-only explanations · Settings per-toggle descriptions · EmailComposer signature format hint and attach empty state · ProspectComments "Ctrl+Enter to post" · ImportProspectsModal CSV format line and "Only an Admin can create new categories." · ImportModal "Every field is optional; unknown columns are ignored." and "* Required" · BulkDeleteDialog warnings · LeadsTable "Sorted by X — that column is hidden." · LeadsToolbar status line · auth pages' one-line instructions (login, forgot, reset, force change) · MeetingRsvpPage confirmation text · my own: ReviseOfferDialog "This creates version N…" (says what Save will do) · (the lead page stage-stepper hints were later reduced to done / you are here, see 51d).

**A4.** The "Created lead … New" History line is hidden at display time (`LeadRecordPage`, rows flagged `created`); data untouched. Prospects: no "Created" line exists. Clients: no created line in History (only the Terms history has an action label "Terms created", `ClientTermsSection`, not hidden).

**A5.** `lib/meetingOutcome.js`, `MeetingOutcomeBanner`, `MeetingOutcomeDialog`; banner on the meeting page when status is Scheduled/Rescheduled, the end time (starts_at + duration) has passed and there are no outcome notes ("This meeting ended 2 hours ago. What happened?"). Dialog: Outcome notes (required), optional "Create a follow-up task" + due date (default a week out), Not now / Save to History. Saving updates the meeting (outcome_notes + Completed), which already writes the History line on the linked lead/client, and creates the task through the normal task hook. Not now (also X/Escape) hides the banner until the page is reloaded. Cancelled and completed meetings are never asked. Dashboard: there is no Needs attention area, so no row was added.

**A6.** The offer card has no link to the edit-lead page and no other control; Revise / Record offer is the only control ON the card. Finding: the lead page header menu "Edit lead" still opens the full lead form, which has the Offer fields and makes a new version when a price changes (Step 117a-fix). Not changed.

**Checklist 51:** (1) from a client page, the Meetings page, a lead and the command menu open New meeting: same form each time; (2) open a ended meeting with no notes: banner; Not now; reload brings it back; Record what happened with and without the task; (3) a cancelled meeting: no banner; (4) open every dropdown on a phone-width screen: bottom sheet; (5) keyboard: arrows/Enter/Escape inside a dialog; (6) lead History has no "Created lead" line; (7) read the A3 lists above.

### 51b. Step 117a2 — email with an offer (front-end only, NO migration)
`activities` already has a JSON `metadata` column, so the offer version number is stored as `metadata.offerVersion`; no column, no 058. The app does not depend on anything new in the database beyond 057 / 057b.
- Add activity > Email on a LEAD shows "Offer in this email". With versions: "Use an existing version" (pick v1, v2…) or "Record a new version"; with none: only "Record a new version". The new-version fields are the Revise offer form (`OfferFormFields`, extracted and shared) with the same rules: empty offer refused with the EMPTY_OFFER text; a version identical to the current one is refused. The Sent date field is hidden: the activity date is the sent date.
- Saving: a new version goes through `revise_lead_offer` (dated with the activity date), then the activity is written with its number; an existing version only has its sent date set when it has none (B3): the current version (or a virtual v1) through `revise_lead_offer` with only `sent_date` (in place), an older version by a direct update of `sent_date` guarded by "is null". An existing sent date is never overwritten. If the date or the version cannot be saved, no activity is written.
- History: the email row shows, under its text, a teal chip "Offer v2" and beside it grey text "৳200,000 one time · ৳30,000 per month · covers up to 50" (read from the stored version; `offerSummaryText`). Re-shaped in 51d to follow add-activity-offer.html.
- Needs 057b (in-place date and the column grant for older versions). Checklist: email with an existing version (no date) → date appears; with a dated version → unchanged; record a new version via email; empty offer refused; lead with no version.

### 51c. Step 117a2 — lead page layout and Offer card
Header, then About (300px) · History (flexible) · right column 340px (Offer and proposal, then Status); under 1280px the right column goes under History. The card: title, chips "Proposal vN" / "Sent <date>" (from the stored current version only), rows (flat: One-time cost, Monthly or Yearly maintenance, Covers up to, Per employee derived = the version's monthly price ÷ its own Covers up to [51d: the design divides by covers-up-to, not by the lead's headcount], Billing starts, Total value derived; per employee: One-time cost, Rate per employee, Headcount, Monthly derived, Billing starts, Total value derived; rows with no value never shown, never "Per employee 0"), Versions list (vN, Current on the latest only, date, "one-time + monthly", change text on a second line: amber when changed, grey for First offer; wraps), Revise offer at the bottom. No versions: only "No offer recorded yet." and Record offer. A flat version with no Covers up to shows no per-employee row. Harness screens: lead-detail (flat, 2 versions), lead-detail-per-employee, lead-detail-empty (+ lead-detail-unsent, lead-detail-virtual, meeting-ended, meeting-cancelled).

**Tests (scratchpad, not in the repo):** `t134/t134a` logic (11), `t134/t134b` email-offer browser (10), `t134/t134c` A1/A4/A5/C browser (15, incl. 1280px and 390px wrap), `t132/*`, `t131/*` re-run, `sel/select.test.cjs` (36). `npm run build`, `check:dates`, `check:dialogs`, `check:selects` pass.
**Not verified:** everything ran against the design harness (fake Supabase); no real-database run of the email-offer path or the outcome dialog; real phones and iOS safe areas; the three missing design files; whether the old "Clients opens the old form" report was a stale bundle.

### 51d. Follow-up — design-conformance pass (front-end only, nothing committed or deployed)
The real v3c/v3d files (`select-menus`, `meeting-outcome`, `add-activity-offer`, `lead-detail`, `lead-offer`) were compared with what was built. **Where the earlier written brief and the design disagreed, the design won:**
1. *Per employee, derived*: the first pass followed the drawing (÷ Covers up to); **reversed in the small fix pass below**: it is the version's monthly price ÷ the lead's CURRENT headcount, as originally decided. This deliberately differs from the drawing's example (30,000 ÷ 50 = ৳600). A flat offer with no lead headcount shows no per-employee row. The harness lead-100 now has headcount 50 (same as the version's Covers up to), so the card still shows ৳600 and matches the drawing's number; its About card then says 50 employees where the drawing says 250.
2. *Change text* reads "One-time −11%, monthly +20%" (brief: "+11% one-time, +20% monthly"). Yearly versions say "yearly".
3. *Billing starts* reads "3 months after go-live" (was "Month 3 after go-live"; "At go-live" for 0, "1 month after go-live").
4. *Version rows*: heading "VERSIONS" (small, uppercase, grey), date without the year ("4 Dec"), price line "৳200,000 + ৳30,000" with no "per month" (a yearly version keeps "per year" so it is not misread; the design shows only monthly), Current chip 12px.
5. *Card*: radius 12px, padding 20px, row lines #EEF1F4, "Total value, derived" bold, Revise / Record offer button left-aligned (not full width).
6. *Meeting outcome*: banner is amber #FFF8E8 with a second line "{meeting} · 11:00 to 11:30 AM. Your note goes straight to the lead History."; the dialog is titled "What happened in the meeting?" (was "Record what happened"), 560 wide, subtitle "{meeting} · Thu 10 Dec, 11:00 AM", and shows "The note and the completed meeting are added to the History of lead X." The brief said nothing about these two sentences; the design shows them, so they are kept.
7. *Email offer block*: bordered grey block with a real on/off switch, the sentence "Optional. Use it when you sent prices or a proposal.", "Use an existing version" shows a **dropdown** (not pills) and "Nothing changes in the offer. The email is linked to this version in History."; "Record a new version" shows the design's compact fields (One-time price, Monthly price, Recurring fee, Covers up to, What changed) and "This creates v3 and keeps v1 and v2 with their old prices." A per-employee version still gets the full form (the design shows flat only).
8. *Filter bars*: chips are as wide as their text, label then choice ("Billing  Monthly ▾"), the unset choice reads "All", teal when set, 44px, radius 8; "Clear filters" is a plain teal link. The open menu keeps its long first row ("All managers").
9. *Revise dialog*: removed the helper lines "Per employee: ৳600" and "Monthly = rate × headcount = …" (not in the design); note box 2 rows.
10. *History*: the design still shows "Imported from the lead tracker"; the brief (A4) hides only the "Created lead … New" line. Both are kept as they are in the app (the design's sample data simply has no such line). Not changed.
11. *Stepper*: the design writes "terms dialog opens" under step 3; per your decision only the state words done / you are here remain.
**Helper text (your decisions):** removed the Headcount card hints (including "÷ headcount, shown for information"), "next 12 cycles, derived, not invoices", the stepper hints except done / you are here. Kept "This creates version N…", sign-in one-liners, "Ctrl+Enter to post", the Settings per-toggle descriptions and the amber note when headcount is above what the flat price covers.
**Also fixed:** the lead page header wrapped badly at 390px (the title broke one letter per line); the header row now wraps.
**Harness:** `design:diff` has regions for lead-offer (flat / per employee / empty / Revise dialog), meeting-outcome (banner, dialog) and add-activity-offer (two offer blocks). Fixture lead-100's v1 is now ৳225,000 + ৳25,000 as in the design.
**Still differs from the design:** the surrounding Add activity dialog (segmented type control, Subject field, "Save activity", one follow-up date) is the older layout; the meeting outcome dialog shows a due-date field when "Create a follow-up task" is ticked (the design omits it; kept on purpose, see below); lead-detail History rows in the harness come from other fixtures than the drawing; the lead page has an overflow "…" menu the drawing does not show; select-menus tiles (Prospects status tiles) do not exist in the app (see A2).
**Found at 390px, NOT fixed (outside this step):** the client record page header (title wraps to one word per line, stat tiles squeezed) and the Members > Invitations table (columns overlap).

**Small fix pass (after 51d, front-end only):**
- *Per employee, derived* back to ÷ the lead's current headcount (see item 1). Logic test `t134a` updated (250 → ৳120; no lead headcount → no row).
- *Money inputs* (Revise offer, the email "new version" fields, Rate per employee): new `src/components/ui/MoneyInput.jsx` shows "৳200,000" while the form keeps the plain number ("200000"; one dot allowed). Typing, deleting and pasting ("৳1,20,000.50") work; the caret stays after the same digit. Stored/sent values are unchanged plain numbers. Covers-up-to stays a plain whole number.
- *Outcome dialog due date*: kept; it is the DatePicker (DateField) with the quick choices Today / Tomorrow / In 3 days / Next week, default tomorrow, earlier days disabled. Open it with the calendar icon or ArrowDown.
- *Client record page at 390px*: header card wraps (title no longer breaks per word, the contract dates block drops under the title), the top buttons wrap under the breadcrumb (`DetailPage` row now wraps for every detail page), the four stat tiles are two per row below 1024px, and the tabs card and right column stack below 1280px (right column full width). 1440px is unchanged. The Headcount card was looked at (flat, flat above coverage, per employee; 1440 and 390): no gap is left where the hints were removed.
- Members > Invitations table: not touched (Members is being redesigned).


---

## 52. Step 117b: client offboarding, contract reminders, renewals (front-end + SQL files; nothing committed, pushed or deployed)

**Database (`supabase/clean-install/058_client_offboarding.sql`, run once, safe to re-run).** Table `client_offboardings` (reason, note, left_on, who, when, reactivated_at/by; RESTRICTIVE tenant policy; authenticated SELECT + INSERT, UPDATE only on reactivated_*; no DELETE policy; anon nothing; final except reactivation). The marker is the existing `clients.status = 'Offboarded'`; a trigger lets only the two functions set or clear it (a hand edit or an import is refused). `offboard_client(client, reason, left_on, note)` and `reactivate_client(client, start, term, note)`: one transaction each, SECURITY INVOKER, org + `can_write_client` check, History lines ("Offboarded: <reason>", a System line with the number of tasks closed, "Reactivated"). Offboard completes the client's open tasks ("Closed: client offboarded"). Reactivate sets status Active, the client's contract start/term/end, and writes a NEW terms version copied from the last one (price, headcount etc. carried; one-time charge reset to 0; review date = new end; old versions and the terms history untouched). `client_delete_allowed(client)` + the clients DELETE policy: Admin, created < 14 days ago, never offboarded. `supabase/verification/058_preview.sql` (before) and `058_state.sql` (after, PASS/FAIL).

**Pure rules** `src/lib/clientOffboarding.js`: reasons list (Price, Switched vendor, Closed down, Merged, No longer needed, Other; note required for Other), days left (end day = 0), chips 30/60/90 (0 <= days <= chip, so exactly 90 is in 90), reminder stages, effective contract end (a terms record starting after the client's end = a recorded renewal; its own end then counts), renewal-not-recorded, delete eligibility, ending-soon rows sorted by end date.

**Clients list**: tabs Active / Contracts ending soon / Offboarded / All (default Active; replaces the per-status chips, the status is now a Status filter). Totals (clients, headcount, monthly) skip offboarded clients. Contracts ending soon: 30/60/90 days, columns Client, Contract end, Days left, Reminders, Assigned manager, Record renewal; clients without an end date never appear; ended-without-renewal rows are amber and sort first (end-date order). Export already has the "Client Status" column. Importing the status "Offboarded" is ignored with a note. New meeting / task pickers and the link-to-client picker leave offboarded clients out; global search still finds them, marked Offboarded.

**Client page**: Overview tab has Offboard client (red link) and Delete client (only when the database says it is allowed; confirm dialog with type DELETE). Offboarded: banner (reason, left on, recorded by, note, Reactivate), editing/notes/new meeting off, History shows the lines. Amber "Contract ended on <date>, renewal not recorded" + Record renewal opens the existing terms dialog (same flow) with the new period starting the day after, prefilled from the last terms; saving also moves the client's contract dates to the new period. `?renew=1` opens it from the list.

**Reminders at 90/60/30 days**: DERIVED, nothing stored, no cron. `src/lib/contractReminders.js` + `useContractReminders` add one notification per client for the current stage to the Notifications page and the bell; "read" is remembered in this browser only; no Pin/Dismiss on them. Offboarded or end-date-less clients never remind; the advance-invoice scan skips offboarded clients.

**Analytics** (Clients section): "Offboarded this month" and "Reasons for leaving" (bars, empty state "No client has left yet."). Clients total/monthly there exclude offboarded.

**Harness**: screens `clients-ending-soon`, `offboard-dialog` (+ fake RPCs, fixtures `client_offboardings`, `_screen` rows). design:diff: clients-ending-soon 9.8%, offboard dialog 10.4%, reactivate dialog 11.7%, clients-list 4.5%, client-detail 3.3%, notifications 5.5%, analytics 7.8%, terms-dialog 8.3%.

**Manual checklist (after running 058):** 1 run 058_preview, 058, 058_state (all PASS), run 058 again. 2 Offboard a test client (Other without note is refused; Price works): banner, History lines, open tasks closed, it leaves Active and appears under Offboarded. 3 Reactivate it with a start and term: end date correct, new terms version in Terms history. 4 Clients > Contracts ending soon: 30/60/90 chips, days left, amber row. 5 Record renewal on one: dialog starts the day after the end; save; the row leaves the amber state. 6 Notifications: a 90/60/30 reminder row appears for a contract inside 90 days; none for an offboarded one. 7 As Admin, Delete appears only on a client created in the last 14 days and never offboarded; an employee never sees it. 8 Analytics > Clients: offboarded this month and reasons. 9 390px: both dialogs, the client page and the ending-soon list.

## 52b. Step 117c, part A: the lead form has no Offer (front-end only; nothing committed, pushed or deployed)

**What changed.** New and Edit lead forms no longer have the Offer section (pricing mode, one-time cost, monthly/annual, recurring type, billing starts, derived total). Headcount and the rest are as in `lead-form.html`. A lead is created without an offer; the offer is only recorded from the lead page (Record offer / Revise offer). Saving the form never sends an offer column and never creates or revises an offer version: `lib/leadForm.js` exports `OFFER_KEYS` and `buildLeadPayload` deletes every one of them (an edited lead's own columns are spread into the form, so they had to be stripped). Editing a lead with versions leaves the offer exactly as it was. Removed code only the form used: `offerOfPayload`, `payloadHasOffer`, `payloadFromOffer` (leadOffer.js), `valueForSave` (leadValue.js), `billingStartOptions`, per-employee validation, the form's offer imports.

**Import/export** are untouched (not edited). Import still writes the old offer columns on the lead (one-time cost, monthly/annual, etc.); it does NOT create offer versions. The first Revise offer on such a lead writes version 1 from those columns (existing `revise_lead_offer` behaviour). Convert to client still reads the current stored version (`leadWithCurrentOffer`, tested).

**Tests**: logic (no offer keys on create/edit, validation) and browser on the harness (no Offer card, insert/update payloads without offer columns, no lead_offer_versions write or revise_lead_offer call, 390px no sideways scroll). design:diff lead-form 5.14%, height 1599 = 1599.

## 53. Step 117c, part B: one shared Columns control (front-end only; nothing committed, pushed or deployed)

**Component**: `components/ui/ColumnsControl.jsx` replaces `ColumnsMenu.jsx` (deleted) on Prospects, Leads, Clients, Tasks and Meetings, per `column-picker.html`: outline button with sliders icon + "Columns", teal with the count when the choice differs from the list's defaults; 300px popover (header COLUMNS + Reset to default, 44px rows, teal ticks, first column greyed with lock and "always shown", footer "N of M shown", scrolls after 9 rows); on a phone (<=640px) a bottom sheet with 48px rows, a "+ N more, scroll" hint and a Done button. Keyboard: Escape closes (focus back on the button), Space toggles, arrows/Home/End move. Pure helpers `shownCount`, `isCustomised` in `lib/tableColumns.js`.

**Lists**: Leads and Prospects keep their column sets, defaults and storage untouched. New, with defaults equal to what each list drew before (all on): `lib/listColumns.js` (Clients 9, Tasks 5, Meetings 4), `stores/listColumnsStore.js`, stored per person and company via `useColumnPrefs` under `accord.clients.columns`, `accord.tasks.columns`, `accord.meetings.columns`. Clients widths are scaled so a fixed table still adds to 100%; Tasks' grid follows the shown columns; Meetings' time block and the related/location line follow theirs. The Clients control is hidden in the Contracts ending soon view (a different table with its own columns).

**Differences from the design's column sets** (real columns kept, per the brief): Leads design 14 / real 17: real also has Designation, Email, Proposal date, Scope of Customization, Created; design also has Next follow-up and Comments, which do not exist in the real list; names differ (design Assigned manager, One-time, Monthly; real Assignee, One time, MMC / AMC); real default is 5 shown (Company, One time, MMC / AMC, Source, Priority), design example shows 6. Prospects design 9 / real 9, same columns and names; the design example shows 3 (Company, Comments, Last activity), real default is 4 (Company, Category, Status, Comments). Clients design 9, example shows 6 / real 9, all on by default (names: design Company, Monthly amount; real Client, Monthly, ex VAT). Tasks design 7 (Title, Related to, Due, Priority, Status, Assigned to, Created) / real 5 (Task, Related, Priority, Due, Assignee; no Status or Created column). Meetings design 7 (Title, When, Related to, Attendees, Answers, Location, Status) / real 4 (Meeting, When = time block, Related to, Location; no Attendees, Answers or Status column).

**Harness**: screen `column-picker` (Leads popover 6.48%, heights 481 = 481; phone sheet 3.85%, 467 = 467). design:diff after the change: prospects-list 9.17, leads-list 5.92, clients-list 4.57, tasks-list 3.53, meetings-list 5.38, clients-ending-soon 9.80.

**Unverified**: real-device phone use; the control with a company switch mid-session.

## 54. Step 118, part A: the Add activity dialog (front-end only; nothing committed, pushed or deployed)

Design: `add-activity.html` (v3h). One dialog (620px; a full-height sheet under 640px, new `sheet` prop on `Modal`) for Call, Email, Meeting (already happened) and Note: `components/leads/AddActivityDialog.jsx`. Fields: Call "What was said" + When; Email Subject + "What was sent" + the existing "Offer in this email" block (text now "Optional. Link a version or record a new one.") + When; Meeting "What happened" + When (hint "To plan a future meeting use New meeting on the lead page."); Note: Note only. "Set a follow-up" switch, quick choices Tomorrow / In 3 days / Next week / Pick a date, Due date (DatePicker), Task title (optional, shown as "Follow-up, <name>"): it creates a task for the record (type Follow-up, related to the lead/client). Button "Save to History". The old Outcome box, Attach files, follow-up type select and single follow-up date are gone.
Rules (`lib/leadActivity.js` `validateActivity`): the text box is required; an Email also needs a Subject; a When in the future is refused; a follow-up that is switched on needs a due date. Errors show after the first Save press.
Stored format unchanged: Call/Email/Meeting still `followup_logged` with `followupType`, Note `note_added`. New in the same metadata JSON: `subject` (Email). The When time is stored as the entry's `occurred_at` (a real time, `hasTime` true); Note has no When and uses now. History: an Email with a subject reads "Email sent: <subject>"; the Offer chip and sent-date rules are untouched.
Other callers: Client page uses the same dialog (chip "Client"). Prospect page "Set follow-up" opens it with `followUpOnly` (only the follow-up block, button "Save follow-up"), because a prospect has no History and the old dialog there only created a task.
Differences from the design: When is two fields (date + time) instead of one combined field; the Meeting/Call When has no calendar-in-one picker. "Visit" is no longer offered (existing Visit entries still show). Attach files and Outcome were removed with the old fields, as the design has neither (the hook no longer uploads files from this dialog; the Files tab is unchanged).
design:diff add-activity: call 7.20%, note 8.99%, email 7.30%, meeting 9.45% (heights within 1-16px); add-activity-offer regions still render (6.31 / 10.40).
Tests: logic (21) and browser (about 35: call + follow-up writes the task and the old-format entry, note without task, email subject and offer link, future time refused, 390px full-height sheet).

## 55. Step 118, part B: Settings (front-end + SQL + Edge Function code; nothing committed, pushed or deployed)

**Pages** (`pages/SettingsPage.jsx`, `SettingsSidebar`): left rail YOU (Profile, Notifications, Appearance, Security, Preferences) and WORKSPACE (Company, Email sending; "Admins" tag). Company is for Admin/AGM (as before, RLS enforces it), Email sending for Admins (the function enforces it). The old Integrations page is gone (`IntegrationsSection.jsx`, `lib/integrationsView.js` deleted; `integrationsService`/`useIntegrations` stay, the email composer and calendar use them). `?section=integrations` (also where the OAuth callback returns) opens Email sending for Admins, Profile for others. On a phone the rail is a section selector.

**SQL** `supabase/clean-install/059_settings_members.sql` (also used by Part C): `profiles` + avatar_path, job_title, bio; `company_settings` + logo_path, default_vat_rate; `org_invitations` + emailed_at, last_emailed_at, email_status, emailed_by (guard trigger re-created to refuse browser writes to them); buckets `avatars` and `company-logos` with policies; `public_company_logo_path()` (anon, only when exactly one company exists). Read-only `supabase/verification/059_preview.sql`, PASS/FAIL `059_state.sql`. Tested in in-memory Postgres, run twice.

**Profile** photo upload (`AvatarDialog`, `lib/avatarImage.js`, `lib/storageUpload.js` XHR with progress): choose or drop, JPG/PNG/WebP up to 5 MB with the design's wording, drag + zoom square crop, 512 px JPEG, "Uploading, N%" with Cancel, Remove (confirm dialog). Saved to `profiles.avatar_url` (+ `avatar_path`). `Avatar` finds a photo by NAME (`stores/avatarStore.js`, filled from the team list in `App.jsx`), so the top bar, sidebar footer, Members, comments, meeting guests and History lines show it; `photo={false}` for companies. Fields: name, phone, department, job title, bio (job title/bio in `profiles`, read tolerantly: before 059 they are blank and saving them says 059 is not run). Email and role read-only. Language, time zone and date format are removed (nothing used them).

**Notifications** five switches in `user_preferences.notifications`: bell (meeting answers, overdue tasks, contracts ending soon: `lib/userPrefs.js filterByBell` in the bell and the Notifications page) and e-mail (meeting reminders, meeting changes: Edge Functions). "Follow-ups due" and "Emails that failed to send" are NOT built: no notification of those kinds exists.

**Appearance** per device (`lib/display.js`, localStorage `accord-display`, pre-paint script in `index.html`): size (root text 14/16/18 px), density (`--row-pad-delta` -4/0/+5 px, used by DataTable, Prospects, Tasks and Meetings rows via `rowPad`), reduce animations. Applied at once (the design draws Save/Cancel; there is nothing to save). `appearance.js`, `useAppliedAppearance.js` deleted; no dark theme.

**Preferences** first page after sign-in (`DefaultRedirect`), tasks default sort (inside groups), rows per page 25/50/100 (Prospects, Leads, Clients: Tasks and Meetings are grouped lists with no pages), default export format (every Export button; `.xlsx` written by `lib/xlsxWrite.js`). "Leads default view" not built (no board view).

**Security** change password (current verified), live rules (10 characters, a letter and a number, matches), Sign out (this browser), Sign out everywhere else (`signOut({scope:'others'})`, confirm dialog).

**Company** logo (PNG/SVG/WebP ≤2 MB, shown by sidebar `OrgMark`, `AuthLogos` (sign-in and meeting answer page via the anon RPC, only when one company exists), meeting e-mails (not SVG: mail clients do not draw it)), details, default currency (BDT/USD: new clients converted from a lead; `fmtMoney` fallback), default VAT rate (pre-fills BOTH VAT fields of new terms; blank = the built-in 5 / 15), financial year start (Analytics range "This financial year", `lib/financialYear.js`), time zone fixed Asia/Dhaka. Industry and company size removed (no consumer). `lib/companyDefaults.js` holds currency/VAT for plain code (loaded in `App.jsx`).

**Email sending** status "Working"/"Not set up", provider, sender address, sender name (`email-sending` now returns `fromName`), test e-mail to me, Last problems (last 7 days only, `_shared/sendProblems.ts`). "Last test" dropped (nothing records it).

**Edge Functions changed (not deployed)**: `send-meeting-reminders` (via `_shared/reminderEngine.ts`, `reminderDeliver.ts`) skips a CRM user with reminders off (`email_off`, not marked handled); `send-meeting-invites` skips 'update' and 'cancel' e-mails to a CRM user with "Meeting changes" off (records them as handled, resets the answer on a reschedule, result status `skipped`); the first invitation is still sent; outside guests always get everything. Both and the meeting e-mail show the company logo (`_shared/companyLogo.ts`, `meetingEmail.ts`). `email-sending` as above. Shared: `_shared/emailPrefs.ts`.

**Tests** (scratchpad `t118/`): `b_logic.mjs` 73, `b_edge.mjs` 35 (bundled TS run in node), `b_browser.mjs` (all pass, desktop + 390 px), PGlite SQL twice. build, check:dates/dialogs/selects clean. design:diff: profile 5.2, notifications ~5.7, appearance 5.3, preferences 4.0, security 3.7, company 5.8, email-sending 5.1 (all heights equal), avatar adjust 30 (design uses an illustration), not-accepted 8.4.

**Unverified**: the Edge Function entry files (`index.ts`) were not run (no Deno); real Storage upload/RLS; the XHR progress against the real server; Excel opening the `.xlsx`; non-Admin view of Settings (only logic, not a browser run).

## 56. Step 118, part C: Members (front-end + Edge Function code; nothing committed, pushed or deployed)

**Team tab**: avatars, Role chip, Department, Manager, Status; search; Role and Status are shared custom selects in the header (the old Status chips are gone). A row click (or Enter) opens the member panel (`components/users/MemberPanel.jsx`: right panel, full width on a phone) with Edit details, Change role, Reset password, Deactivate (asks first). "Signed in" is not shown: there is no data for it. The "..." row menu still works and does not open the panel. Roles tab uses the same table style.

**Add member** (`MemberAddModal.jsx`): Full name, Work email, Role, Department, Manager (optional) and three ways: *Email the invitation* (create-invite with `sendEmail: true`; "Invitation sent" with Copy link; if the e-mail fails, "Member added, email not sent" with the reason, Copy link and Try email again), *Copy an invitation link* (no e-mail), *Create with a temporary password* (create-user, now also takes department and manager). `InviteResultDialog.jsx` shows the results.

**Invitations tab** (`PendingInvitations.jsx`): person, role, "Emailed 7 Dec, by Nabil" or "Link only, ...", status chip (Pending N days left / Expired), Resend email (once a minute, disabled while waiting), Copy link, Send again (expired), Revoke (asks first). Accepted invitations are not listed; they are in Team. Helpers in `lib/invitationView.js`.

**Differences from the design**: only the token hash is stored, so "Copy link" and "Resend email" on an existing invitation issue a NEW link and the earlier one stops working (the dialog says so). Revoke also shows on pending rows. design:diff: members 5.6, members-invitations 34.6 (design is a bare card on a grey canvas), add-member-dialog 11.4 (app 732 px vs design 719 px tall).

**Edge Functions changed (not deployed)**: `create-invite` (sendEmail, 60 s cooldown per invitation -> 429 `rate_limited`, returns `email: {requested, sent, kind, error}`), `create-user` (department, managerId validated as an active member, returns `profileUpdated`); shared `_shared/inviteEmail.ts` (house-style e-mail, subject "You are invited to <Company> on Accord CRM", no password in it) and `_shared/inviteMailer.ts` (sends, records emailed_at/emailed_by/email_status/last_emailed_at; never throws).

**Tests** (scratchpad `t118/`): `c_edge.mjs` 21, `c_logic.mjs` (invitation helpers) all pass, `c_browser.mjs` all pass (desktop + 390 px: no overflow, dialog and panel fit), build, check:dates/dialogs/selects clean.

**Unverified**: entry files (`index.ts`) not run (no Deno); real e-mail delivery; create-user setting department/manager may be refused by the profiles guard trigger (reported through `profileUpdated`, the user is still created).
