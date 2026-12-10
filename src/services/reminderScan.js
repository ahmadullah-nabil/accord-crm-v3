// ─── reminderScan (step114) ──────────────────────────────────────────────────
// The advance-invoice reminder. Not one task per invoice: the scanner keeps ONE open task per client
// for the NEXT invoice date (billing_timing = 'advance' only). When that date passes, or the task is
// completed, the next scan creates the one for the following invoice. Creation is idempotent per
// client + due date, so a re-run or a re-save never duplicates. Price-review, renewal and commitment
// reminders are created in the database (RPC / trigger), not here.
import { supabase } from '../lib/supabaseClient.js'
import { getAllActiveTerms } from './commercialTermsService.js'
import { computeTerms, advanceInvoiceDue, ADVANCE_INVOICE_TAG, taka } from '../lib/commercialTerms.js'
import { termsFormFromTerms, termsCalcInput } from '../lib/termsForm.js'

/** Pure: which tasks to create, given terms, clients and the existing advance_invoice tasks. */
export function planAdvanceInvoiceTasks({ terms, clients, tasks, today }) {
  const byClient = new Map(clients.map((c) => [c.id, c]))
  const out = []
  for (const t of terms) {
    if (t.billingTiming !== 'advance') continue
    const c = byClient.get(t.clientId)
    const start = c?.contract_start_date || t.startDate
    const term = c?.term_months
    if (!c || !start || !term) continue
    const calc = computeTerms(termsCalcInput(termsFormFromTerms(t), { startDate: start, termMonths: term }, today))
    if (!calc.invoices.length) continue
    const mine = tasks.filter((k) => String(k.related_id) === String(c.id))
    const inv = advanceInvoiceDue(calc.invoices, mine, today)
    if (inv) out.push({ client: c, invoice: inv })
  }
  return out
}

export async function ensureAdvanceInvoiceTasks(today, actorName = '') {
  const terms = (await getAllActiveTerms()).filter((t) => t.billingTiming === 'advance')
  if (!terms.length) return 0
  const { data: clients, error: cErr } = await supabase.from('clients').select('id, name, status, assignee, assigned_manager_name, contract_start_date, term_months')
  if (cErr) throw new Error(cErr.message)
  const { data: tasks, error: tErr } = await supabase.from('tasks').select('related_id, due_date, status')
    .eq('related_type', 'Client').contains('tags', [ADVANCE_INVOICE_TAG])
  if (tErr) throw new Error(tErr.message)
  // step117b: an offboarded client is never reminded (no new advance-invoice task).
  const plan = planAdvanceInvoiceTasks({ terms, clients: (clients ?? []).filter((c) => c.status !== 'Offboarded'), tasks: tasks ?? [], today })
  let created = 0
  for (const { client, invoice } of plan) {
    const { error } = await supabase.from('tasks').insert({
      title: `Raise the advance invoice for ${client.name || 'the client'}`,
      description: `Invoice ${invoice.index}: ${taka(invoice.total.gross)} With VAT, period ${invoice.periodStart} to ${invoice.periodEnd}.`,
      status: 'Todo', priority: 'Medium', due_date: invoice.date,
      assignee: client.assigned_manager_name || client.assignee || actorName || null,
      related_type: 'Client', related_id: String(client.id), related_label: client.name || '',
      tags: [ADVANCE_INVOICE_TAG], type: 'Follow-up', created_by: actorName || '',
    })
    if (!error) created++
  }
  return created
}
