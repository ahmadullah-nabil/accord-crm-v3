Company logos for the sidebar company switcher
==============================================

Drop a file here named after the organization's SLUG (the short name in the
organizations table, e.g. "ace-advisory") and the app picks it up with no code
change. Accepted names, tried in this order:

    <slug>.svg
    <slug>.png
    <slug>.webp

Example:  public/brand/ace-advisory.png

If no file exists (or it fails to load) the switcher shows a round badge with the
company's initials instead, never a broken image.

Notes
- A wide, transparent-background logo about 3:1 works best; it is shown 22px high.
- Accord Technologies Limited ("accord") keeps its built-in logos from /public
  (accord-logo-black.svg / accord-logo-white.svg); a file here named accord.* is
  only used if those are removed.
- Restart `npm run dev` after adding a file if it does not show immediately.

Collapsed-sidebar icon (optional)
--------------------------------
The collapsed sidebar shows a SQUARE mark, never the wide logo. Optional files,
square with a transparent background and at least 128px:

    public/brand/accord-icon.png
    public/brand/ace-advisory-icon.png

(<slug>-icon.svg, .png, .webp are tried in that order.) Without a file the
initials badge is shown: "A" for Accord, "AA" for ACE Advisory.
