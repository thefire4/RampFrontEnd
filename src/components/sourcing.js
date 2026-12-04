// Sourcing details on each BOM line (RAMP-142), matching Enmanuel's backend (RAMP-140/141).
// Fields on every BOM line, also accepted by PATCH /api/materials/:id:
//   supplied_by:      the responsible party: 'Customer' | 'BTU' | null (not set yet)
//   required_arrival: 'YYYY-MM-DD' | null   (required arrival date at BTU)
//   sourcing_status:  'awaiting' | 'delayed' | 'in stock' | null
//   approvals_needed: free text, e.g. 'Lab dip and test report' (null when none)

// Who is responsible for getting each material: the customer supplies it, or BTU sources it
export const RESPONSIBLE_PARTIES = ['Customer', 'BTU']
const RESPONSIBLE_OPTIONS = [{ value: '', label: 'Not set' }, ...RESPONSIBLE_PARTIES.map((p) => ({ value: p, label: p }))]

// `tone` picks the badge color; the name is always shown as text too
export const SOURCING_STATUSES = [
  { value: 'awaiting', label: 'Awaiting', tone: 'awaiting' },
  { value: 'delayed', label: 'Delayed', tone: 'delayed' },
  { value: 'in stock', label: 'In stock', tone: 'in-stock' },
]

// The Edit form's sourcing fields; '' in the status dropdown means not set yet
export const SOURCING_FIELDS = [
  { name: 'supplied_by', label: 'Responsible party', type: 'select', options: RESPONSIBLE_OPTIONS },
  { name: 'required_arrival', label: 'Required arrival at BTU', type: 'date' },
  { name: 'sourcing_status', label: 'Sourcing status', type: 'select', options: [{ value: '', label: 'Not set' }, ...SOURCING_STATUSES] },
  { name: 'approvals_needed', label: 'Approvals needed', type: 'textarea', maxLength: 1000 },
]

// The sourcing fields for one line. A line saved before the dropdown existed may hold other text
// (e.g. 'Factory A'); it stays listed so the form shows it, until someone picks Customer or BTU.
export function sourcingFieldsFor(line) {
  const current = String(line?.supplied_by ?? '').trim()
  if (current === '' || RESPONSIBLE_PARTIES.includes(current)) return SOURCING_FIELDS
  const options = [...RESPONSIBLE_OPTIONS, { value: current, label: `${current} (choose Customer or BTU)` }]
  return SOURCING_FIELDS.map((f) => (f.name === 'supplied_by' ? { ...f, options } : f))
}

// A known status, or the raw value shown plainly, so an unexpected value never breaks the page
export function statusInfo(value) {
  if (value === null || value === undefined || value === '') return null
  return SOURCING_STATUSES.find((s) => s.value === value) ?? { value, label: String(value), tone: 'other' }
}

// Approvals as text, whatever shape the server sends (text, a list, or nothing)
export function approvalsText(value) {
  if (Array.isArray(value)) return value.filter(Boolean).join(', ')
  if (typeof value === 'string') return value.trim()
  return ''
}

// True when the server sends sourcing details; until then the columns stay hidden
export function hasSourcing(colorways) {
  return colorways.some((c) => c.materials.some((m) => 'sourcing_status' in m))
}

// Today as YYYY-MM-DD in the user's time zone, to compare with required arrival dates
export function localToday(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

// Past its required arrival date and not in stock yet
export function isLate(material, today) {
  if (!material.required_arrival) return false
  if (material.sourcing_status === 'in stock') return false
  return material.required_arrival < today
}
