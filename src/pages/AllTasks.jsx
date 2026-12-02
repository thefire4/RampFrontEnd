import { useState } from 'react'
import { api } from '../api.js'
import { useCurrentUser } from '../auth/authContext.js'
import { lineNamesFrom, useAcrossProjects } from '../components/acrossProjects.js'
import TaskList from '../components/TaskList.jsx'
import { isOpenTask, isOverdue, todayISO } from '../components/tasks.js'

// RAMP-169: the sidebar's "Tasks & follow-ups": every unfinished task from every project in one list,
// editable like a project's Tasks tab (RAMP-139). Tasks come from the API in RAMP-138.

async function loadProjectTasks(project) {
  const id = encodeURIComponent(project.id)
  const [detail, data] = await Promise.all([api(`/projects/${id}`), api(`/projects/${id}/tasks`)])
  return { lines: lineNamesFrom(detail), tasks: data.tasks ?? [] }
}

export default function AllTasks() {
  const { user } = useCurrentUser()
  const { results, failed, loading, error, unsupported, setResults } = useAcrossProjects(loadProjectTasks)
  const [mineOnly, setMineOnly] = useState(false)
  const [overdueOnly, setOverdueOnly] = useState(false)

  const header = (
    <div className="page-header">
      <h1>Tasks &amp; follow-ups</h1>
      <p>Every open task from every project: what&apos;s missing, who owns it and when it&apos;s due.</p>
    </div>
  )

  if (loading) return <>{header}<p className="muted" role="status">Loading tasks…</p></>
  if (error) return <>{header}<div className="alert alert-error" role="alert">Couldn&apos;t load tasks: {error.message}</div></>
  if (unsupported) {
    return (
      <>
        {header}
        <div className="empty-state" role="status">
          <h2>Tasks aren&apos;t available yet</h2>
          <p>The server doesn&apos;t keep tasks yet.</p>
        </div>
      </>
    )
  }

  // Unfinished tasks only; one marked done here stays visible until the page reloads
  const today = todayISO()
  const all = results.flatMap((r) => r.data.tasks).filter((t) => isOpenTask(t) || (t.status === 'done' && t.closedHere))
  const lines = new Map(results.flatMap((r) => [...r.data.lines]))
  const projectNames = new Map(results.map((r) => [r.project.id, r.project.name]))
  const shown = all.filter((t) => (!mineOnly || t.owner_id === user?.id) && (!overdueOnly || isOverdue(t, today)))
  const overdueCount = all.filter((t) => isOverdue(t, today)).length

  function onTaskSaved(saved) {
    setResults((prev) => prev.map((r) => ({
      ...r,
      data: {
        ...r.data,
        tasks: r.data.tasks.map((t) => (t.id === saved.id ? { ...saved, closedHere: saved.status === 'done' } : t)),
      },
    })))
  }

  return (
    <>
      {header}
      {failed > 0 && (
        <div className="alert alert-error" role="alert">
          Couldn&apos;t load tasks for {failed === 1 ? 'one project' : `${failed} projects`}. The rest are shown.
        </div>
      )}
      <div className="task-page-filters" role="group" aria-label="Show">
        <button type="button" className="secondary-button" aria-pressed={mineOnly} onClick={() => setMineOnly(!mineOnly)} disabled={!user}>
          Mine only
        </button>
        <button type="button" className="secondary-button" aria-pressed={overdueOnly} onClick={() => setOverdueOnly(!overdueOnly)}>
          Overdue only{overdueCount > 0 ? ` · ${overdueCount}` : ''}
        </button>
      </div>
      {all.length > 0 && shown.length === 0 ? (
        <div className="empty-state">
          <h2>No tasks match</h2>
          <p>{mineOnly ? 'Nothing open is assigned to you' : 'Nothing is overdue'}{mineOnly && overdueOnly ? ' and overdue' : ''}.</p>
        </div>
      ) : (
        <TaskList
          tasks={shown}
          lines={lines}
          projectNames={projectNames}
          onTaskSaved={onTaskSaved}
          intro={<>Open tasks from {projectNames.size === 1 ? 'one project' : `${projectNames.size} projects`}. A task closes by itself once its BOM line is filled in.</>}
        />
      )}
    </>
  )
}
