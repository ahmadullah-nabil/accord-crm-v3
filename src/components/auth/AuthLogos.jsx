// ─── AuthLogos ────────────────────────────────────────────────────────────────
//
// step098. The company logos at the top of the sign-in card, side by side with a
// thin divider. Files are resolved by slug through lib/orgBranding.js (svg, png,
// webp, in that order). When none loads, the company NAME is shown as a quiet text
// wordmark, so the card never breaks. Height is fixed up front (no jump on load);
// max-width keeps a much wider logo balanced against a narrower one.

import React, { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { logoCandidates, AUTH_BRANDS } from '../../lib/orgBranding.js'
import { getPublicLogoUrl } from '../../services/settingsService.js'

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

// step118: when the company has uploaded a logo (Settings, Company) and is the only company, that logo is shown here (sign-in and the
// meeting answer page, which are seen before anyone signs in: public_company_logo_path() in 059). Otherwise the brand pair below.
export function AuthLogos() {
  const { data: uploaded } = useQuery({ queryKey: ['public-company-logo'], queryFn: getPublicLogoUrl, staleTime: 10 * 60 * 1000, retry: false })
  if (uploaded) {
    return (
      <div className="flex items-center justify-center mb-2">
        <img src={uploaded} alt="Company logo" draggable={false} className="block h-[42px] w-auto max-w-[14rem] object-contain select-none" data-testid="company-logo" />
      </div>
    )
  }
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
