// ─── TaskRecordPage ───────────────────────────────────────────────────────────
// /tasks/:id, the full page drawn in design-reference/task-detail.html (step115b Batch 3).
//
// COLD ARRIVAL IS READ, NOT INFERRED. useTask(id) fetches that one row, so a pasted link or a refresh is an
// ordinary query with an ordinary loading state. "Not found" comes from PGRST116 via error.isNotFound.
// The breadcrumb link goes back to /tasks, whose tab, filters and search live in the tasks store, so they are
// still there. Previous / Next walk the same filtered order the list shows.
//
// MODALS ARE MOUNTED HERE: Edit opens TaskFormModal, and a modal whose page never mounted it simply does not appear.
// PERMISSIONS: unchanged. Tasks have never been gated (see the note in TasksTable); Edit, Complete and Delete stay open.
import React, { useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'

import { useTasksStore } from '../stores/tasksStore.js'
import { useTask, useTasks, useDeleteTask, useToggleTaskComplete } from '../hooks/useTasks.js'
import { DetailPage } from '../components/ui/DetailPage.jsx'
import { UnauthorizedState } from '../components/ui/UnauthorizedState.jsx'
import { NotFoundCard, ErrorCard, LoadingCard } from '../components/ui/StateCards.jsx'
import { TaskDetailView, TaskNav } from '../components/tasks/TaskDetailView.jsx'
import { TaskFormModal } from '../components/tasks/TaskFormModal.jsx'
import { useConfirm } from '../hooks/useConfirm.js'

const CRUMB = { label: 'Tasks', to: '/tasks' }
const COLUMN = 'w-[820px] max-w-full mx-auto'

export function TaskRecordPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const ask = useConfirm()

  const { openEditModal, applyFilters } = useTasksStore()
  const { data: task, isLoading, isError, error, refetch } = useTask(id)
  const deleteMutation = useDeleteTask()
  const toggleMutation = useToggleTaskComplete()

  // Same filtered ordering the list uses. On a cold arrival the list query is still in flight, so nav is null
  // until it lands rather than pointing at a one-item universe.
  const { data: allTasks = [] } = useTasks()
  const ordered = applyFilters(allTasks)
  const nav = useMemo(() => {
    const index = ordered.findIndex((t) => t.id === id)
    if (index === -1) return null
    return {
      index,
      total: ordered.length,
      onPrev: () => index > 0 && navigate(`/tasks/${ordered[index - 1].id}`),
      onNext: () => index < ordered.length - 1 && navigate(`/tasks/${ordered[index + 1].id}`),
    }
  }, [ordered, id, navigate])

  const handleDelete = async () => {
    if (task && (await ask({ title: `Delete task "${task.title}"?`, body: 'The task is removed.', confirmLabel: 'Delete task', cancelLabel: 'Keep task' }))) {
      deleteMutation.mutate(task.id, { onSuccess: () => navigate('/tasks') })
    }
  }

  if (isError && error?.isUnauthorized) return <UnauthorizedState message={error.message} onRetry={refetch} />

  let body
  if (isError && error?.isNotFound) {
    body = <NotFoundCard className={COLUMN} title="This task was not found" actionLabel="Back to tasks" onAction={() => navigate('/tasks')} />
  } else if (isError) {
    body = <ErrorCard className={COLUMN} title="We could not load this task" onRetry={() => refetch()} />
  } else if (isLoading || !task) {
    body = <LoadingCard className={COLUMN} />
  } else {
    body = (
      <TaskDetailView
        task={task} nav={nav} isToggling={toggleMutation.isPending}
        onToggle={() => toggleMutation.mutate({ id: task.id, currentStatus: task.status })}
        onEdit={() => openEditModal(task.id)}
        onDelete={handleDelete}
      />
    )
  }

  return (
    <>
      <DetailPage crumb={CRUMB} name={task?.title ?? 'Task'} narrow actions={task ? <TaskNav nav={nav} /> : null}>
        {body}
      </DetailPage>
      <TaskFormModal />
    </>
  )
}

export default TaskRecordPage
