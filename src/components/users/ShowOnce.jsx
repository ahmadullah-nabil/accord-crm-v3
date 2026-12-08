// step106. A secret shown ONE time with a copy button (an invite link or a temporary password).
// It lives only in the parent's state; closing the dialog drops it. Never stored, never logged.
import React, { useState } from 'react'
import { Copy, Check } from 'lucide-react'

export function ShowOnce({ label, value, note }) {
  const [copied, setCopied] = useState(false)
  const copy = () => navigator.clipboard?.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
  return (
    <div>
      <p className="label-base">{label}</p>
      <div className="flex items-stretch gap-2">
        <input readOnly value={value} onFocus={(e) => e.target.select()} aria-label={label}
               className="input-base flex-1 font-mono text-xs" />
        <button type="button" onClick={copy} className="btn-secondary shrink-0">
          {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}
        </button>
      </div>
      {note && <p className="text-xs text-gray-500 mt-2">{note}</p>}
    </div>
  )
}

export default ShowOnce
