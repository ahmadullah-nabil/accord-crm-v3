// step101. The one place that makes a page current after an import (any importer).
//   afterImport(imported, visibleBefore)  call right after a successful import (full or partial);
//       reloads the list and every dependent number now, whether the result dialog is open or not.
//   onClosed()  call when the import dialog closes: page 1 (Prospects), scroll to the top, filters kept.
// A failed or empty import never calls these, so it cannot touch the list.
import { useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useActiveOrg } from './useOrganizations.js'
import { useLeadsStore } from '../stores/leadsStore.js'
import { useProspectsStore } from '../stores/prospectsStore.js'
import { useImportNoticeStore } from '../stores/importNoticeStore.js'
import { keysAfterImport, usesLeadsStore } from '../lib/importRefresh.js'

export function useImportRefresh(module) {
  const qc = useQueryClient()
  const { orgId } = useActiveOrg()

  const afterImport = useCallback(async (imported, visibleBefore = 0) => {
    if (!(imported > 0)) return
    useImportNoticeStore.getState().begin(module, imported, visibleBefore)
    const jobs = keysAfterImport(module, orgId).map((queryKey) => qc.invalidateQueries({ queryKey }))
    if (usesLeadsStore(module)) jobs.push(useLeadsStore.getState().reloadQuiet())
    await Promise.allSettled(jobs)
    useImportNoticeStore.getState().ready()
  }, [module, orgId, qc])

  const onClosed = useCallback(() => {
    // only after a successful import (a cancelled dialog must not move the list)
    const n = useImportNoticeStore.getState().notice
    if (!n || n.module !== module || n.closed) return
    useImportNoticeStore.setState({ notice: { ...n, closed: true } })
    if (module === 'prospects') useProspectsStore.getState().setPage(1)
    const main = document.querySelector('main')
    if (main) main.scrollTo?.({ top: 0 })
  }, [module])

  return { afterImport, onClosed }
}
