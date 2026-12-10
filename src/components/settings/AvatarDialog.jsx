// ─── AvatarDialog ─────────────────────────────────────────────────────────────
// step118: design-reference/avatar-upload.html. Choose or drop a JPG/PNG/WebP (up to 5 MB) → "Adjust your photo" (drag to move,
// zoom slider, square crop shown through a circle) → "Saving your photo" (progress, Cancel) → done. A file that cannot be used
// gets the friendly red message with "Choose another file". The picture is saved as a 512 px square JPEG.
import React, { useEffect, useRef, useState } from 'react'
import { Modal } from '../ui/Modal.jsx'
import { useSaveAvatar } from '../../hooks/useSettings.js'
import { avatarFileProblem, cropWindow, dragCentre, renderAvatar, AVATAR_TYPES } from '../../lib/avatarImage.js'

const BOX = 260   // the square crop area on screen, px

export function AvatarDialog({ onClose, onSaved }) {
  const [step, setStep] = useState('choose')      // choose | adjust | saving | error
  const [problem, setProblem] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [img, setImg] = useState(null)             // { el, url, w, h }
  const [view, setView] = useState({ zoom: 1, cx: 0.5, cy: 0.5 })
  const [progress, setProgress] = useState(0)
  const [saveError, setSaveError] = useState('')
  const fileRef = useRef(null)
  const abortRef = useRef(null)
  const dragRef = useRef(null)
  const save = useSaveAvatar()

  useEffect(() => () => { if (img?.url) URL.revokeObjectURL(img.url) }, [img])

  const take = (file) => {
    const bad = avatarFileProblem(file)
    if (bad) { setProblem(bad); setStep('error'); return }
    const url = URL.createObjectURL(file)
    const el = new Image()
    el.onload = () => { setImg({ el, url, w: el.naturalWidth, h: el.naturalHeight }); setView({ zoom: 1, cx: 0.5, cy: 0.5 }); setStep('adjust') }
    el.onerror = () => { URL.revokeObjectURL(url); setProblem(`${file.name} could not be read as a picture. Choose a JPG, PNG or WebP file, up to 5 MB.`); setStep('error') }
    el.src = url
  }
  const choose = () => fileRef.current?.click()
  const onFile = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) take(f) }
  const onDrop = (e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer?.files?.[0]; if (f) take(f) }

  // Preview geometry: the window (source px) → how the picture is placed in the BOX square.
  const win = img ? cropWindow(img.w, img.h, view.zoom, view.cx, view.cy) : null
  const scale = win ? BOX / win.side : 1
  const imgStyle = img ? { position: 'absolute', left: -win.x * scale, top: -win.y * scale, width: img.w * scale, height: img.h * scale, maxWidth: 'none', userSelect: 'none', pointerEvents: 'none' } : {}

  const onPointerDown = (e) => { dragRef.current = { x: e.clientX, y: e.clientY, view }; e.currentTarget.setPointerCapture?.(e.pointerId) }
  const onPointerMove = (e) => {
    const d = dragRef.current
    if (!d || !img) return
    const next = dragCentre(img.w, img.h, d.view.zoom, d.view.cx, d.view.cy, e.clientX - d.x, e.clientY - d.y, BOX)
    setView({ ...d.view, ...next })
  }
  const onPointerUp = () => { dragRef.current = null }

  const submit = async () => {
    setStep('saving'); setProgress(0); setSaveError('')
    const ctl = new AbortController(); abortRef.current = ctl
    try {
      const blob = await renderAvatar(img.el, win)
      const url = await save.mutateAsync({ blob, onProgress: setProgress, signal: ctl.signal })
      onSaved?.(url)
      onClose()
    } catch (err) {
      if (err?.name === 'AbortError') { setStep('adjust'); return }
      setSaveError(err?.message || 'The photo could not be saved. Try again.')
      setStep('adjust')
    }
  }
  const cancelSave = () => abortRef.current?.abort()

  const fileInput = <input ref={fileRef} type="file" accept={AVATAR_TYPES.join(',')} className="hidden" onChange={onFile} data-testid="avatar-file" />
  const btn = 'btn-secondary min-h-11'

  if (step === 'saving') {
    return (
      <Modal open onClose={cancelSave} size="photo" title="Saving your photo" closeOnBackdrop={false}
             footer={<button type="button" className={btn} onClick={cancelSave}>Cancel</button>}>
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full overflow-hidden flex-none relative bg-gray-100">{img && <div style={{ position: 'absolute', inset: 0, transform: `scale(${64 / BOX})`, transformOrigin: '0 0', width: BOX, height: BOX, overflow: 'hidden' }}><img src={img.url} alt="" style={imgStyle} /></div>}</div>
          <div className="flex-1">
            <div className="h-2 rounded bg-gray-100" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><div className="h-2 rounded bg-teal-600" style={{ width: `${progress}%` }} /></div>
            <div className="text-xs text-gray-500 mt-1.5">Uploading, {progress}%</div>
          </div>
        </div>
      </Modal>
    )
  }

  if (step === 'error') {
    return (
      <Modal open onClose={onClose} size="photo" title="That photo could not be used"
             footer={<><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className="btn-primary min-h-11" onClick={choose}>Choose another file</button></>}>
        <div role="alert" className="rounded-[10px] bg-chip-red-bg text-chip-red text-ds-13.5 px-3.5 py-3">{problem}</div>
        {fileInput}
      </Modal>
    )
  }

  if (step === 'adjust') {
    return (
      <Modal open onClose={onClose} size="photo" title="Adjust your photo" subtitle="The circle is how it appears across the CRM."
             footer={<><button type="button" className={`${btn} mr-auto`} onClick={choose}>Choose another</button><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className="btn-primary min-h-11" onClick={submit}>Save photo</button></>}>
        <div className="flex flex-col gap-4">
          <div className="relative w-full h-[300px] bg-gray-900 rounded-xl overflow-hidden flex items-center justify-center touch-none select-none"
               onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} data-testid="avatar-stage" style={{ cursor: 'grab' }}>
            <div style={{ width: BOX, height: BOX, position: 'relative', overflow: 'hidden' }}><img src={img.url} alt="Your photo" draggable={false} style={imgStyle} /></div>
            <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(circle at 50% 50%, transparent 0, transparent ${BOX / 2 - 1}px, rgba(22,32,42,.6) ${BOX / 2}px)` }} />
            <div className="absolute pointer-events-none rounded-full border-2 border-white" style={{ left: '50%', top: '50%', width: BOX - 2, height: BOX - 2, margin: `${-(BOX - 2) / 2}px 0 0 ${-(BOX - 2) / 2}px` }} />
          </div>
          <label className="flex items-center gap-3 text-ds-12.5 text-gray-500">Zoom
            <input type="range" min="1" max="4" step="0.01" value={view.zoom} aria-label="Zoom" className="flex-1 accent-teal-600"
                   onChange={(e) => setView((v) => ({ ...v, zoom: Number(e.target.value) }))} />
          </label>
          <div className="text-ds-12.5 text-gray-500">Drag to move. The picture is saved as a square and shrunk to 512 pixels.</div>
          {saveError && <div role="alert" className="rounded-[10px] bg-chip-red-bg text-chip-red text-ds-13.5 px-3.5 py-3">{saveError}</div>}
        </div>
        {fileInput}
      </Modal>
    )
  }

  return (
    <Modal open onClose={onClose} size="photo" title="Profile photo" footer={<button type="button" className={btn} onClick={onClose}>Cancel</button>}>
      <div onDragOver={(e) => { e.preventDefault(); setDragOver(true) }} onDragLeave={() => setDragOver(false)} onDrop={onDrop}
           className={`rounded-2xl border-2 border-dashed px-6 py-8 text-center ${dragOver ? 'border-teal-600 bg-teal-50' : 'border-gray-400 bg-white'}`} data-testid="avatar-drop">
        <div className="text-base font-bold">Drop a photo here</div>
        <div className="text-gray-500 text-ds-13.5 mt-1 mb-3.5">or choose one from your computer or phone</div>
        <button type="button" className="btn-primary min-h-11" onClick={choose}>Choose photo</button>
        <div className="text-xs text-gray-500 mt-3">JPG, PNG or WebP, up to 5 MB.</div>
      </div>
      {fileInput}
    </Modal>
  )
}

export default AvatarDialog
