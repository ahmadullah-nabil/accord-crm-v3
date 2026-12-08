// step101. One calm line after an import when the active filters hide some of the new rows.
// Shown only once the list has reloaded. "Clear filters" runs the page's own clear.
import React from 'react'
import { useImportNoticeStore } from '../../stores/importNoticeStore.js'
import { hiddenByFilters, hiddenNoticeText } from '../../lib/importRefresh.js'

export function ImportNotice({ module, visible, hasFilters, onClear }) {
  const notice = useImportNoticeStore((s) => s.notice)
  if (!notice || notice.module !== module || !notice.ready) return null
  const hidden = hiddenByFilters({ imported: notice.imported, hasFilters, visibleBefore: notice.visibleBefore, visibleAfter: visible })
  if (hidden <= 0) return null
  const clear = useImportNoticeStore.getState().clear
  return (
    <p role="status" className="text-sm text-gray-600 px-1">
      {hiddenNoticeText(notice.imported)}{' '}
      <button type="button" className="text-teal-700 hover:underline"
              onClick={() => { onClear?.(); clear() }}>Clear filters</button>
    </p>
  )
}

export default ImportNotice
