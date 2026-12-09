// ─── AuthLogos ────────────────────────────────────────────────────────────────
//
// step098. The company logos at the top of the sign-in card, side by side with a
// thin divider. Files are resolved by slug through lib/orgBranding.js (svg, png,
// webp, in that order). When none loads, the company NAME is shown as a quiet text
// wordmark, so the card never breaks. Height is fixed up front (no jump on load);
// max-width keeps a much wider logo balanced against a narrower one.

import React, { useState, useEffect } from 'react'
import { logoCandidates, AUTH_BRANDS } from '../../lib/orgBranding.js'

function BrandLogo({ slug, name }) {
  const candidates = logoCandidates(slug)
  const [idx, setIdx] = useState(0)
  useEffect(() => { setIdx(0) }, [slug])
  const c = candidates[idx]
  const next = () => setIdx((i) => i + 1)
  const img = 'block h-[42px] w-auto max-w-[7rem] sm:max-w-[9rem] object-contain select-none'

  return (
    <div className="h-[42px] flex items-center min-w-0">
      {!c ? (
        <span className="text-sm font-semibold text-gray-700 leading-tight text-center">{name}</span>
      ) : (
        <>
          <img src={c.src} alt={name} onError={next} draggable={false}
               className={`${img} ${c.darkSrc ? 'dark:hidden' : ''}`} />
          {c.darkSrc && (
            <img src={c.darkSrc} alt={name} onError={next} draggable={false}
                 className={`${img} hidden dark:block`} />
          )}
        </>
      )}
    </div>
  )
}

export function AuthLogos() {
  return (
    <div className="flex items-center justify-center gap-4 sm:gap-[18px] mb-2">
      {AUTH_BRANDS.map((b, i) => (
        <React.Fragment key={b.slug}>
          {i > 0 && <span aria-hidden="true" className="w-px h-[34px] bg-gray-300 flex-shrink-0" />}
          <BrandLogo slug={b.slug} name={b.name} />
        </React.Fragment>
      ))}
    </div>
  )
}

export default AuthLogos
