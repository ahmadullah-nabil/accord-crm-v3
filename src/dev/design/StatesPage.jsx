// step115b: dev-only host for design-reference/states.html. Lays the REAL shared state components out
// the way the design file does, so design:diff can compare them. Never part of a production build.
import React from 'react'
import { EmptyCard, LoadingCard, ErrorCard, NotFoundCard, ConfirmDialog, ToastView } from '../../components/ui/StateCards.jsx'

const Col = ({ label, children }) => (
  <div className="flex flex-col gap-2 w-[420px]">
    <div className="font-bold text-ds-13 text-gray-500">{label}</div>
    {children}
  </div>
)

export default function StatesPage() {
  return (
    <div className="w-[1440px] min-h-[640px] box-border bg-[#D9DEE3] flex justify-center items-start px-6 py-12 text-sm leading-[1.45]">
      <div className="grid grid-cols-3 gap-7 items-start">
        <Col label="Empty list">
          <EmptyCard title="No leads here yet" description="Leads you add or convert from prospects appear here."
            action={<button type="button" className="btn-primary px-[18px]">New lead</button>} />
        </Col>
        <Col label="Loading"><LoadingCard /></Col>
        <Col label="Error">
          <ErrorCard title="We could not load clients" description="Check your connection and try again. Nothing was changed." onRetry={() => {}} />
        </Col>
        <Col label="Not found">
          <NotFoundCard title="This client was not found" actionLabel="Back to clients" onAction={() => {}} />
        </Col>
        <Col label="Confirm delete">
          <ConfirmDialog inline open title="Delete Petromax LPG?" confirmLabel="Delete client"
            body="This removes the client, its terms, contacts, commitments and documents. The original lead returns to the Leads list. This cannot be undone."
            onCancel={() => {}} onConfirm={() => {}} />
        </Col>
        <Col label="Toasts">
          <div className="flex flex-col gap-2.5">
            <ToastView>Client created</ToastView>
            <ToastView>Terms saved. Reminders updated.</ToastView>
            <ToastView kind="error">Could not save. Try again.</ToastView>
          </div>
        </Col>
      </div>
    </div>
  )
}
