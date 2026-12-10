// ─── lib/storageUpload.js ─────────────────────────────────────────────────────
// step118. Upload one file to a Supabase Storage bucket WITH progress (supabase-js has no progress event), as the signed-in
// person (their own session token, the public anon key; no service key anywhere in the browser). The bucket policies (059)
// decide who may write where. `onProgress(0..100)`, `signal` (AbortSignal) cancels.
import { supabase } from '../lib/supabaseClient.js'

export function publicUrl(bucket, path) {
  if (!path) return null
  return supabase.storage.from(bucket).getPublicUrl(path)?.data?.publicUrl || null
}

export async function uploadWithProgress({ bucket, path, body, contentType, onProgress, signal }) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  const base = import.meta.env.VITE_SUPABASE_URL
  if (!token || !base || typeof XMLHttpRequest === 'undefined' || supabase.__fake) {
    // No session, no XHR, or the design harness's stand-in client: the plain client call, no progress.
    const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType, upsert: true })
    if (error) throw error
    onProgress?.(100)
    return path
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${base}/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_ANON_KEY)
    xhr.setRequestHeader('x-upsert', 'true')
    if (contentType) xhr.setRequestHeader('Content-Type', contentType)
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.min(99, Math.round((e.loaded / e.total) * 100))) }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { onProgress?.(100); resolve(path) }
      else {
        let msg = ''
        try { msg = JSON.parse(xhr.responseText)?.message || '' } catch { /* not json */ }
        reject(new Error(msg || `Upload failed (${xhr.status}).`))
      }
    }
    xhr.onerror = () => reject(new Error('The upload could not reach the server. Check your connection and try again.'))
    xhr.onabort = () => reject(Object.assign(new Error('Upload cancelled.'), { name: 'AbortError' }))
    if (signal) {
      if (signal.aborted) { xhr.abort(); return }
      signal.addEventListener('abort', () => xhr.abort(), { once: true })
    }
    xhr.send(body)
  })
}

export async function removeObject(bucket, path) {
  if (!path) return
  try { await supabase.storage.from(bucket).remove([path]) } catch { /* best effort: the row no longer points at it */ }
}
