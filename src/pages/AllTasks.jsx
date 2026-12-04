import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api.js'
import { useCurrentUser } from '../auth/authContext.js'
import { lineNamesFrom, useAcrossProjects } from '../components/acrossProjects.js'
import { FollowUpItem } from '../components/FollowUpsPanel.jsx'
import { followUpsForTask, isReminderDue, isReplied, linksTasks } from '../components/followUps.js'
import TaskList from '../components/TaskList.jsx'
import { isOpenTask, isOverdue, todayISO } from '../components/tasks.js'

// RAMP-169: the sidebar's "Tasks & follow-ups": every unfinished task from every project in one list,
// editable like a project's Tasks tab (RAMP-139). Tasks come from the API in RAMP-138.

// RAMP-172: also each project's follow-ups (null when the server has none), shown under their tasks
async function loadProjectTasks(project) {
  const id = encodeURIComponent(project.id)
  const [detail, data, followUps] = await Promise.all([
    api(`/projects/${id}`),
    api(`/projects/${id}/tasks`),
    api(`/projects/${id}/follow-ups`).then((d) => d.follow_ups ?? []).catch(() => null),
  ])
  return { lines: lineNamesFrom(detail), tasks: data.tasks ?? [], followUps }
}

export default function AllTasks() {
  const { user } = useCurrentUser()
  const { results, failed, loading, error, unsupported, setResults } = useAcrossProjects(loadProjectTasks)
  const [mineOnly, setMineOnly] = useState(false)
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [waitingOnly, setWaitingOnly] = useState(false)
  const [dueOnly, setDueOnly] = useState(false)
  const navigate = useNavigate()

  const header = (
    <div className="page-header">
      <h1>Tasks &amp; follow-ups</h1>
      <p>Every open task from every project: what&apos;s missing, who owns it, when it&apos;s due, and the follow-ups sent about it.</p>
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
  // RAMP-172: follow-ups under their tasks, once follow-ups are linked to tasks
  const allFollowUps = results.flatMap((r) => r.data.followUps ?? [])
  const hasFollowUps = results.some((r) => r.data.followUps !== null)
  const followUpsByTask = linksTasks(allFollowUps)
    ? new Map(all.map((t) => [t.id, followUpsForTask(allFollowUps, t.id)]))
    : undefined
  const waitingFor = (t) => (followUpsByTask?.get(t.id) ?? []).some((f) => !isReplied(f))
  const waitingCount = followUpsByTask ? all.filter(waitingFor).length : 0
  // A follow-up still waiting whose reminder time has come
  const reminderDue = (t) => (followUpsByTask?.get(t.id) ?? []).some((f) => isReminderDue(f))
  const dueCount = followUpsByTask ? all.filter(reminderDue).length : 0
  const shown = all.filter((t) => (!mineOnly || t.owner_id === user?.id) && (!overdueOnly || isOverdue(t, today)) && (!waitingOnly || waitingFor(t)) && (!dueOnly || reminderDue(t)))
  const overdueCount = all.filter((t) => isOverdue(t, today)).length

  function onFollowUpSaved(saved) {
    setResults((prev) => prev.map((r) => ({
      ...r,
      data: { ...r.data, followUps: r.data.followUps?.map((f) => (f.id === saved.id ? saved : f)) ?? null },
    })))
  }

  // Log it on the task's project, with the form filled in (the project page knows the line's vendor contact)
  function logFollowUp(task) {
    navigate(`/projects/${task.project_id}`, { state: { followUpForTask: task.id } })
  }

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
        {followUpsByTask && (
          <button type="button" className="secondary-button" aria-pressed={waitingOnly} onClick={() => setWaitingOnly(!waitingOnly)}>
            Waiting for reply{waitingCount > 0 ? ` · ${waitingCount}` : ''}
          </button>
        )}
        {followUpsByTask && (
          <button type="button" className="secondary-button" aria-pressed={dueOnly} onClick={() => setDueOnly(!dueOnly)}>
            Reminder due{dueCount > 0 ? ` · ${dueCount}` : ''}
          </button>
        )}
      </div>
      {all.length > 0 && shown.length === 0 ? (
        <div className="empty-state">
          <h2>No tasks match</h2>
          <p>Try turning off a filter.</p>
        </div>
      ) : (
        <TaskList
          tasks={shown}
          lines={lines}
          projectNames={projectNames}
          onTaskSaved={onTaskSaved}
          onLogFollowUp={hasFollowUps ? logFollowUp : undefined}
          followUpsByTask={followUpsByTask}
          renderFollowUps={(task, list) => (
            <ul className="follow-up-list" aria-label={`Follow-ups for task ${task.id}`}>
              {list.map((f) => (
                <FollowUpItem
                  key={f.id}
                  followUp={f}
                  onSaved={onFollowUpSaved}
                  onUpdateBom={() => navigate(`/projects/${task.project_id}`)}
                />
              ))}
            </ul>
          )}
          intro={<>Open tasks from {projectNames.size === 1 ? 'one project' : `${projectNames.size} projects`}. A task closes by itself once its BOM line is filled in.</>}
        />
      )}
    </>
  )
}
