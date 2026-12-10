// step118. Reads and writes the signed-in person's row in public.user_preferences (RLS: own row only).
// Two JSON columns are used: notifications (the five switches) and preferences (first page, tasks sort, rows per page, export format).
// Other keys already stored in those columns are kept when a value is saved.
import { supabase } from '../lib/supabaseClient.js'
import { normalizeNotifications, normalizePreferences } from '../lib/userPrefs.js'

export async function loadUserPrefs(userId) {
  if (!userId) return { notifications: normalizeNotifications(), preferences: normalizePreferences() }
  const { data, error } = await supabase.from('user_preferences').select('notifications, preferences').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return { notifications: normalizeNotifications(data?.notifications), preferences: normalizePreferences(data?.preferences) }
}

async function saveColumn(userId, column, patch) {
  if (!userId) throw new Error('Not signed in.')
  const { data: cur, error: e1 } = await supabase.from('user_preferences').select(column).eq('user_id', userId).maybeSingle()
  if (e1) throw e1
  const merged = { ...(cur?.[column] ?? {}), ...patch }
  const { data, error } = await supabase.from('user_preferences')
    .upsert({ user_id: userId, [column]: merged, updated_at: new Date().toISOString() }, { onConflict: 'user_id' }).select(column).single()
  if (error) throw error
  return data[column]
}
export const saveNotifications = async (userId, patch) => normalizeNotifications(await saveColumn(userId, 'notifications', normalizeNotifications({ ...patch })))
export const savePreferences   = async (userId, patch) => normalizePreferences(await saveColumn(userId, 'preferences', normalizePreferences(patch)))
