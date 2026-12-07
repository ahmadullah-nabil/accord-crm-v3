// ─── Leads module switches ────────────────────────────────────────────────────
//
// step076. ONE place to turn lead STAGES back on.
//
// With the flag false the Leads module shows no stage anywhere: no Stage column
// or dropdown, no stage filter or chips, no Kanban (it is stage-based), no
// stage in the form, badges, search results, export or import template.
// The leads.stage column and its data are untouched, and new leads are saved
// with DEFAULT_LEAD_STAGE so the column is never blank.
//
// Flip to true and rebuild/refresh: the code paths are all still there.
export const LEADS_STAGE_ENABLED = false

/** What new leads get while stages are off (matches the column default). */
export const DEFAULT_LEAD_STAGE = 'New'
