// ─── ClientRecordContent ──────────────────────────────────────────────────────
//
// step071. What a client IS, as data: its badges and field groups. Shared by the
// side panel and the full record page, for the same reason as LeadRecordContent:
// add a field here and it appears on both, and the two cannot drift.
//
// No tabs yet. Leads/Contacts get Timeline, Tasks, Meetings, Files and Emails
// from backing tables keyed on a related type, and 'Client' is not one of the
// types those tables know about. That is its own step.
//
// Every field renders "—" when blank.

import React from 'react'
import {
  Boxes, Users, Banknote, Tag, Layers, User, Wallet, CalendarDays, FileText,
  Hash, Phone, ClipboardCheck, Award, Landmark, RefreshCw, Link2, AlertTriangle,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar } from '../ui/Avatar.jsx'
import { FieldGroup, RecordField } from '../ui/FieldGroup.jsx'
import { useOrgModules } from '../../hooks/useOrgModules.js'
import { monthlyAmount, pricingLabel, fmtMoney } from '../../lib/clientPricing.js'
import { statusColor, paymentStatusColor, fmtDate, fmtBool } from '../../lib/clientsData.js'
import { useContacts } from '../../hooks/useContacts.js'
import { useOpportunities } from '../../hooks/useOpportunities.js'

const DASH = '—'

export function ClientBadges({ client }) {
  if (!client) return null
  const { amount } = monthlyAmount(client)
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {client.status && <span className={`badge ${statusColor(client.status)}`}>{client.status}</span>}
      {client.paymentStatus && (
        <span className={`badge ${paymentStatusColor(client.paymentStatus)}`}>{client.paymentStatus}</span>
      )}
      <span className="ml-auto font-medium text-gray-900 tnum">
        {amount === null ? DASH : `${fmtMoney(amount, client.currency)}/mo`}
      </span>
    </div>
  )
}

function ModulesValue({ modules }) {
  const { splitModules } = useOrgModules()
  if (!modules?.length) return null
  const { known, custom } = splitModules(modules)
  return (
    <span className="flex flex-wrap gap-1">
      {known.map((m) => (
        <span key={m} className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-700">{m}</span>
      ))}
      {custom.map((m) => (
        <span key={m} title="Not a standard module"
              className="text-xs px-1.5 py-0.5 rounded border border-dashed border-gray-300 text-gray-500">
          {m}
        </span>
      ))}
    </span>
  )
}

