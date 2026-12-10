// step115b Batch 3: the frame every full detail page shares (design-reference/*-detail.html):
// 24px/32px/32px padding, 20px gap, and the "Leads / Carnival Internet" breadcrumb (13px, muted, name 600 ink).
// The app's <main> already pads 24px, so the page cancels it (-m-6) and applies its own.
// `crumb` = { label: 'Leads', to: '/leads' }. The crumb is a real link, so Back / the link return to the list with its saved tab,
// `narrow` puts the breadcrumb row in the 820px centred column (task-detail). Filters and search live in the list stores.
import React from 'react'
import { Link } from 'react-router-dom'

export function DetailPage({ crumb, name, actions = null, narrow = false, children }) {
  return (
    <div className="-m-6 px-8 pt-6 pb-8 flex flex-col gap-5 min-h-full">
      <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-3 ${narrow ? "w-[820px] max-w-full mx-auto" : ""}`}>
        <div className="text-[13px] text-gray-500">
          <Link to={crumb.to} className="hover:underline">{crumb.label}</Link>
          {' / '}
          <span className="text-gray-900 font-semibold">{name}</span>
        </div>
        {actions}
      </div>
      {children}
    </div>
  )
}

export default DetailPage
