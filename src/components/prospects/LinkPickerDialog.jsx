// step087. "Link to client / lead": searchable picker (server-side, capped at 20)
// that sets prospects.client_id / lead_id, for the cases where the names differ.
import React, { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { Modal, ModalBody } from '../ui/Modal.jsx'
import { FormError } from '../ui/FormKit.jsx'
import { useLinkProspect } from '../../hooks/useProspects.js'
import { useActiveOrg } from '../../hooks/useOrganizations.js'
import { searchClientsForLink, searchLeadsForLink } from '../../services/prospectsService.js'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'
import { friendlyProspectError } from '../../lib/prospectsData.js'

export function LinkPickerDialog({ target, onClose }) {   // target = { prospect, kind } | null
  const open = Boolean(target)
  useFocusTrap(open)
  const { orgId } = useActiveOrg()
  const link = useLinkProspect()
  const [term, setTerm] = useState('')
  const [debounced, setDebounced] = useState('')
  const [error, setError] = useState('')

  useEffect(() => { if (open) { setTerm(''); setDebounced(''); setError('') } }, [open, target?.prospect?.id, target?.kind])
  useEffect(() => { const t = setTimeout(() => setDebounced(term), 300); return () => clearTimeout(t) }, [term])

  const kind = target?.kind
  const { data = [], isFetching } = useQuery({
    queryKey: ['prospect-link-search', orgId, kind, debounced],
    queryFn: () => (kind === 'client' ? searchClientsForLink(debounced) : searchLeadsForLink(debounced)),
    enabled: open && Boolean(orgId),
  })

  if (!open) return null
  const pick = (id) => {
    setError('')
    link.mutate({ id: target.prospect.id, ...(kind === 'client' ? { clientId: id } : { leadId: id }) }, {
      onSuccess: onClose, onError: (e) => setError(friendlyProspectError(e)),
    })
  }

  return (
    <Modal open onClose={onClose} size="sm" title={`Link "${target.prospect.company}" to a ${kind}`}
           footer={<button type="button" className="btn-secondary ml-auto" onClick={onClose}>Cancel</button>}>
      <ModalBody>
        {error && <div className="mb-2"><FormError>{error}</FormError></div>}
        <div className="relative mb-2">
          <Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          <input autoFocus value={term} onChange={(e) => setTerm(e.target.value)}
                 onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
                 placeholder={`Search ${kind}s by name`} aria-label={`Search ${kind}s`}
                 className="input-base pl-7" />
        </div>
        <ul className="max-h-64 overflow-y-auto divide-y divide-gray-100" aria-busy={isFetching}>
          {data.length === 0 && <li className="py-3 text-xs text-gray-400 text-center">{isFetching ? 'Searching…' : `No ${kind}s found`}</li>}
          {data.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => pick(r.id)} disabled={link.isPending}
                      className="w-full text-left px-2 py-1.5 hover:bg-gray-50 rounded-md">
                <span className="block text-sm text-gray-900 truncate">{r.title}</span>
                {r.subtitle && <span className="block text-xs text-gray-400 truncate">{r.subtitle}</span>}
              </button>
            </li>
          ))}
        </ul>
      </ModalBody>
    </Modal>
  )
}

export default LinkPickerDialog
