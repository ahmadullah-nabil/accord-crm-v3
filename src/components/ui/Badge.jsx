import React from 'react'

// step115b: chips as drawn in design-reference: pill, 12px / 600, padding 3px 10px, text always present.
// green #E6F4EA/#1B6E3C, amber #FFF3DC/#8A5300, red #FDECEA/#B42318, grey #EEF1F4/#43505C, teal soft #E3F3F0/#0B6556.
// There is no blue / purple / indigo / orange chip any more: those variant names map to grey, amber or teal.
const GREEN = 'bg-chip-green-bg text-chip-green'
const AMBER = 'bg-chip-amber-bg text-chip-amber'
const RED   = 'bg-chip-red-bg text-chip-red'
const GREY  = 'bg-chip-grey-bg text-chip-grey'
const TEAL  = 'bg-teal-50 text-teal-800'

const variants = {
  default:  GREY,
  primary:  TEAL,
  success:  GREEN,
  warning:  AMBER,
  danger:   RED,
  info:     GREY,
  purple:   GREY,

  // Role badges
  Admin:     TEAL,
  AGM:       GREY,
  Manager:   TEAL,
  Executive: GREY,

  // Lead stage badges
  New:         GREY,
  Contacted:   GREY,
  Qualified:   TEAL,
  Proposal:    AMBER,
  Negotiation: AMBER,
  Won:         GREEN,
  Lost:        RED,
}

export function Badge({ children, variant = 'default', className = '', dot = false }) {
  const colorClass = variants[variant] || variants.default

  return (
    <span className={`badge ${colorClass} ${className}`}>
      {dot && (
        <span className={`w-1.5 h-1.5 rounded-full ${getDotColor(variant)}`} />
      )}
      {children}
    </span>
  )
}

function getDotColor(variant) {
  const map = {
    default:  'bg-gray-500',
    primary:  'bg-teal-600',
    success:  'bg-chip-green',
    warning:  'bg-chip-amber',
    danger:   'bg-chip-red',
    info:     'bg-gray-500',
    Won:      'bg-chip-green',
    Lost:     'bg-chip-red',
    New:      'bg-gray-500',
  }
  return map[variant] || 'bg-gray-500'
}

export default Badge
