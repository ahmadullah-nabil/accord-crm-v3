# VERIFY-CHECKLIST-069 — manual checks

**Step 069. Written 17 Aug 2026.** Nothing in this file was executed by the
author — there is no live Supabase session or provider account in the sandbox
this was written in. Every "expected" result below is derived from reading the
code and migrations, and every file reference is there so you can check it.
**Where a UI label is marked ⚠ it was not confirmed in the source; trust the
screen over this file.**

Run the SQL first: `supabase/verification/069_migration_state.sql`. If it
reports FAILs, fix those before the manual checks — several manual failures
below are just a missing migration seen from the UI.

---

## A. Before you start

| # | Do this | Why |
|---|---|---|
| A1 | Run `supabase/verification/069_migration_state.sql` in the SQL Editor. Read every FAIL. | A missing 022a / 023a / 024a / 028 / 030 makes parts of B and C fail for a reason that has nothing to do with the feature. |
| A2 | **Turn Brave Shields off** (lion icon → Shields down) for `accord-crm-v3.vercel.app`. | `HANDOVER-FRONTEND-3.md` records 20–55 s round trips and `net::ERR_HTTP2_PING_FAILED` from a machine with Shields on. A 55 s stall in a calendar sync is indistinguishable from a failure. |
| A3 | Open Vercel → the project → Deployments. Confirm the newest deployment is commit `3f251a7` (step068) and **Ready**. | `HANDOVER-FRONTEND-3.md`: "pushed is not deployed". |
| A4 | Open Supabase → Edge Functions. For each of `calendar-sync`, `integration-disconnect`, `integration-list`, `oauth-callback`, `oauth-start`, `send-email` check **Last updated** is on/after 16 Aug 2026. If not, deploy (`npx supabase functions deploy <name>`). | step065 (`25a77ed`) changed all six and added `_shared/tenancy.ts`. A push does not deploy them. `oauth-callback` now upserts on `org_id,user_id,provider,provider_account_id`, so it **needs migration 028's unique index** — a stale function with a fresh index (or the reverse) breaks reconnects. |
| A5 | If your Google connection is more than 7 days old, **reconnect it first** (Settings → Workspace → Integrations). | The OAuth app is in Testing mode; refresh tokens expire in 7 days. The first failure would be `invalid_grant`, which reads exactly like a code bug (`HANDOVER-FRONTEND-4.md`). |
| A6 | Sign out and back in once so your token is minted by the current hook. | Old tokens carry no `org_id` claim (`HANDOVER.md` §NEXT 1). If a page is empty, suspect a stale token before a policy. |

Sign out: top bar → your avatar/profile dropdown → **Sign out**
(`src/components/layout/Navbar.jsx`, `ProfileDropdown`).

**Needs a second tenant or a second browser profile:** C1 does not. B1–B5 do
not (B1 needs an attendee address you can read, not a second tenant). Section C
steps 2–5, checks 4.1, 4.3, 4.4, 4.5, 4.6, 4.7 and the D checks all do. Use an
**incognito window or a separate Chrome profile** — two Supabase sessions in
one profile share `localStorage` and overwrite each other, which looks like an
isolation failure and is not (`MULTI-TENANT-RUNBOOK.md`).

---

## B. The five VERIFY checks

Origin: `HANDOVER-FRONTEND-3.md` §"What is actually left" item 1, repeated in
`HANDOVER-FRONTEND-4.md`. **Never run in any of the 20 batches since.**
Sync is **not automatic** — saving a meeting mails nobody. Run them in order.

Optional read-only confirmations (SQL Editor) are given after each check. They
select named columns only; none prints a token.

### B1 — Create a meeting with an attendee, then **Add to calendar**

