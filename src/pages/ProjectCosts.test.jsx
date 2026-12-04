import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { api } from '../api.js'
import ProjectPage from './ProjectPage.jsx'

vi.mock('../api.js', () => ({ api: vi.fn() }))
afterEach(() => vi.clearAllMocks())

// RAMP-166: cost per unit, total required and total cost on each BOM line
const base = {
  supplier: 'Riopele', supplier_contact: 'Ana', color: 'Black', location: 'Body', material_size: '58"', material: 'Wool',
}
// material_yield is the planning yield per garment (separate from the spreadsheet's quantity)
const shell = { ...base, id: 1, name: 'Shell', quantity: 3, material_yield: 2.5, uom: 'yd', cost_per_unit: 12, production_po_quantity: null }
const snap = { ...base, id: 2, name: 'Snap', quantity: 11, material_yield: 11, uom: 'pc', cost_per_unit: 0.15, production_po_quantity: null }
const label = { ...base, id: 3, name: 'Label', quantity: 1, material_yield: 1, uom: 'pc', cost_per_unit: null, production_po_quantity: null }

const projectData = ({ po = 100, colorways } = {}) => ({
  project: { id: 7, name: 'Zip Jacket', stage: 'in progress', production_po_quantity: po },
  colorways: colorways ?? [{ id: 'c1', name: 'Black', materials: [shell, snap, label] }],
  files: [],
})

function renderPage(data = projectData(), onPatch = () => ({})) {
  api.mockImplementation(async (path, options) => (options?.method === 'PATCH' ? onPatch(path, options) : data))
  render(
    <MemoryRouter initialEntries={['/projects/7']}>
      <Routes><Route path="/projects/:projectId" element={<ProjectPage />} /></Routes>
    </MemoryRouter>
  )
}

const rowFor = (name) => screen.getByRole('link', { name }).closest('tr')
const cells = (name) => within(rowFor(name)).getAllByRole('cell').map((c) => c.textContent)
const summary = () => screen.getByRole('region', { name: 'Material cost' })

test('each BOM line shows its cost per unit, total required and total cost', async () => {
  renderPage()
  const bom = await screen.findByRole('region', { name: 'BOM lines for Black' })

  for (const header of ['Cost / unit', 'Total required', 'Total cost']) {
    expect(within(bom).getByRole('columnheader', { name: header })).toBeInTheDocument()
  }
  // 2.5 yd x 100 jackets = 250 yd; 250 yd x $12 = $3,000
  expect(cells('Shell')).toEqual(expect.arrayContaining(['$12.00 / yd', '250 yd2.5 yd × 100', '$3,000.00']))
  // 11 snaps x 100 = 1,100 pc x $0.15 = $165
  expect(cells('Snap')).toEqual(expect.arrayContaining(['$0.15 / pc', '1,100 pc11 pc × 100', '$165.00']))
  // No cost yet: the required quantity still shows, the cost says what it needs
  expect(cells('Label')).toEqual(expect.arrayContaining(['100 pc1 pc × 100']))
  expect(within(rowFor('Label')).getByTitle('Needs cost per unit')).toHaveTextContent('—')
})

test('the material cost is at the top of the BOM', async () => {
  renderPage()
  await screen.findByRole('region', { name: 'BOM lines for Black' })

  expect(summary()).toHaveTextContent('$3,165.00')
  expect(summary()).toHaveTextContent('For 100 garments.')
  expect(summary()).toHaveTextContent('2 of 3 lines priced. One line needs a yield per garment, cost per unit or PO quantity.')
})

test('entering a cost per unit updates the totals right away', async () => {
  renderPage(projectData(), (path, options) => ({ material: { ...label, ...options.body } }))

  await userEvent.click(await screen.findByRole('button', { name: 'Edit Label' }))
  const form = screen.getByRole('form', { name: 'Edit Label' })
  await userEvent.type(within(form).getByLabelText('Cost per unit ($)'), '0.4')
  await userEvent.click(within(form).getByRole('button', { name: 'Save' }))

  expect(api).toHaveBeenCalledWith('/materials/3', { method: 'PATCH', body: { cost_per_unit: 0.4 } })
  await waitFor(() => expect(cells('Label')).toEqual(expect.arrayContaining(['$0.40 / pc', '$40.00'])))
  expect(summary()).toHaveTextContent('$3,205.00')
  expect(summary()).not.toHaveTextContent('lines priced')
})

test('changing the yield per garment updates the totals right away', async () => {
  renderPage(projectData(), (path, options) => ({ material: { ...shell, ...options.body } }))

  await userEvent.click(await screen.findByRole('button', { name: 'Edit Shell' }))
  const yieldInput = screen.getByLabelText('Yield per garment')
  await userEvent.clear(yieldInput)
  await userEvent.type(yieldInput, '3')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  // 3 yd x 100 = 300 yd x $12 = $3,600
  expect(api).toHaveBeenCalledWith('/materials/1', { method: 'PATCH', body: { material_yield: 3 } })
  await waitFor(() => expect(cells('Shell')).toEqual(expect.arrayContaining(['300 yd3 yd × 100', '$3,600.00'])))
  expect(summary()).toHaveTextContent('$3,765.00')
})

