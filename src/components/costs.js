// Cost and quantity planning for each BOM line (RAMP-166), matching Rodrigo's API (RAMP-165):
//   project:  production_po_quantity   number >= 0 | null  (garments on the production PO)
//   BOM line: material_yield           number >= 0 | null  (material per garment, in the line's uom)
//             cost_per_unit            number >= 0 | null  (US dollars per unit of the line's uom)
//             production_po_quantity   number >= 0 | null  (optional: this line's own PO quantity,
//                                                           used instead of the project's)
// The API also returns total_required, total_cost and effective_production_po_quantity per line,
// worked out the same way. The page works them out itself too, so they change the moment a
// project's PO quantity is saved, without reloading every line.
//
//   total required = yield per garment x PO quantity
//   total cost     = total required x cost per unit
// Example: 2.5 yd x 100 jackets = 250 yd; 250 yd x $12 = $3,000.

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const amount = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

function numberOrNull(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

// $1,234.50; '—' for nothing
export function formatMoney(value) {
  const n = numberOrNull(value)
  return n === null ? '—' : money.format(n)
}

// 250 yd, 1,250.5 m, 12 (no unit); '—' for nothing
export function formatQuantity(value, uom) {
  const n = numberOrNull(value)
  if (n === null) return '—'
  return uom ? `${amount.format(n)} ${uom}` : amount.format(n)
}

// Rounds away floating-point noise (1.15 x 3 = 3.4499999...) to cents / hundredths
const round2 = (n) => Math.round(n * 100) / 100

// The PO quantity a line uses: its own if it has one, otherwise the project's
export function effectivePoQuantity(material, project) {
  return numberOrNull(material.production_po_quantity) ?? numberOrNull(project?.production_po_quantity)
}

// The line's totals, or null for each one that can't be worked out yet, with what's missing
export function lineTotals(material, project) {
  const yieldPer = numberOrNull(material.material_yield)
  const po = effectivePoQuantity(material, project)
  const cost = numberOrNull(material.cost_per_unit)
  const required = yieldPer !== null && po !== null ? round2(yieldPer * po) : null
  const total = required !== null && cost !== null ? round2(required * cost) : null
  const needs = []
  if (yieldPer === null) needs.push('yield per garment')
  if (po === null) needs.push('PO quantity')
  if (cost === null) needs.push('cost per unit')
  return { required, total, needs, po, ownPo: numberOrNull(material.production_po_quantity) !== null }
}

// Total cost of some lines: the sum of the lines that have one, and how many don't yet.
// (The API's project total_cost is null until every line has one; the page shows the sum so far.)
export function sumCosts(materials, project) {
  let total = 0
  let missing = 0
  for (const m of materials) {
    const { total: t } = lineTotals(m, project)
    if (t === null) missing += 1
    else total += t
  }
  return { total: round2(total), missing, priced: materials.length - missing }
}

// True once the server sends cost fields (RAMP-165 merged); until then the columns stay hidden
export function hasCosts(project, colorways) {
  return 'production_po_quantity' in (project ?? {})
    || colorways.some((c) => c.materials.some((m) => 'cost_per_unit' in m || 'material_yield' in m))
}

// Fields that aren't values read from a file, so they don't get source labels after an edit
export const COST_FIELD_NAMES = ['material_yield', 'cost_per_unit', 'production_po_quantity']
