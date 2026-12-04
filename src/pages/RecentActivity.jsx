import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { lineNamesFrom, useAcrossProjects } from '../components/acrossProjects.js'
import { ActionBadge, Value } from '../components/ActivityCells.jsx'
import { fieldLabel, formatTime, userLabel } from '../components/activityFormat.js'

// RAMP-169: the sidebar's "Activity log": the latest changes from every project, newest first,
// each linking to that project's full log (RAMP-154). Uses GET /api/projects/:id/history.

const LATEST = 100

async function loadProjectHistory(project) {
  const id = encodeURIComponent(project.id)
  const [detail, log] = await Promise.all([api(`/projects/${id}`), api(`/projects/${id}/history`)])
  // Skip entries where nothing actually changed (e.g. a new follow-up's empty reply)
  const blank = (v) => v === null || v === undefined || v === ''
  return { lines: lineNamesFrom(detail), history: (log.history ?? []).filter((e) => !(blank(e.old_value) && blank(e.new_value))) }
}

export default function RecentActivity() {
  const { results, failed, loading, error } = useAcrossProjects(loadProjectHistory)
  const [projectId, setProjectId] = useState('')

  const entries = useMemo(() => results
    .flatMap((r) => r.data.history.map((entry) => ({ ...entry, project: r.project, line: r.data.lines.get(entry.entity_id) })))
    .sort((a, b) => (b.changed_at || '').localeCompare(a.changed_at || '') || b.id - a.id), [results])

  const header = (
    <div className="page-header">
      <h1>Activity log</h1>
      <p>The latest changes across all projects, newest first. Open a project&apos;s log for its full history and filters.</p>
    </div>
  )

  if (loading) return <>{header}<p className="muted" role="status">Loading activity…</p></>
  if (error) return <>{header}<div className="alert alert-error" role="alert">Couldn&apos;t load activity: {error.message}</div></>

  const filtered = projectId ? entries.filter((e) => String(e.project.id) === projectId) : entries
  const shown = filtered.slice(0, LATEST)
  const chosen = results.find((r) => String(r.project.id) === projectId)?.project

  return (
    <>
      {header}
      {failed > 0 && (
        <div className="alert alert-error" role="alert">
          Couldn&apos;t load activity for {failed === 1 ? 'one project' : `${failed} projects`}. The rest are shown.
        </div>
      )}

      {entries.length === 0 ? (
        <div className="empty-state">
          <h2>No changes yet</h2>
          <p>Edits to any project&apos;s BOM will show up here, with who made them and when.</p>
        </div>
      ) : (
        <>
          <div className="filter-bar" role="search" aria-label="Filter changes">
            <div className="field">
              <label htmlFor="recent-project">Project</label>
              <select id="recent-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">All projects</option>
                {results.map((r) => <option key={r.project.id} value={String(r.project.id)}>{r.project.name}</option>)}
              </select>
            </div>
            {chosen && (
              <Link className="secondary-button link-button" to={`/projects/${chosen.id}/activity`}>
                Open full log for this project
              </Link>
            )}
          </div>

          <p className="muted result-count" role="status">
            {filtered.length > LATEST ? `Latest ${LATEST} of ${filtered.length} changes` : `${filtered.length} ${filtered.length === 1 ? 'change' : 'changes'}`}
          </p>

          <section className="panel panel-flush" aria-label="Recent changes">
            <div className="table-wrap">
              <table className="data-table activity-table">
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">Project</th>
                    <th scope="col">User</th>
                    <th scope="col">BOM line</th>
                    <th scope="col">Field</th>
                    <th scope="col">Old value</th>
                    <th scope="col">New value</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((entry) => (
                    <tr key={`${entry.project.id}-${entry.id}`}>
                      <td className="nowrap">
                        <time dateTime={entry.changed_at || undefined}>{formatTime(entry.changed_at)}</time>
                      </td>
                      <td>
                        <Link to={`/projects/${entry.project.id}/activity`} title="Open this project's full activity log">
                          {entry.project.name}
                        </Link>
                      </td>
                      <td>{userLabel(entry)}</td>
                      <td>
                        {entry.entity_type === 'follow_up' ? (
                          // RAMP-172: follow-up changes share the project history
                          <span className="badge badge-waiting">Follow-up</span>
                        ) : entry.line ? (
                          <>
                            <Link to={`/projects/${entry.project.id}/parts/${entry.entity_id}`}>{entry.line.name}</Link>
                            {entry.line.colorway && <div className="row-subtitle">{entry.line.colorway}</div>}
                          </>
                        ) : <span className="muted">Removed line</span>}
                      </td>
                      <td>
                        <div>{entry.field_name ? fieldLabel(entry.field_name) : <span className="muted-dash">—</span>}</div>
                        <ActionBadge action={entry.action} />
                      </td>
                      <td className="old-value"><Value value={entry.old_value} /></td>
                      <td className="new-value"><Value value={entry.new_value} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  )
}
