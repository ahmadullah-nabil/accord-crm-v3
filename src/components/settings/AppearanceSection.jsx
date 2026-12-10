// ─── AppearanceSection ────────────────────────────────────────────────────────
// step118: design-reference/settings-appearance.html. Three choices, kept PER DEVICE in this browser (lib/display.js), applied at
// once (no Save): Display size (root text size), Table density (row height of every list; the preview below follows it live) and
// Reduce animations (turns off sliding and fading). There is no dark theme.
import React, { useState } from 'react'
import { readDisplay, saveDisplay, applyDisplay, SIZES, DENSITIES } from '../../lib/display.js'
import { SettingsBlock, SettingsGroup, ToggleRow } from './SettingsShared.jsx'

const SIZE_LABEL = { compact: 'Compact', default: 'Default', large: 'Large' }
const DENSITY_LABEL = { compact: 'Compact', comfortable: 'Comfortable', spacious: 'Spacious' }
const DENSITY_DELTA = { compact: -4, comfortable: 0, spacious: 5 }   // the same numbers as --row-pad-delta in index.css

function PillRow({ label, options, labels, value, onChange }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex self-start items-center gap-0.5 p-0.5 rounded-xl border border-gray-200">
      {options.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onChange(o)}
                className={`px-3.5 min-h-9 rounded-lg text-ds-13.5 transition-colors duration-120 ${value === o ? 'bg-teal-50 text-teal-800 font-semibold' : 'text-gray-600 hover:text-gray-900'}`}>
          {labels[o]}
        </button>
      ))}
    </div>
  )
}

const PREVIEW = [['Monthly Prime Bank', '৳47,000'], ['ACI Limited', '৳28,200']]

export function AppearanceSection() {
  const [d, setD] = useState(() => readDisplay())
  const set = (patch) => { const next = { ...d, ...patch }; setD(next); saveDisplay(next); applyDisplay(next) }
  const pad = 12 + DENSITY_DELTA[d.density]

  return (
    <div className="flex flex-col gap-4">
      <SettingsBlock title="Display size" description="Makes text and buttons smaller or larger on this device and browser.">
        <PillRow label="Display size" options={SIZES} labels={SIZE_LABEL} value={d.size} onChange={(size) => set({ size })} />
      </SettingsBlock>

      <SettingsBlock title="Table density" description="Row height in lists such as Leads, Clients and Tasks. The preview changes as you choose.">
        <PillRow label="Table density" options={DENSITIES} labels={DENSITY_LABEL} value={d.density} onChange={(density) => set({ density })} />
        <div className="border border-gray-200 rounded-xl overflow-hidden" aria-label="Preview of table rows" data-testid="density-preview">
          <div className="grid grid-cols-[1fr_auto] px-4 py-2 text-xs font-bold uppercase text-gray-500 bg-gray-50"><span>Client</span><span>Monthly</span></div>
          {PREVIEW.map(([name, amount]) => (
            <div key={name} className="grid grid-cols-[1fr_auto] px-4 text-ds-14 border-t border-gray-100 transition-[padding] duration-120" style={{ paddingTop: pad, paddingBottom: pad }} data-testid="density-row">
              <span>{name.replace('Monthly ', '')}</span><span className="tabular-nums">{amount}</span>
            </div>
          ))}
        </div>
      </SettingsBlock>

      <SettingsBlock title="Motion">
        <SettingsGroup className="!border-0 !rounded-none">
          <ToggleRow label="Reduce animations" description="Turns off sliding and fading. Recommended if animations make you uncomfortable." checked={d.reduceMotion} onChange={(reduceMotion) => set({ reduceMotion })} />
        </SettingsGroup>
      </SettingsBlock>

      <p className="text-ds-13 text-gray-500 m-0 px-1">Applied at once on this device. Other devices keep their own choices.</p>
    </div>
  )
}

export default AppearanceSection
