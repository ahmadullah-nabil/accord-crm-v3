# Design reference, v3 additions

Unzip over C:\\dev\\accord-crm-v3\\design-reference\\ (meeting-form.html REPLACES the old one). The dashboard is not included: it is still being decided, keep dashboard.html as it is.

| File | App screen | Notes |
|---|---|---|
| confirm-dialogs.html | Every delete, discard and cancel confirmation | One reusable in-app dialog. Never window.confirm, alert or prompt. Red button for deletes, safe choice on the left, Enter confirms, Esc cancels, focus on the safe button for deletes. Bulk delete of more than 10 asks to type DELETE. |
| meeting-form.html | New and edit meeting (replaces v2) | No Type field. Time opens a picker (hour, minute in 5-minute steps, AM/PM, Asia/Dhaka), typing still works. Button reads Save and send invitations. |
| rsvp-page.html | Public page /meeting-rsvp (no login, no sidebar) | Four states: choose and confirm, thank you, cancelled, old or invalid link. The answer is recorded only when Confirm is pressed. |
| invitation-emails.html | Email templates | Invitation, time changed, cancelled, 30-minute reminder. Text above the buttons is mandatory. |
| clients-ending-soon.html | /clients tab Contracts ending soon | 30 / 60 / 90 day chips, reminders at 90, 60, 30 days, amber note after the end date until renewal is recorded. |
| offboard-dialog.html | Offboard and Reactivate a client, offboarded client header | Replaces Delete for clients that leave. Delete stays only for clients added by mistake. |
| lead-offer.html | Lead page: Offer and proposal, Revise offer | One offer per proposal, every revision is a new version, old prices kept. |
| client-headcount.html | Client terms: one Headcount field | Per-employee pricing bills on the headcount of the month (monthly headcount history). Flat price shows Covers up to N employees and the per-employee rate, with an amber note if headcount is above the covered number. |

Sample names, dates and amounts are placeholders. Keep design notes (italic grey notes under screens) out of the product.
