// step117b: the derived 90 / 60 / 30 day contract reminders (lib/contractReminders.js) for the Notifications page and the bell.
// Nothing is stored in the database. "Read" lives in this browser (localStorage), shared between the page and the bell.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useClients } from './useClients.js'
import { contractReminders } from '../lib/contractReminders.js'
import { todayLocal } from '../lib/dates.js'

const KEY = 'accord.contractReminders.seen'
const EVT = 'accord:contract-reminders-seen'
const load = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')) } catch { return new Set() } }
const save = (set) => {
  try { localStorage.setItem(KEY, JSON.stringify([...set].slice(-300))) } catch { /* private mode */ }
  window.dispatchEvent(new Event(EVT))
}

export function useContractReminders() {
  const { data: clients } = useClients()
  const [seen, setSeen] = useState(load)
  useEffect(() => {
    const h = () => setSeen(load())
    window.addEventListener(EVT, h)
    return () => window.removeEventListener(EVT, h)
  }, [])
  const today = todayLocal()
  const items = useMemo(() => contractReminders(Array.isArray(clients) ? clients : [], today, seen), [clients, today, seen])
  const markSeen = useCallback((ids, read = true) => {
    const next = load(); ids.forEach((id) => (read ? next.add(id) : next.delete(id))); save(next)
  }, [])
  return { items, markSeen }
}
