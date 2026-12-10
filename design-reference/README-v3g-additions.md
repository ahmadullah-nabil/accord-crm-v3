# Design reference v3g

- lead-form.html (replaces the old one): the lead form WITHOUT the Offer and Proposal sections. A lead is created without an offer; the offer is recorded from the lead page.
- column-picker.html (new): the Columns control used on Prospects, Leads, Clients, Tasks and Meetings.
  - Button: outline, sliders icon + "Columns". When the set differs from the default it turns teal and shows the number of columns shown.
  - Popover 300px: header COLUMNS + "Reset to default" link; 44px rows with a teal tick box; the first column (the name) is greyed with a lock and "always shown"; hovered row grey; footer "N of M shown". The list scrolls when longer than 9 rows.
  - Phone: bottom sheet, 48px rows, Done button.
  - Choices are remembered per person and per list (same storage the lists use today); Reset to default restores the original set.
  - Column sets per list are in the drawing: Leads (14), Prospects (9), Clients (9), Tasks (7), Meetings (7). Keep each list's existing default columns.
