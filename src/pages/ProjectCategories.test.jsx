import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { api } from '../api.js'
import ProjectPage from './ProjectPage.jsx'

vi.mock('../api.js', () => ({ api: vi.fn() }))
afterEach(() => vi.clearAllMocks())

const complete = {
  material: 'Cotton', supplier: 'Riopele', supplier_contact: 'Ana', color: 'Navy',
  quantity: 1, uom: 'm', location: 'Body', material_size: '58"',
}
const shell = { id: 1, name: 'Shell', ...complete, category: 'Fabrics' }
const lining = { id: 2, name: 'Lining', ...complete, category: 'Fabrics' }
const zipper = { id: 3, name: 'Zipper', ...complete, category: 'Zippers' }
const hangtag = { id: 4, name: 'Hangtag', ...complete, category: 'Packaging' }
const mystery = { id: 5, name: 'Mystery part', ...complete, category: null }
const allLines = [zipper, shell, hangtag, mystery, lining]

function renderPage(materials = allLines, onPatch = () => ({})) {
  api.mockImplementation(async (path, options) => (options?.method === 'PATCH'
    ? onPatch(path, options)
    : { project: { id: 7, name: 'Zip Jacket', stage: 'in progress' }, colorways: [{ id: 'c1', name: 'Black', materials }], files: [] }))
  render(
    <MemoryRouter initialEntries={['/projects/7']}>
      <Routes><Route path="/projects/:projectId" element={<ProjectPage />} /></Routes>
    </MemoryRouter>
  )
}

const headings = () => screen.getAllByRole('columnheader').filter((th) => th.closest('.group-row')).map((th) => th.textContent)
const lineNames = () => screen.getAllByRole('link', { name: /Shell|Lining|Zipper|Hangtag|Mystery part/ }).map((a) => a.textContent)

test('the BOM is grouped under the category headings in order, with a line count for each', async () => {
  renderPage()
  await screen.findByRole('region', { name: 'BOM lines for Black' })

  expect(headings()).toEqual(['Fabrics 2 lines', 'Zippers 1 line', 'Packaging 1 line', 'Uncategorized 1 line'])
  expect(lineNames()).toEqual(['Shell', 'Lining', 'Zipper', 'Hangtag', 'Mystery part'])
})

test('category buttons show only that category', async () => {
  renderPage()
  const filter = await screen.findByRole('group', { name: 'Filter by category' })
  expect(within(filter).getAllByRole('button').map((b) => b.textContent)).toEqual([
    'All (5)', 'Fabrics (2)', 'Zippers (1)', 'Trims (0)', 'Packaging (1)', 'Uncategorized (1)',
  ])
  expect(within(filter).getByRole('button', { name: 'All (5)' })).toHaveAttribute('aria-pressed', 'true')

  await userEvent.click(within(filter).getByRole('button', { name: 'Fabrics (2)' }))
  expect(within(filter).getByRole('button', { name: 'Fabrics (2)' })).toHaveAttribute('aria-pressed', 'true')
  expect(lineNames()).toEqual(['Shell', 'Lining'])

  await userEvent.click(within(filter).getByRole('button', { name: 'Uncategorized (1)' }))
  expect(lineNames()).toEqual(['Mystery part'])

  await userEvent.click(within(filter).getByRole('button', { name: 'All (5)' }))
  expect(lineNames()).toHaveLength(5)
})

test('an empty category says so', async () => {
  renderPage()
  await userEvent.click(await screen.findByRole('button', { name: 'Trims (0)' }))
  expect(screen.getByText('No Trims lines for Black.')).toBeInTheDocument()
})

test('the Uncategorized button only shows when a line has no category', async () => {
  renderPage([shell, zipper])
  const filter = await screen.findByRole('group', { name: 'Filter by category' })
  expect(within(filter).queryByRole('button', { name: /Uncategorized/ })).not.toBeInTheDocument()
})

test('a line guessed wrong can be moved to another category', async () => {
  renderPage(allLines, (path, options) => ({ material: { ...hangtag, ...options.body } }))

  await userEvent.click(await screen.findByRole('button', { name: 'Edit Hangtag' }))
  const form = screen.getByRole('form', { name: 'Edit Hangtag' })
  const category = within(form).getByLabelText('Category')
  expect(category).toHaveValue('Packaging')
  expect([...category.options].map((o) => o.textContent)).toEqual(['Uncategorized', 'Fabrics', 'Zippers', 'Trims', 'Packaging'])

  await userEvent.selectOptions(category, 'Trims')
  await userEvent.click(within(form).getByRole('button', { name: 'Save' }))

  expect(api).toHaveBeenCalledWith('/materials/4', { method: 'PATCH', body: { category: 'Trims' } })
  await waitFor(() => expect(headings()).toContain('Trims 1 line'))
  expect(headings()).not.toContain('Packaging 1 line')
})

test('choosing Uncategorized clears the category', async () => {
  renderPage(allLines, (path, options) => ({ material: { ...zipper, ...options.body } }))

  await userEvent.click(await screen.findByRole('button', { name: 'Edit Zipper' }))
  await userEvent.selectOptions(screen.getByLabelText('Category'), 'Uncategorized')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(api).toHaveBeenCalledWith('/materials/3', { method: 'PATCH', body: { category: null } })
  await waitFor(() => expect(headings()).toContain('Uncategorized 2 lines'))
})

test('before the server sends categories, the BOM looks the same as before', async () => {
  const plain = allLines.map(({ category: _c, ...m }) => m)
  renderPage(plain)
  await screen.findByRole('region', { name: 'BOM lines for Black' })

  expect(screen.queryByRole('group', { name: 'Filter by category' })).not.toBeInTheDocument()
  expect(headings()).toEqual([])
  await userEvent.click(screen.getByRole('button', { name: 'Edit Shell' }))
  expect(screen.queryByLabelText('Category')).not.toBeInTheDocument()
})