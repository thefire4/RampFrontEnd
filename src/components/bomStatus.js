export const BOM_STATUSES = [
  { value: 'Incomplete', tone: 'incomplete', meaning: 'Required info is missing' },
  { value: 'BTU Sourcing', tone: 'sourcing', meaning: 'Complete, BTU is sourcing it' },
  { value: 'Awaiting customer', tone: 'customer', meaning: 'Complete, the customer is supplying it' },
  { value: 'In Transit', tone: 'transit', meaning: 'Has a tracking number' },
  { value: 'Received', tone: 'received', meaning: 'At the warehouse' },
]

export const STATUS_FIELDS = [
  { name: 'tracking_number', label: 'Tracking number', maxLength: 255 },
]

export const STATUS_FIELD_NAMES = ['tracking_number', 'received', 'received_date']

export function hasStatus(colorways) {
  return colorways.some((c) => c.materials.some((m) => 'status' in m))
}

function isFilled(value) {
  return value !== null && value !== undefined && String(value).trim() !== ''
}

function localStatus(m, incomplete) {
  if (incomplete) return 'Incomplete'
  if (m.received === true) return 'Received'
  if (isFilled(m.tracking_number)) return 'In Transit'
  if (String(m.supplied_by ?? '').trim().toLowerCase() === 'customer') return 'Awaiting customer'
  return 'BTU Sourcing'
}

export function statusOf(m, incomplete) {
  if (incomplete) return BOM_STATUSES[0]
  const known = BOM_STATUSES.find((s) => s.value === m.status)
  return known ?? BOM_STATUSES.find((s) => s.value === localStatus(m, false))
}