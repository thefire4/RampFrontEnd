import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { isReplied, sentTo } from './followUps.js'

// RAMP-172: on a vendor's page, every follow-up sent to that vendor's contact, across projects, newest first.
// Follow-ups store who was asked as text, so this matches "Mia Chen (YKK)", "YKK" or "Mia Chen".
export default function VendorFollowUps({ vendor }) {
  const [state, setState] = useState({ loading: true, available: true, items: [], failed: 0 })

  useEffect(() => {
    let cancelled = false
    api('/projects')
      .then(({ projects = [] }) => Promise.all(projects.map((project) =>
        api(`/projects/${encodeURIComponent(project.id)}/follow-ups`)
          .then((data) => (data.follow_ups ?? []).map((f) => ({ ...f, project })))
          .catch((err) => ({ error: err }))
      )))
      .then((results) => {
        if (cancelled) return
        const errors = results.filter((r) => r.error)
        // Every project 404ing means the server has no follow-ups yet
        const unsupported = results.length > 0 && errors.length === results.length && errors.every((r) => r.error.status === 404)
        const available = !unsupported
        const items = results.filter(Array.isArray).flat()
          .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '') || b.id - a.id)
        setState({ loading: false, available, items, failed: available ? errors.length : 0 })
      })
      .catch(() => { if (!cancelled) setState({ loading: false, available: false, items: [], failed: 0 }) })
    return () => { cancelled = true }
  }, [])

  if (state.loading || !state.available) return null
  const mine = state.items.filter((f) => sentTo(f, vendor))

  return (
    <section className="panel" aria-label={`Follow-ups with ${vendor.name}`}>
      <h2 className="panel-title">
        Follow-ups <span className="muted">· {mine.length}</span>
      </h2>
      {state.failed > 0 && (
        <div className="alert alert-error" role="alert">Couldn&apos;t load follow-ups for some projects.</div>
      )}
      {mine.length === 0 ? (
        <p className="muted">No follow-ups with {vendor.name} yet. Log one from a project&apos;s Tasks or Follow-ups tab.</p>
      ) : (
        <ul className="follow-up-list" aria-label={`Follow-ups with ${vendor.name}`}>
          {mine.map((f) => (
            <li key={`${f.project.id}-${f.id}`} className={`follow-up ${isReplied(f) ? 'follow-up-replied' : 'follow-up-waiting'}`}>
              <div className="follow-up-head">
                <span className={`badge ${isReplied(f) ? 'badge-ok' : 'badge-waiting'}`}>{isReplied(f) ? 'Replied' : 'Waiting for reply'}</span>
                <Link to={`/projects/${f.project.id}`}>{f.project.name}</Link>
                <span className="muted">Asked {f.asked_to}</span>
              </div>
              <p className="follow-up-question">{f.question}</p>
              {isReplied(f) && (
                <div className="follow-up-reply">
                  <span className="follow-up-label">Reply</span>
                  <p>{f.reply}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