**Click path**
1. Sidebar → **Meetings** (`/meetings`). Use the create control on that page
   (⚠ button label not confirmed; the dashboard rail's `+` also creates one).
2. Fill title, **date and time** (both are required), add **one attendee whose
   inbox you can open** via the attendee picker. Save.
   Saving alone must send nothing — the form says so
   (`MeetingFormModal.jsx:430`).
3. Open the record: click the row, then open the full page `/meetings/<id>`.
   The **calendar sync card** sits under the fields, above the tabs
   (`CalendarSyncCard.jsx`, mounted through `RecordShell` `children`).
4. Click **Add to calendar**.

**You must be the organiser.** The button needs date + time + `organizerId ===
your own user id` (`HANDOVER-FRONTEND-4.md`). If it is greyed out, the card
lists the reasons as bullets under the text — that is a correct disabled state,
not a bug. Create the meeting yourself; do not open someone else's.

**Expected**
- Card flips from "Will invite: …" to **"Invited: …"** and the buttons become
  **Update & notify / Update quietly / Cancel event**.
- The event appears in the connected Google / Microsoft / Zoho calendar.
- The attendee receives an invitation (Zoho's comes from
  `noreply@zohocalendar.com`, `HANDOVER.md` issue 8).
- Optional SQL: `select id, title, sync_status, provider, external_event_id
  from public.meetings order by created_at desc limit 3;` → `sync_status`
  = synced, `external_event_id` not null.

**Failure looks like**
| Symptom | Likely cause |
|---|---|
| Button disabled with bullets | Not the organiser, or no date/time. Not a bug. |
| Spinner for 20–55 s then error | Brave Shields (A2). |
| Error mentioning `invalid_grant` / "reconnect" | Google refresh token expired (A5). |
| "…no longer exists" / 404 wording about *that meeting* | `assertOrgAccess` in `calendar-sync` rejected it: the meeting's `org_id` is not in your memberships (step065). Check you are acting in the org that owns it (switcher). |
| `null value in column "org_id" of relation "meetings"` | **022a not applied** (`meetings_fill_org` trigger missing). The SQL script's 022a rows will say FAIL. |
| Card shows "Try again" | Sync failed; the error text is on the card. Get the message from DevTools → Network → the `calendar-sync` request → **Response** before theorising. |
| "Could not find a calendar account" / needs account | No calendar capability connected for the **current org** — integrations are per-org since 028 (see 4.7). |

### B2 — Edit its time → **Update & notify**

**Click path** On the same record, edit the time (the edit control in the
panel/page — Edit button on the record header), save, then click
**Update & notify** on the sync card.

**Expected** Event time moves in the provider calendar; attendee gets an
update email. **Update quietly** (also on the card) should move the event
**without** emailing — worth testing once to confirm the two differ.

**Failure looks like** Event unchanged in the calendar (the CRM edit saved but
the card was never pressed — editing does not sync), or the card stays on
"synced" with old time. Duplicate invitations = the idempotency key failed
(`calendar-sync/index.ts` header comment); note it and stop.

### B3 — **Cancel event**

**Click path** Same card → **Cancel event** (red, needs confirm if prompted).

**Expected** Event is cancelled in the provider; attendee gets a cancellation;
the **CRM meeting is kept** (tooltip: "The CRM meeting is kept").
Optional SQL as B1 → `sync_status` reflects cancelled.

**Failure looks like** Meeting deleted from the CRM (wrong — tooltip says it is
kept), or event still live in the calendar.

### B4 — Send a plain email

**Click path** Sidebar → **Contacts** → open a contact **that has an email
address** (the Mail button is disabled otherwise: tooltip "This contact has no
email address") → the **Mail** icon in the record header
(`ContactRecordContent.jsx:378`) → write a short body including
`{{contact_name}}` → **Preview** first → **Send**.

**Expected**
- Preview substitutes the contact's name; an unknown `{{token}}` is left
  intact (that is how a typo is caught).
- The message arrives. The record **timeline** shows "sent an email",
  expandable to recipients and a text excerpt.
- Optional SQL: `select id, status, subject, provider, provider_message_id,
  org_id from public.email_messages order by created_at desc limit 3;`
  → `status = 'sent'`, `org_id` not null.
- **Sent folder:** Google and Microsoft are `native`. **Zoho is `unverified`**
  (`PHASE1_SEND_EMAIL.md`): send one from a connected Zoho account and look in
  Sent. If it is there, change `sentCopy` to `'native'` in
  `supabase/functions/_shared/providers/zoho.ts`. If not, the fallback costs a
  new scope (`ZohoMail.folders.READ`) — a decision, not a fix.

**Failure looks like**
| Symptom | Cause |
|---|---|
| A **"Connect a mailbox first"** panel | No mailbox connected in this org. This is the *designed* no-mailbox path — it should be a prompt, not an error. |
| `invalid_recipient` naming an address | Malformed recipient. Also a designed path; try it once deliberately. |
| `null value in column "org_id" of relation "email_messages"` | **022a not applied** — sends die at the logging step (`HANDOVER.md`). |
| "Your mailbox needs reconnecting" | Token expired/revoked (A5). |

### B5 — Upload a file to a contact, then compose from that contact

**Click path** Contacts → a contact → the **Files** tab
(`ContactRecordContent.jsx:314`) → drop a file on the dashed zone or click
**browse** ("Up to 25 MB each") → confirm it lists. Then **Mail** → in the
composer click **Attach from this record** → tick the file → **Send**.

**Expected** File lists with real filename; the email arrives **with the
attachment**; `email_attachments` has a row linking message ↔ attachment.
Use a file under **4 MB** first (Microsoft Graph's `sendMail` ceiling), then
one near 10 MB on Google/Zoho.
Optional SQL: `select filename, size_bytes, org_id, storage_path from
public.attachments order by created_at desc limit 3;` — `storage_path` must
begin with **your org id** (`026_attachments.sql`: path = `{org_id}/yyyy/mm/…`).

**Failure looks like**
| Symptom | Cause |
|---|---|
| Upload fails "new row violates row-level security" | `026` storage policies missing, or you are acting in an org other than the path prefix. SQL script 026 rows. |
| Send fails "One of the attached files no longer exists" | `assertOrgAccess` (step065) judged the file to belong to an org you are not in. By design it reads as "gone", not "forbidden". |
| Send fails on size | Provider ceiling — Graph ~4 MB; Zoho needs its upload API (`PHASE1_SEND_EMAIL.md`). Note which provider. |

---

## C. Runbook checks (`MULTI-TENANT-RUNBOOK.md`)

> ⚠ The runbook is **partly stale** (written 14 Aug, before step065/066). See
> `HANDOVER-FRONTEND-5.md` §"Where the older documents are now wrong". The
> tests below are still valid; section D adds what the runbook predates.

### C1 — Prove the access-token hook is live *(single window)*

1. Supabase → Authentication → **Hooks** → **Customize Access Token (JWT)
   Claims** → enabled, Postgres function `public.custom_access_token_hook`.
2. **Sign out completely, then sign in** (the claim is written when a token is
   minted).
3. DevTools → Application → Local Storage → the `sb-…-auth-token` key → copy
   `access_token` → paste at jwt.io (it is a token for your own session; do not
   share the decoded text).
4. **Expected:** payload contains `"org_id": "00000000-0000-0000-0000-000000000001"`
   (and `org_role`).

**Failure:** no `org_id` claim → the hook toggle is off. **Stop.** A pass in
C2–C4 would only prove the membership fallback works
(`022_multi_tenant_foundation.sql`, `current_org_id()`).

### C2 — Prerequisites *(SQL Editor)*

The SQL script's 028 and 029-era rows must be PASS. You need a second email
address that has **never signed up** (`you+tenant2@gmail.com` works).

### C3 — Provision the second org *(SQL Editor — this one WRITES)*

```sql
SELECT * FROM public.provision_organization(
  'Test Tenant Two', 'test-tenant-two', 'you+tenant2@gmail.com');
```
Expected: one row — org id, the admin email lowercased, an expiry ~90 days out.
This is the only write in this whole checklist apart from the app's own
actions. **Failure:** `permission denied` is correct when run through the app
(revoked from `authenticated`); from the editor it should work.

### C4 — Sign the second admin up *(incognito / second profile)*

1. Incognito → `/signup` (`SignupPage.jsx`) → register with **exactly**
   `you+tenant2@gmail.com`. Use the same casing/spelling as step C3.
2. If email confirmation is on, confirm it and sign in.
3. **Expected:** lands in the CRM, not on the "no organisation" screen.
4. Verify in SQL: the membership query in `MULTI-TENANT-RUNBOOK.md` Step 2 →
   **two rows in two different orgs**.

**Failure:** lands on **NoOrganization** → the invitation did not match
(typo/case) **or** the `on_auth_user_created_membership` trigger is missing
(SQL script 024). Note signup itself works for any address; only an address with
a pending invitation joins an org — any other correctly gets an account with no
organisation (`024_org_onboarding.sql`).

### C5 — Marker records

- Window 1 (Accord): Leads → create a lead named `MARKER-ACCORD`.
- Window 2 (Tenant Two): Leads → create a lead named `MARKER-TENANT2`.

**Failure:** create fails with an RLS error → check `leads_tenant_isolation`
WITH CHECK / hook (C1). The create dialog is the three-step stepper
(step060); the primary button must advance through **Summary** (step061).

### C6 — Checks 4.1 – 4.7

| # | Do this | Pass | Needs 2nd tenant |
|---|---|---|---|
| 4.1 | Tenant Two window → **Leads** | `MARKER-TENANT2` only. `MARKER-ACCORD` must **not** appear | **yes** |
| 4.2 | Accord window → **Leads** | `MARKER-ACCORD` only | single window, but only meaningful after 4.1 |
| 4.3 | Accord: open a lead, copy its URL `/leads/<uuid>`. Paste in the Tenant Two window | **Not-found state**, *not* the record | **yes** |
| 4.4 | Tenant Two → sidebar **Members** (`/users`) | The Tenant Two admin only | **yes** |
| 4.5 | Tenant Two → **Analytics** (`/analytics`) | Figures count Tenant Two rows only (the empty org should show ~zeros plus the marker) | **yes** |
| 4.6 | Accord: Contacts → a contact → **Files** → upload a file; DevTools → Network → copy the object's storage path from the request. Tenant Two window: try to fetch that path (signed URL request for that path, or `GET /storage/v1/object/authenticated/attachments/<path>` with Tenant Two's session) | **Denied** | **yes** |
| 4.7 | Tenant Two → **Settings → Workspace → Integrations** | **No connected account**, even though Accord has one | **yes** |

**4.3 and 4.6 matter most** (`MULTI-TENANT-RUNBOOK.md`): the others show queries
are scoped; these show a *deliberate* reach across the boundary is refused.

**What a failure looks like**
- 4.1 shows `MARKER-ACCORD` → **tenant leak.** Stop; capture `select * from
  pg_policies where tablename='leads';` and the JWT from C1.
- 4.3 shows the record → direct-id access is not isolated. Stop.
- 4.4 shows Accord's people → `profiles` / `memberships` leak (023a/022).
- 4.6 downloads → Storage RLS (026) missing or the object path is not
  org-prefixed. **Serious** — quotations live here.
- 4.7 shows Accord's mailbox → `integration_accounts` not isolated (028) or
  `integration-list` function not redeployed (A4) — it now filters by
  `org_id`.
- *Empty page rather than the expected data* → suspect a stale token first (A6).
- Two sessions fighting → you used one browser profile for both.

### C7 — Row counts *(SQL Editor)*

Run the "Step 5" query in the runbook (also CHECK 7 in
`029_verify_tenant_isolation.sql`). **Pass:** each marker lead sits in exactly
one org. The SQL script's INFO row "organisations and active members" gives a
quick cross-check.

### C8 — Cleanup, or don't

Leaving Test Tenant Two makes future regressions visible. To remove it (check
the id twice, no undo): `DELETE FROM public.organizations WHERE slug =
'test-tenant-two';` The auth user survives and lands on the "no organisation"
screen — worth seeing once.

---

## D. Additional checks the runbook predates (from step065/066, step068)

These are **not** in `MULTI-TENANT-RUNBOOK.md`. They test code merged after it
was written. All need the second tenant's account, so run them **before**
C8 deletes it.

| # | Do this | Expected | Failure looks like |
|---|---|---|---|
| D1 | Accord window → **Members** → **Add User** → invite `you+tenant2@gmail.com` as e.g. Employee. (This is the user who *already has an account* in Tenant Two.) | Invitation row appears in the Pending invitations panel. | RLS error even as Admin → `org_invitations.org_id` default missing (**024a**). |
| D2 | Tenant Two window → reload. | A **pending-invite banner** appears under the top bar (`PendingInviteBanner.jsx`). | No banner → `my_pending_invitations()` missing (030) or the invite email differs in case/spelling. |
| D3 | Click **accept** on the banner. | Confirmation; **you are NOT moved** into Accord (copy says so — `030` `accept_invitation` deliberately doesn't switch). | Membership not created → check `memberships`. |
| D4 | After accepting, the **org switcher** appears in the sidebar above Search (`OrgSwitcher.jsx`) — it is hidden for single-org users. Switch to Accord. | App reloads data; Leads now shows `MARKER-ACCORD` and **not** `MARKER-TENANT2`; no flash of the old org's rows. | Switcher shows the new org name over the **old org's data** → `refreshSession()` failed (the code message says to sign out and in) or the hook is the 022 version (SQL 030 row "custom_access_token_hook() is the 030 version"). |
| D5 | Switch back to Tenant Two. Re-run 4.7 inside each org. | Integrations list is **per org** (028 + `integration-list`). | The same mailbox appears in both → function not redeployed (A4). |
| D6 | Decode a fresh token (C1 steps 2–4) after each switch. | `org_id` changes to the selected org. | Unchanged → hook toggle/function (C1). |
| D7 | Reload `/login` while signed in, and refresh a deep link such as `/leads/<id>` while signed in. (step068) | No flash of the login page, no redirect bounce; spinner then the page. | Briefly shows `/login` → `ProtectedRoute` / `isBootstrapping` regression. |
| D8 | On `/forgot-password`, submit your email. (step068) | The "email sent" confirmation **stays** on screen. | The form comes back blank → the pre-068 unmount bug (`GuestRoute` reading `isLoading`). |

---

## E. Record the result

Copy this into `HANDOVER-FRONTEND-5.md` §"Verification baseline results" (that
section is deliberately blank) — one line per check: **PASS / FAIL / not run**,
with the date and the first error message verbatim for any FAIL. A failure
reported as "didn't work" is not actionable; the response body from
DevTools → Network is.

| Check | Result | Date | Notes / first error verbatim |
|---|---|---|---|
| SQL script FAIL count | | | |
| B1 create + Add to calendar | | | |
| B2 edit + Update & notify | | | |
| B3 Cancel event | | | |
| B4 plain email | | | |
| B5 file + compose | | | |
| C1 JWT has `org_id` | | | |
| 4.1 / 4.2 | | | |
| 4.3 | | | |
| 4.4 / 4.5 | | | |
| 4.6 | | | |
| 4.7 | | | |
| D1–D8 | | | |
