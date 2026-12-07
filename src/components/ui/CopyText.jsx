// step091 (B6). Click-to-copy text (phone numbers) with a small "Copied" confirmation.
// With `tel`, a separate small Call link keeps the tel: action for phones.
import React, { useEffect, useRef, useState } from 'react'
import { Phone } from 'lucide-react'

async function writeClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'
    document.body.appendChild(ta); ta.select()
    const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok
  } catch { return false }
}

export function CopyText({ text, tel = false, className = '' }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    if (await writeClipboard(String(text))) {
      setCopied(true); clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1500)
    }
  }
  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      <button type="button" onClick={copy} title="Click to copy"
              className={`text-left break-all hover:underline ${className}`}>{text}</button>
      <span role="status" aria-live="polite" className="text-xs text-teal-700 min-w-[3.5rem]">{copied ? 'Copied' : ''}</span>
      {tel && (
        <a href={`tel:${text}`} aria-label={`Call ${text}`} title="Call"
           className="p-0.5 rounded text-gray-400 hover:text-teal-700"><Phone size={12} /></a>
      )}
    </span>
  )
}

export default CopyText
