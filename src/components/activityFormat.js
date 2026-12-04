// How changes from GET /api/projects/:id/history are described. Shared by a project's
// Activity log (RAMP-154) and the sidebar's recent changes across projects (RAMP-169).

const FIELD_LABELS = {
  name: 'Description',
  material: 'Material',
  supplier: 'Supplier',
  supplier_contact: 'Supplier contact',
  color: 'Color',
  quantity: 'Yield',
  uom: 'Unit',
  location: 'Placement',
  material_size: 'Size / width',
  article_no: 'Article #',
  notes: 'Notes',
  // Added in Sprint 4 (vendors and sourcing details)
  vendor_id: 'Vendor',
  supplied_by: 'Responsible party',
  required_arrival: 'Required arrival',
  sourcing_status: 'Sourcing status',
  approvals_needed: 'Approvals needed',
  // Follow-ups are logged here too (RAMP-171/172)
  asked_to: 'Who was asked',
  question: 'What was asked',
  reply: 'Reply',
}
export const ACTION_LABELS = { created: 'Added', updated: 'Changed', deleted: 'Removed' }
export const ACTION_BADGES = { created: 'badge-ok', updated: 'stage-in-progress', deleted: 'badge-missing' }
const UNKNOWN_USER = 'Unknown user'

export function fieldLabel(field) {
  return FIELD_LABELS[field] || field || '—'
}

export function userLabel(entry) {
  return entry.username || UNKNOWN_USER
}

export function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}
