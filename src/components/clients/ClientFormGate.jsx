// step115b Batch 4: the client form is a page now (/clients/new, /clients/:id/edit). Older entry points (the command menu, the
// empty-list button) still call the clients store's openAddModal / openEditModal; this renders nothing and turns that call into the
// route, so none of them had to change.
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useClientsStore } from '../../stores/clientsStore.js'

export function ClientFormGate() {
  const navigate = useNavigate()
  const { addModalOpen, editModalOpen, selectedClientId, closeAddModal, closeEditModal } = useClientsStore()
  useEffect(() => {
    if (addModalOpen) { closeAddModal(); navigate('/clients/new') }
    else if (editModalOpen && selectedClientId) { closeEditModal(); navigate(`/clients/${selectedClientId}/edit`) }
  }, [addModalOpen, editModalOpen, selectedClientId, closeAddModal, closeEditModal, navigate])
  return null
}

export default ClientFormGate
