import React from 'react'
import { initials as makeInitials } from '../../lib/initials.js'
import { avatarTone } from '../../lib/avatarTone.js'
import { useAvatarStore, nameKey } from '../../stores/avatarStore.js'

// step115b: one look for every avatar, as drawn in design-reference: soft teal fill, soft-teal text, weight 700.
// (The old rotating colour palette is gone: no purple / pink / blue avatars.)
const sizeClasses = {
  xs: 'w-6 h-6 text-[10px]',
  row: 'w-8 h-8 text-xs',
  mini: 'w-[26px] h-[26px] text-xs',
  tick: 'w-7 h-7 text-xs',
  sm: 'w-[34px] h-[34px] text-xs',
  md: 'w-9 h-9 text-xs',
  lg: 'w-11 h-11 text-sm',
  xl: 'w-14 h-14 text-lg',
  '2xl': 'w-20 h-20 text-2xl',
}

// step118: with no `src`, a person's photo is found by name (stores/avatarStore.js). `photo={false}` is for companies and other
// things that are not people, so a company named like a team member never shows that member's face.
export function Avatar({ src: srcProp, name = '', size = 'md', className = '', status = null, tinted = false, photo = true }) {
  const looked = useAvatarStore((s) => (photo && !srcProp ? s.byName[nameKey(name)] : undefined))
  const src = srcProp || looked
  const sizeClass = sizeClasses[size] || sizeClasses.md
  const initials  = makeInitials(name)

  const statusColors = {
    online:  'bg-emerald-400',
    away:    'bg-amber-400',
    busy:    'bg-red-400',
    offline: 'bg-gray-400',
  }

  return (
    <div className={`relative inline-flex flex-shrink-0 ${className}`}>
      {src ? (
        <img src={src} alt={name} className={`${sizeClass} rounded-full object-cover`} />
      ) : (
        <div
          className={`${sizeClass} ${tinted ? '' : 'bg-teal-50 text-teal-800'} rounded-full flex items-center justify-center font-bold select-none`}
          style={tinted ? { background: avatarTone(name).bg, color: avatarTone(name).fg } : undefined}
        >
          {initials}
        </div>
      )}
      {status && (
        <span
          className={`absolute bottom-0 right-0 block w-2.5 h-2.5 rounded-full ring-2 ring-white ${statusColors[status] || 'bg-gray-400'}`}
        />
      )}
    </div>
  )
}

export default Avatar
