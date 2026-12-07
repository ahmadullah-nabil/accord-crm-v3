// ─── LinkedText ───────────────────────────────────────────────────────────────
// step089. Plain text with its http(s) links and email addresses made clickable.
// Built from lib/linkify.js parts as React elements — never innerHTML — and only
// http(s) / mailto hrefs exist, so pasted text cannot inject script. Line breaks
// are the caller's `whitespace-pre-wrap`.
import React from 'react'
import { splitLinks } from '../../lib/linkify.js'

export function LinkedText({ text }) {
  return (
    <>
      {splitLinks(text).map((p, i) => (p.type === 'text'
        ? <React.Fragment key={i}>{p.value}</React.Fragment>
        : (
          <a key={i} href={p.href} target={p.type === 'url' ? '_blank' : undefined} rel="noopener noreferrer"
             onClick={(e) => e.stopPropagation()}
             className="text-teal-700 hover:underline break-all">{p.value}</a>
        )))}
    </>
  )
}

export default LinkedText
