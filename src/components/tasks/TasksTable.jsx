// ─── TasksTable ───────────────────────────────────────────────────────────────
// step115: the Tasks list as the design draws it: grouped by due date with overdue on
// top, one row per task (complete circle, title, related record, priority, due, assignee).
// A row opens the FULL PAGE (/tasks/:id). Edit and delete live on that page.
import React from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { useTasksStore }        from '../../stores/tasksStore.js'
import { useToggleTaskComplete } from '../../hooks/useTasks.js'
import { PRIORITY_CONFIG }      from '../../lib/tasksData.js'
import { groupTasksByDue, dueText } from '../../lib/taskGroups.js'
import { localISODate }         from '../../lib/calendarView.js'
import { Avatar }               from '../ui/Avatar.jsx'
import { Skeleton }             from '../ui/Skeleton.jsx'
import { ListEmpty }            from '../ui/ListEmpty.jsx'
import { useTaskColumnsStore }  from '../../stores/listColumnsStore.js'
import { TASK_COLUMNS }         from '../../lib/listColumns.js'
import { visibleColumns }       from '../../lib/tableColumns.js'
import { rowPad }               from '../../lib/display.js'
import { useUserPrefsStore }    from '../../stores/userPrefsStore.js'

const RELATED_TONE = 'text-teal-600 font-semibold'

export function TasksTable({ tasks, isLoading }) {
  const navigate = useNavigate()
  const openAddModal = useTasksStore((s) => s.openAddModal)
  const toggle = useToggleTaskComplete()
  const choice = useTaskColumnsStore((s) => s.columns)
  const tasksOrder = useUserPrefsStore((s) => s.preferences.tasksSort)   // step118: Settings → Preferences → Tasks default sort
  const shown = visibleColumns(choice, TASK_COLUMNS)
  const has = (k) => shown.some((c) => c.key === k)
  // step117c: the grid follows the columns shown (the complete circle always sits in front of the title).
  const gridStyle = { gridTemplateColumns: `36px ${shown.map((c) => c.fr).join(' ')}` }
  const today = localISODate(new Date())

  if (isLoading) {
    return (
      <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden" role="status" aria-label="Loading tasks">
        {[0, 1, 2, 3, 4, 5].map((r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-4 border-b border-gray-100">
            <Skeleton className="w-5 h-5 rounded-full" /><Skeleton className="h-4 w-56" /><Skeleton className="h-4 w-32 ml-auto" />
          </div>
        ))}
      </div>
    )
  }
  if (tasks.length === 0) {
    return <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden"><ListEmpty module="tasks" /></div>
  }

  const groups = groupTasksByDue(tasks, today, tasksOrder)
  return (
    <div className="bg-white border border-gray-200 rounded-3xl overflow-hidden">
      <div className="overflow-x-auto">
        <div className="min-w-[56rem]">
          <div className="grid px-4 py-3 text-ds-12.5 font-semibold text-gray-500" style={gridStyle} role="row">
            <span />{shown.map((c) => <span key={c.key}>{c.label}</span>)}
          </div>
          {groups.map((g) => (
            <section key={g.key} aria-label={g.label}>
              <h3 className="px-4 py-3 bg-gray-50 border-t border-gray-200 text-ds-13.5 font-bold m-0">
                <span className={g.overdue ? 'text-chip-red' : 'text-gray-900'}>{g.label}</span>{' '}
                <span className="font-medium text-gray-500 tnum">{g.tasks.length}</span>
              </h3>
              {g.tasks.map((t) => {
                const done = t.status === 'Completed'
                const pc = PRIORITY_CONFIG[t.priority] || PRIORITY_CONFIG.Low
                const hasRel = t.relatedType && t.relatedType !== 'None' && t.relatedId
                const late = g.overdue
                return (
                  <div
                    key={t.id} role="row" tabIndex={0}
                    onClick={() => navigate(`/tasks/${t.id}`)}
                    onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); navigate(`/tasks/${t.id}`) } }}
                    style={{ ...gridStyle, paddingTop: rowPad(11), paddingBottom: rowPad(11) }}
                    className="grid items-center px-4 border-t border-gray-200 cursor-pointer hover:bg-gray-50"
                  >
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); toggle.mutate({ id: t.id, currentStatus: t.status }) }}
                      aria-label={done ? `Reopen ${t.title}` : `Complete ${t.title}`}
                      className={done ? 'text-chip-green' : 'text-faint hover:text-teal-600'}
                    >
                      {done ? <CheckCircle2 size={20} /> : <span className="block w-5 h-5 rounded-full border-2 border-current" aria-hidden="true" />}
                    </button>
                    <span className={`text-sm font-semibold truncate ${done ? 'line-through text-gray-500' : 'text-gray-900'}`}>{t.title}</span>
                    {has('related') && <span className="text-[13px] text-gray-700 truncate">
                      {hasRel ? <><span className={RELATED_TONE}>{t.relatedType}</span> {t.relatedLabel || t.relatedId}</> : <span className="text-faint">None</span>}
                    </span>}
                    {has('priority') && <span><span className={`badge ${pc.color}`}>{pc.label}</span></span>}
                    {has('due') && <span className={`text-ds-13.5 tnum ${late ? 'text-chip-red font-semibold' : 'text-gray-900'}`}>{dueText(t, today)}</span>}
                    {has('assignee') && <span>{t.assignee ? <span title={t.assignee}><Avatar name={t.assignee} size="tick" /></span> : <span className="text-ds-13.5 text-faint">None</span>}</span>}
                  </div>
                )
              })}
            </section>
          ))}
        </div>
      </div>
      <div className="px-4 py-3 border-t border-gray-200 text-[13px] text-gray-500">
        <button type="button" onClick={openAddModal} className="text-gray-500 hover:text-gray-900">+ Add task</button>
      </div>
    </div>
  )
}

export default TasksTable
