import { expect, test } from 'vitest'
import { effectivePoQuantity, formatMoney, formatQuantity, hasCosts, lineTotals, sumCosts } from './costs.js'

// RAMP-166: total required = yield per garment x PO quantity; total cost = total required x cost per unit
const project = { production_po_quantity: 100 }

test("Martin's example: 2.5 yd x 100 jackets = 250 yd; 250 yd x $12 = $3,000", () => {
  const line = { material_yield: 2.5, uom: 'yd', cost_per_unit: 12 }
  expect(lineTotals(line, project)).toMatchObject({ required: 250, total: 3000, needs: [], po: 100, ownPo: false })
  expect(formatQuantity(250, 'yd')).toBe('250 yd')
  expect(formatMoney(3000)).toBe('$3,000.00')
})

test("a line's own PO quantity is used instead of the project's", () => {
  // Same as Rodrigo's API: 1.8 x 60 = 108; 108 x $4.25 = $459
  const line = { material_yield: 1.8, cost_per_unit: 4.25, production_po_quantity: 60 }
  expect(effectivePoQuantity(line, project)).toBe(60)
  expect(lineTotals(line, project)).toMatchObject({ required: 108, total: 459, ownPo: true })
  expect(effectivePoQuantity({ production_po_quantity: null }, project)).toBe(100)
})

test('totals that cannot be worked out yet say what they need', () => {
  expect(lineTotals({ material_yield: 2.5, cost_per_unit: null }, project)).toMatchObject({ required: 250, total: null, needs: ['cost per unit'] })
  expect(lineTotals({ material_yield: null, cost_per_unit: 12 }, project)).toMatchObject({ required: null, total: null, needs: ['yield per garment'] })
  expect(lineTotals({ material_yield: 2.5, cost_per_unit: 12 }, { production_po_quantity: null }).needs).toEqual(['PO quantity'])
  // The spreadsheet's own Yield (quantity) is a different field and isn't used
  expect(lineTotals({ quantity: 2.5, cost_per_unit: 12 }, project).needs).toEqual(['yield per garment'])
  // Zero is a real value, not missing
  expect(lineTotals({ material_yield: 0, cost_per_unit: 12 }, project)).toMatchObject({ required: 0, total: 0, needs: [] })
})

test('rounding noise is removed', () => {
  // 1.15 x 3 is 3.4499999... in floating point
  expect(lineTotals({ material_yield: 1.15, cost_per_unit: 0.1 }, { production_po_quantity: 3 })).toMatchObject({ required: 3.45, total: 0.35 })
  expect(formatMoney(1234.5)).toBe('$1,234.50')
  expect(formatQuantity(1250.555, 'm')).toBe('1,250.56 m')
  expect(formatMoney(null)).toBe('—')
})

test('the total adds up the priced lines and counts the rest', () => {
  const lines = [
    { material_yield: 2.5, cost_per_unit: 12 },
    { material_yield: 1, cost_per_unit: 0.75 },
    { material_yield: 1, cost_per_unit: null },
  ]
  expect(sumCosts(lines, project)).toEqual({ total: 3075, missing: 1, priced: 2 })
})

test('cost columns show only once the server sends the fields', () => {
  expect(hasCosts({ id: 1 }, [{ materials: [{ id: 1 }] }])).toBe(false)
  expect(hasCosts({ id: 1, production_po_quantity: null }, [{ materials: [] }])).toBe(true)
  expect(hasCosts({ id: 1 }, [{ materials: [{ id: 1, material_yield: null }] }])).toBe(true)
})
