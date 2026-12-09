// step115b Batch 4: Cancel / Back on a form page return to where the person came from (list, detail page, ...).
// With in-app history that is navigate(-1); on a cold arrival (pasted link, refresh) it falls back to `fallback`.
import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'

export function useReturnTo(fallback) {
  const navigate = useNavigate()
  return useCallback(() => {
    const idx = typeof window !== 'undefined' ? window.history.state?.idx : 0
    if (typeof idx === 'number' && idx > 0) navigate(-1)
    else navigate(fallback, { replace: true })
  }, [navigate, fallback])
}
