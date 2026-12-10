// ─── OrgMark ──────────────────────────────────────────────────────────────────
//
// step073, extended in step084. A company's logo, or its initials badge. Which
// image to try comes from lib/orgBranding.js (by slug). Each candidate is tried in
// order; when the last one fails to load, the initials badge is shown — never a
// broken-image icon.
//
//   variant="full"  the wide logo (expanded sidebar, company list)
//   variant="icon"  a SQUARE mark of `height` x `height` (collapsed sidebar). It
//                   never uses the wide logo: <slug>-icon.* or the initials badge.

import React, { useState, useEffect } from 'react'
import { logoCandidates, iconCandidates, initials, iconText } from '../../lib/orgBranding.js'

// step118: `logoUrl` (the logo uploaded under Settings, Company) is tried first; if it fails to load the slug files and the initials follow.
export function OrgMark({ slug, name, height = 22, variant = 'full', className = '', logoUrl = null }) {
  const isIcon = variant === 'icon'
  const base = isIcon ? iconCandidates(slug) : logoCandidates(slug)
  const candidates = logoUrl ? [{ src: logoUrl }, ...base] : base
  const [idx, setIdx] = useState(0)
  useEffect(() => { setIdx(0) }, [slug, variant, logoUrl])

  const c = candidates[idx]
  if (!c) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center rounded-md bg-gray-200 text-gray-700
                    font-semibold text-xs tracking-wide flex-shrink-0 ${className}`}
        style={{ height, width: height }}
      >
        {isIcon ? iconText(slug, name) : initials(name)}
      </span>
    )
  }
  const next = () => setIdx((i) => i + 1)
  if (isIcon) {
    return (
      <span className={`inline-flex flex-shrink-0 ${className}`} aria-hidden="true">
        <img src={c.src} alt="" onError={next} style={{ height, width: height }}
             className="rounded-md object-contain" />
      </span>
    )
  }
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
