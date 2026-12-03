export const CATEGORIES = ['Fabrics', 'Zippers', 'Trims', 'Packaging']
export const UNCATEGORIZED = 'Uncategorized'

export const CATEGORY_FIELD = {
  name: 'category',
  label: 'Category',
  type: 'select',
  options: [{ value: '', label: UNCATEGORIZED }, ...CATEGORIES.map((c) => ({ value: c, label: c }))],
}

export function hasCategories(colorways) {
  return colorways.some((c) => c.materials.some((m) => 'category' in m))
}

export function categoryOf(m) {
  return CATEGORIES.includes(m.category) ? m.category : UNCATEGORIZED
}

export function groupByKnownCategory(lines) {
  return [...CATEGORIES, UNCATEGORIZED]
    .map((name) => [name, lines.filter((m) => categoryOf(m) === name)])
    .filter(([, rows]) => rows.length > 0)
}

export function categoryCounts(lines) {
  const counts = {}
  for (const m of lines) counts[categoryOf(m)] = (counts[categoryOf(m)] ?? 0) + 1
  return counts
}