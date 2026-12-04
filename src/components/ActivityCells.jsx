import { ACTION_BADGES, ACTION_LABELS } from './activityFormat.js'

// Pieces of an activity log row, shared by the project log and the recent changes page

export function Value({ value }) {
  if (value === null || value === undefined || value === '') return <span className="muted-dash">—</span>
  return value
}

export function ActionBadge({ action }) {
  if (!ACTION_LABELS[action]) return null
  return <span className={`badge ${ACTION_BADGES[action]}`}>{ACTION_LABELS[action]}</span>
}
