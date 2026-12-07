// ─── OrgMark ──────────────────────────────────────────────────────────────────
//
// step073. A company's logo, or its initials badge. Which image to try comes from
// lib/orgBranding.js (by slug). Each candidate is tried in order; when the last
// one fails to load, the initials badge is shown — never a broken-image icon.
// `key={slug}` at the call site is not needed: state resets when slug changes.

import React, { useState, useEffect } from 'react'
import { logoCandidates, initials } from '../../lib/orgBranding.js'

export function OrgMark({ slug, name, height = 22, className = '' }) {
  const candidates = logoCandidates(slug)
  const [idx, setIdx] = useState(0)
  useEffect(() => { setIdx(0) }, [slug])

  const c = candidates[idx]
  if (!c) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center rounded-md bg-gray-200 text-gray-700
                    font-semibold text-xs tracking-wide flex-shrink-0 ${className}`}
        style={{ height, width: height }}
      >
        {initials(name)}
      </span>
    )
  }
  const next = () => setIdx((i) => i + 1)
  return (
    <span className={`inline-flex items-center ${className}`} aria-hidden="true">
      <img src={c.src} alt="" onError={next} style={{ height }}
           className={`w-auto max-w-[9rem] ${c.darkSrc ? 'dark:hidden' : ''}`} />
      {c.darkSrc && (
        <img src={c.darkSrc} alt="" onError={next} style={{ height }}
             className="w-auto max-w-[9rem] hidden dark:block" />
      )}
    </span>
  )
}

export default OrgMark