export function ClientFields({ client }) {
  const { data: contacts = [] }      = useContacts()
  const { data: opportunities = [] } = useOpportunities()
  if (!client) return null

  const { amount, source, overCovered } = monthlyAmount(client)
  const contact = client.contactId     ? contacts.find((c) => c.id === client.contactId)           : null
  const opp     = client.opportunityId ? opportunities.find((o) => o.id === client.opportunityId)  : null
  const SOURCE_LABEL = {
    override: 'manual override', fixed: 'fixed fee', per_employee: 'rate × headcount',
  }

  return (
    <div>
      {/* The four priority fields lead the record, as they lead the list. */}
      <FieldGroup title="Overview">
        <RecordField label="Modules" icon={Boxes} placeholder={DASH}>
          <ModulesValue modules={client.modules} />
        </RecordField>
        <RecordField label="Headcount" icon={Users} mono placeholder={DASH}>
          {client.headcount === null ? null : client.headcount.toLocaleString('en-US')}
        </RecordField>
        <RecordField label="Monthly amount" icon={Banknote} mono placeholder={DASH}>
          {amount === null ? null : (
            <span>
              {fmtMoney(amount, client.currency)}
              {source && <span className="text-xs text-gray-500"> · {SOURCE_LABEL[source]}</span>}
            </span>
          )}
        </RecordField>
        <RecordField label="Status" icon={Tag} placeholder={DASH}>
          {client.status || null}
        </RecordField>
      </FieldGroup>

      <FieldGroup title="Pricing">
        <RecordField label="Model" icon={Banknote} placeholder={DASH}>
          {pricingLabel(client)}
        </RecordField>
        <RecordField label="Rate / employee" icon={Banknote} mono placeholder={DASH}>
          {client.ratePerEmployee === null ? null : fmtMoney(client.ratePerEmployee, client.currency)}
        </RecordField>
        <RecordField label="Fixed fee" icon={Banknote} mono placeholder={DASH}>
          {client.fixedFee === null ? null : fmtMoney(client.fixedFee, client.currency)}
        </RecordField>
        <RecordField label="Employees covered" icon={Users} mono placeholder={DASH}>
          {client.employeesCovered === null ? null : (
            <span>
              {client.employeesCovered}
              {overCovered && (
                <span className="ml-2 text-xs text-amber-700 inline-flex items-center gap-1">
                  <AlertTriangle size={11} /> headcount {client.headcount} is over this
                </span>
              )}
            </span>
          )}
        </RecordField>
        <RecordField label="Monthly override" icon={RefreshCw} mono placeholder={DASH}>
          {client.monthlyOverride === null ? null : fmtMoney(client.monthlyOverride, client.currency)}
        </RecordField>
        <RecordField label="One-time (OTC)" icon={Banknote} mono placeholder={DASH}>
          {client.otc === null ? null : fmtMoney(client.otc, client.currency)}
        </RecordField>
        <RecordField label="Currency" icon={Banknote} placeholder={DASH}>
          {client.currency || null}
        </RecordField>
      </FieldGroup>

      <FieldGroup title="Account">
        <RecordField label="Group" icon={Layers} placeholder={DASH}>{client.clientGroup || null}</RecordField>
        <RecordField label="Team lead" icon={User} placeholder={DASH}>
          {client.assignee
            ? <span className="flex items-center gap-1.5"><Avatar name={client.assignee} size="xs" /><span>{client.assignee}</span></span>
            : null}
        </RecordField>
        <RecordField label="Payment" icon={Wallet} placeholder={DASH}>
          {client.paymentStatus
            ? <span className={`badge ${paymentStatusColor(client.paymentStatus)}`}>{client.paymentStatus}</span>
            : null}
        </RecordField>
      </FieldGroup>

      <FieldGroup title="Onboarding">
        <RecordField label="Visit" icon={ClipboardCheck} placeholder={DASH}>{client.visit || null}</RecordField>
        <RecordField label="Signing ceremony" icon={Award} placeholder={DASH}>{client.signingCeremony || null}</RecordField>
        <RecordField label="Signing date" icon={CalendarDays} placeholder={DASH}>{fmtDate(client.signingDate)}</RecordField>
        <RecordField label="Registered PF" icon={Landmark} placeholder={DASH}>{fmtBool(client.registeredPf)}</RecordField>
        <RecordField label="Registered GF" icon={Landmark} placeholder={DASH}>{fmtBool(client.registeredGf)}</RecordField>
        <RecordField label="Fund Mgmt" icon={Landmark} placeholder={DASH}>{fmtBool(client.usesFundMgmt)}</RecordField>
      </FieldGroup>

      <FieldGroup title="Links" defaultOpen={Boolean(client.contactId || client.opportunityId || client.leadId)}>
        <RecordField label="Contact" icon={Phone} placeholder={DASH}>
          {client.contactId
            ? <Link to="/contacts" className="text-teal-700 hover:underline">{contact?.name || 'Linked contact'}</Link>
            : null}
        </RecordField>
        <RecordField label="Opportunity" icon={Link2} placeholder={DASH}>
          {client.opportunityId
            ? <Link to="/opportunities" className="text-teal-700 hover:underline">{opp?.title || 'Linked opportunity'}</Link>
            : null}
        </RecordField>
        <RecordField label="Originating lead" icon={Link2} placeholder={DASH}>
          {client.leadId
            ? <Link to={`/leads/${client.leadId}`} className="text-teal-700 hover:underline">Open lead</Link>
            : null}
        </RecordField>
      </FieldGroup>

      <FieldGroup title="Notes" defaultOpen={Boolean(client.notes)}>
        <RecordField label="Notes" icon={FileText} placeholder={DASH}>{client.notes || null}</RecordField>
      </FieldGroup>

      <FieldGroup title="System" defaultOpen={false}>
        <RecordField label="Created" icon={CalendarDays} placeholder={DASH}>
          {client.createdAt ? client.createdAt.slice(0, 10) : null}
        </RecordField>
        <RecordField label="Updated" icon={CalendarDays} placeholder={DASH}>
          {client.updatedAt ? client.updatedAt.slice(0, 10) : null}
        </RecordField>
        <RecordField label="Client ID" icon={Hash} mono placeholder={DASH}>
          <span className="text-xs text-gray-500 break-all">{client.id}</span>
        </RecordField>
      </FieldGroup>
    </div>
  )
}
