// step115: tasks and meetings open as FULL PAGES. Many places (global search, command menu,
// related lists, calendar, notifications) still call `openDetail(id)` on the task / meeting
// store. This hook, mounted once in AppLayout, turns that call into a navigation to
// /tasks/:id or /meetings/:id, so no drawer is ever shown and every caller keeps working.
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTasksStore } from '../stores/tasksStore.js'
import { useMeetingsStore } from '../stores/meetingsStore.js'

export function detailPath(kind, id) {
  return id ? `/${kind}/${id}` : null
}

export function useDetailRedirects() {
  const navigate = useNavigate()
  useEffect(() => {
    const follow = (store, kind, key) => store.subscribe((s, prev) => {
      if (s.detailPanelOpen && !prev.detailPanelOpen && s[key]) {
        const to = detailPath(kind, s[key])
        s.closeDetail()
        if (to) navigate(to)
      }
    })
    const offTasks = follow(useTasksStore, 'tasks', 'selectedTaskId')
    const offMeetings = follow(useMeetingsStore, 'meetings', 'selectedMeetingId')
    return () => { offTasks(); offMeetings() }
  }, [navigate])
}
