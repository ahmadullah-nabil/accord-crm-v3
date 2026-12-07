# step070 — visual checklist (text size, sidebar, scale)

Nobody has looked at these screens yet. Run `npm run dev`, browser at **100% zoom**, signed in, light theme first then dark. Test at **1366×768** and **1920×1080** (DevTools device toolbar → Responsive, or resize the window). Also try **2560 wide** once on Dashboard and Leads.

Mark each: OK / problem (note it). "Overflow" = text clipped, a horizontal scrollbar that was not there, or a control pushed out of its box. "Bad wrap" = a label breaking onto two lines where it used to fit, or a number/badge split from its unit.

## Global (every screen)
- [ ] Nothing visibly smaller than the body text of the table rows (floor is 12px).
- [ ] Placeholder and secondary text readable in light AND dark (Settings → Appearance to switch).
- [ ] No page has a large empty area on the right or below the content.
- [ ] Clickable controls feel at least table-row tall (buttons, chips, selects).

## Sidebar (any page)
- [ ] Expanded: items fill the width; hover and active backgrounds span the full item; logo, search, nav labels and user footer share the same left edge.
- [ ] No dead strip on the right. If it still looks too wide, change `--sidebar-w` in `src/index.css` (one place).
- [ ] Collapse toggle works; collapsed rail is 64px, icons centred, tooltips (title) appear on hover; width change animates.
- [ ] "Administration" group and Settings visible for an admin; labels not truncated ("Opportunities", "Notifications").
- [ ] Workspace switcher only appears with two memberships; if you have two, check both expanded and collapsed.
- [ ] Ctrl K hint inside Search is readable and not cramped.

## Dashboard — the high-risk page
- [ ] **1366×768:** calendar shows every week of the month **without a scrollbar inside the month grid**. Note whether Recent deals is hidden (expected under 760px viewport height).
- [ ] **1920×1080:** same, and Recent deals visible with up to 5 rows.
- [ ] Stat tiles: numbers large (24px), labels not clipped, money values do not overflow the tile on a long amount (try a deal over 1,00,00,000).
- [ ] Lead status strip: stage chips wrap cleanly onto a second line instead of overflowing.
- [ ] Calendar header: prev / next / Today / month title on one line; status legend (Pending, Completed, Overdue, Cancelled) wraps rather than overflows.
- [ ] Calendar filter chips (Type, Status, User): dropdown opens, options readable, search field inside fits.
- [ ] Agenda rail: 304px wide; long titles truncate; time + title + dot do not overlap; footer "+ Meeting / + Task" buttons visible without scrolling the page.
- [ ] Day cell: today circle (22px) holds a two-digit number; picked-day ring visible.
- [ ] Click a day: rail switches to that day and back ("Show month").

## List pages — Leads, Contacts, Opportunities, Tasks, Meetings, Notifications
- [ ] Header row (title, count, search, filter buttons, selects) fits one line at 1366, wraps cleanly if not.
- [ ] Facet chips: label, dot and count on one line; row of chips wraps, does not scroll.
- [ ] Table: all default columns visible at 1920; at 1366 horizontal scroll is acceptable only if it was there before. Row height about 38px; cells not clipped; currency/number columns align.
- [ ] Badges (status, priority, stage) fit their cells at 12px without wrapping.
- [ ] Summary bar above the table: figures and labels not clipped.
- [ ] Bulk-select bar, row action menu, column menu: text readable, menu not cut off at the right edge.
- [ ] **Leads and Opportunities Kanban:** columns 240px; card title, company, priority badge, value, `/mo`, source and avatar wrap onto a second line instead of overflowing; "Drop here" visible.

## Record views (each module: panel and full page)
- [ ] Open a record in the side panel and on the full page (Leads, Contacts, Opportunities, Tasks, Meetings).
- [ ] Field labels, values and section headings readable; long values truncate or wrap without breaking the layout.
- [ ] Timeline panel (notes, follow-ups, meeting notes): entries, timestamps, authors, avatar and action buttons do not overlap or wrap badly (this was 10–11px text before — look closely).
- [ ] Attachments tab: file rows, size, buttons fit.
- [ ] Email composer (Mail icon on a contact): To/Subject/Body, attachment chips, Send button fit; no clipped labels.

## Dialogs
- [ ] New lead and New contact: stepper labels, fields, footer buttons (the footer button must stay one `type="submit"` button) fit at 1366×768 **without the footer leaving the screen**; modal body scrolls if tall.
- [ ] New meeting, New task, Import (ImportModal has the most small text), User create/edit modal.

## Other pages
- [ ] Analytics: KPI tiles, charts (axis labels now 12px: check they do not collide), team performance table (rank column 20px wide, two digits).
- [ ] Members (Users): table, role badges, pending-invitations list.
- [ ] Settings: second column about 208px, labels not truncated; open Profile, Appearance, Integrations (Connect button min width), Company. In Appearance: **Display size** shows Compact / Default / Large; try each — the whole app should rescale, nothing breaks at Large (18px) on 1366×768.
- [ ] Settings → Appearance preview tiles still look right.
- [ ] Notifications page and detail panel.
- [ ] Command menu (Ctrl K): rows and the `kbd` hints (now 20px boxes) look right.
- [ ] Login, Signup, Forgot password, Invite pages (headings were 22/26px, now 24/28px): no overflow at 1366×768.

## At Display size = Large (18px), 1366×768
- [ ] Dashboard calendar: weeks still visible without scrolling the grid? (If not, it is acceptable for Large only — tell me.)
- [ ] Sidebar items do not truncate.
- [ ] Tables scroll horizontally rather than break.

## Things I expect might need a nudge
Dashboard calendar height at 1366×768; timeline row wrapping; badges in narrow table columns; Agenda row layout; Kanban cards with long values; EmailComposer chips. Send me screenshots or notes for any that fail and I will fix them by hand rather than shrink text.
