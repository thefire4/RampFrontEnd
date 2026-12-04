import { useEffect, useState } from 'react'
import { api } from '../api.js'

// Loads something for every active project (RAMP-169's sidebar Tasks and Activity log pages).
// There's no cross-project API yet, so this asks each project in turn; fine for a handful of projects.
// `loadOne(project)` returns a promise; a project whose load fails is skipped and counted in `failed`.
// Returns { results: [{ project, data }], failed, loading, error, setResults }.
export function useAcrossProjects(loadOne) {
  const [state, setState] = useState({ loading: true, error: null, results: [], failed: 0, unsupported: false })

  useEffect(() => {
    let cancelled = false
    api('/projects')
      .then(({ projects = [] }) => Promise.all(projects.map((project) =>
        loadOne(project)
          .then((data) => ({ project, data }))
          .catch((err) => ({ project, error: err }))
      )))
      .then((all) => {
        if (cancelled) return
        const ok = all.filter((r) => !r.error)
        // Every project 404ing means the server doesn't have this feature yet
        const unsupported = all.length > 0 && ok.length === 0 && all.every((r) => r.error?.status === 404)
        setState({ loading: false, error: null, results: ok, failed: all.length - ok.length, unsupported })
      })
      .catch((err) => { if (!cancelled) setState((prev) => ({ ...prev, loading: false, error: err })) })
    return () => { cancelled = true }
  }, [loadOne])

  const setResults = (update) => setState((prev) => ({ ...prev, results: update(prev.results) }))
  return { ...state, setResults }
}

// BOM line names for a project, keyed by line id, from GET /api/projects/:id
export function lineNamesFrom(detail) {
  const names = new Map()
  for (const c of detail.colorways ?? []) {
    for (const m of c.materials ?? []) {
      names.set(m.id, { name: m.name || 'Unnamed line', material: m.material, colorway: c.name })
    }
  }
  return names
}