test('the production PO quantity is edited in the project details and the totals follow', async () => {
  renderPage(projectData(), (path, options) => ({ project: { ...projectData().project, ...options.body } }))
  const details = await screen.findByRole('region', { name: 'Project details' })
  expect(details).toHaveTextContent('100 garments')

  await userEvent.click(within(details).getByRole('button', { name: 'Edit details' }))
  const po = within(details).getByLabelText('Production PO quantity (garments)')
  await userEvent.clear(po)
  await userEvent.type(po, '200')
  await userEvent.click(within(details).getByRole('button', { name: 'Save' }))

  expect(api).toHaveBeenCalledWith('/projects/7', { method: 'PATCH', body: { production_po_quantity: 200 } })
  await waitFor(() => expect(cells('Shell')).toEqual(expect.arrayContaining(['500 yd2.5 yd × 200', '$6,000.00'])))
  expect(summary()).toHaveTextContent('$6,330.00')
  expect(within(details).getByText('200 garments')).toBeInTheDocument()
})

test('the production PO quantity must be a whole number', async () => {
  renderPage()
  const details = await screen.findByRole('region', { name: 'Project details' })
  await userEvent.click(within(details).getByRole('button', { name: 'Edit details' }))
  const po = within(details).getByLabelText('Production PO quantity (garments)')
  await userEvent.clear(po)
  await userEvent.type(po, '12.5')
  await userEvent.click(within(details).getByRole('button', { name: 'Save' }))

  expect(po).toHaveAccessibleDescription('Production PO quantity (garments) must be a whole number.')
  expect(api).not.toHaveBeenCalledWith('/projects/7', expect.objectContaining({ method: 'PATCH' }))
})

test('without a PO quantity the summary says what to add', async () => {
  renderPage(projectData({ po: null }))
  await screen.findByRole('region', { name: 'BOM lines for Black' })

  expect(summary()).toHaveTextContent('Add the production PO quantity in the project details to see totals.')
  // Both totals depend on it
  expect(within(rowFor('Shell')).getAllByTitle('Needs PO quantity')).toHaveLength(2)
})

test('with several colorways the total is for the colorway being viewed', async () => {
  renderPage(projectData({ colorways: [
    { id: 'c1', name: 'Black', materials: [shell] },
    { id: 'c2', name: 'Olive', materials: [{ ...snap, id: 9 }] },
  ] }))
  await screen.findByRole('region', { name: 'BOM lines for Black' })
  expect(summary()).toHaveTextContent('Material cost · Black')
  expect(summary()).toHaveTextContent('$3,000.00')
  expect(summary()).toHaveTextContent('For 100 garments.')

  await userEvent.click(screen.getByRole('button', { name: /^Olive/ }))
  await waitFor(() => expect(summary()).toHaveTextContent('Material cost · Olive'))
  expect(summary()).toHaveTextContent('$165.00')
})

test('before the server sends cost fields, nothing about costs shows', async () => {
  const project = { ...projectData().project }
  delete project.production_po_quantity
  const strip = (m) => {
    const copy = { ...m }
    for (const f of ['cost_per_unit', 'material_yield', 'production_po_quantity']) delete copy[f]
    return copy
  }
  renderPage({ ...projectData(), project, colorways: [{ id: 'c1', name: 'Black', materials: [shell, snap].map(strip) }] })
  const bom = await screen.findByRole('region', { name: 'BOM lines for Black' })

  expect(within(bom).queryByRole('columnheader', { name: 'Total cost' })).not.toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Material cost' })).not.toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Project details' })).not.toHaveTextContent('PO quantity')
})

// Rodrigo's API (RAMP-165): a line can have its own PO quantity instead of the project's
test("a line with its own PO quantity uses it, and says so", async () => {
  const lining = { ...base, id: 4, name: 'Lining', material_yield: 1.8, uom: 'm', cost_per_unit: 4.25, production_po_quantity: 60 }
  renderPage(projectData({ colorways: [{ id: 'c1', name: 'Black', materials: [shell, lining] }] }))
  await screen.findByRole('region', { name: 'BOM lines for Black' })

  // 1.8 m x 60 = 108 m; 108 m x $4.25 = $459, the same as the API
  expect(cells('Lining')).toEqual(expect.arrayContaining(['108 m1.8 m × 60 (this line)', '$459.00']))
  expect(summary()).toHaveTextContent('$3,459.00')
  expect(summary()).toHaveTextContent('For 100 garments. One line uses its own PO quantity.')
})

test("a line's own PO quantity is set in its Edit form, and the totals follow", async () => {
  renderPage(projectData(), (path, options) => ({ material: { ...shell, ...options.body } }))

  await userEvent.click(await screen.findByRole('button', { name: 'Edit Shell' }))
  await userEvent.type(screen.getByLabelText('PO quantity for this line (optional)'), '40')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(api).toHaveBeenCalledWith('/materials/1', { method: 'PATCH', body: { production_po_quantity: 40 } })
  // 2.5 yd x 40 = 100 yd x $12 = $1,200
  await waitFor(() => expect(cells('Shell')).toEqual(expect.arrayContaining(['100 yd2.5 yd × 40 (this line)', '$1,200.00'])))
})
