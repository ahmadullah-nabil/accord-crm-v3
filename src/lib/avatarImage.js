// ─── lib/avatarImage.js ───────────────────────────────────────────────────────
// step118 (Settings → Profile → photo). Pure helpers for choosing and cropping a profile picture. The crop is a square of the
// picture, positioned by dragging and sized by zoom, drawn to a 512 × 512 canvas and saved as JPEG.
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const AVATAR_MAX = 5 * 1024 * 1024
export const AVATAR_OUT = 512

const mb = (n) => `${(n / (1024 * 1024)).toFixed(1)} MB`

/** null when the file is acceptable, otherwise the friendly sentence from the design. */
export function avatarFileProblem(file) {
  if (!file) return 'No file was chosen.'
  const okType = AVATAR_TYPES.includes(file.type)
  const okSize = file.size <= AVATAR_MAX
  if (okType && okSize) return null
  if (!okType && !okSize) return `${file.name} is ${mb(file.size)} and not a JPG, PNG or WebP picture. Choose a smaller JPG, PNG or WebP file, up to 5 MB.`
  if (!okType) return `${file.name} is not a JPG, PNG or WebP picture. Choose a JPG, PNG or WebP file, up to 5 MB.`
  return `${file.name} is ${mb(file.size)}, which is more than 5 MB. Choose a smaller picture.`
}

/**
 * The square window the crop uses, in source pixels. `zoom` ≥ 1 (1 = the largest square that fits), `cx`, `cy` = the window's
 * centre as 0–1 fractions of the picture, clamped so the window never leaves the picture.
 */
export function cropWindow(width, height, zoom = 1, cx = 0.5, cy = 0.5) {
  const z = Math.max(1, Number(zoom) || 1)
  const side = Math.min(width, height) / z
  const x = Math.min(width - side, Math.max(0, cx * width - side / 2))
  const y = Math.min(height - side, Math.max(0, cy * height - side / 2))
  return { x, y, side }
}

/** Dragging by (dx, dy) screen pixels in a preview `box` px wide moves the centre the other way. */
export function dragCentre(width, height, zoom, cx, cy, dx, dy, box) {
  const { side } = cropWindow(width, height, zoom, cx, cy)
  const per = side / box                       // source pixels per preview pixel
  return { cx: Math.min(1, Math.max(0, cx - (dx * per) / width)), cy: Math.min(1, Math.max(0, cy - (dy * per) / height)) }
}

/** Draw the window to a 512 square JPEG blob (browser only). */
export function renderAvatar(img, win, size = AVATAR_OUT) {
  const canvas = document.createElement('canvas')
  canvas.width = size; canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, size, size)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, win.x, win.y, win.side, win.side, 0, 0, size, size)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be prepared.'))), 'image/jpeg', 0.9))
}
