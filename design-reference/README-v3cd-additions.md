# Design reference, v3c additions

Unzip over C:\\dev\\accord-crm-v3\\design-reference\\ .

| File | App screen | Notes |
|---|---|---|
| select-menus.html | Every dropdown (meeting duration, status, priority, assigned manager, billing, price review, filters in Prospects, Leads, Clients, Tasks, Meetings) | Replaces the browser's own dropdown. 44px rows, teal tick on the selected row, search box for long lists, filter chips, status tiles as filter buttons, bottom sheet on phones. |
| add-activity-offer.html | Lead page, Add activity, Email | Optional "Offer in this email": link an existing version, or record a new version. History line shows an Offer chip. Needs the offer versions from Step 117a. |
| meeting-outcome.html | Meeting page, Dashboard Needs attention, Lead History | After a meeting ends: banner, "Record what happened" dialog, History line. Uses the outcome notes already built in Batch 4. |

Sample names and amounts are placeholders.
# Design reference v3d: lead page fix

Replaces two files in design-reference/ (overwrite):

- lead-detail.html: the lead page. The old Offer and Proposal cards are gone. One compact "Offer and proposal" card sits in the right column above Status, 340px wide, with no explanatory sentences.
- lead-offer.html: the same card in three states (flat price with two versions, per employee, no offer yet) and the Revise / Record offer dialog.

Rules shown in the design:
- Card rows: One-time cost, then Monthly maintenance (Flat) or Rate per employee (Per employee). Yearly leads say "Yearly maintenance".
- Flat: "Covers up to N employees" and "Per employee, derived" (monthly fee / current headcount). Per employee: Headcount and "Monthly, derived". Never show "Per employee 0" on a flat offer.
- Then Billing starts and Total value, derived.
- VERSIONS list: each row is "vN, Current badge if latest, date" on the left and "one-time + monthly" on the right, with the change on a second line (amber for a change, grey for First offer). The current version is NOT repeated in a table; text wraps, never clips.
- Revise offer button at the bottom of the card. With no version: "No offer recorded yet." and a Record offer button, no chips, no versions.
- Status card keeps only the selector (helper sentence removed).
- History shows "Offer revised to vN".
