import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { api } from '../api.js'
import ProjectPage from './ProjectPage.jsx'

vi.mock('../api.js', () => ({ api: vi.fn() }))
afterEach(() => vi.clearAllMocks())

// A BOM line the parser missed can be typed in by hand (the scope's "form to fill in missing information")
const shell = {
  id: 1, name: 'Shell', material: 'Cotton', supplier: 'Mill', supplier_contact: 'Ana', color: 'Navy',
  quantity: 1, uom: 'm', location: 'Body', material_size: '58"',
}

function renderPage(onPost) {
  api.mockImplementation(async (path, options) => {
    if (options?.method === 'POST') return onPost(path, options)
    if (path.includes('/tasks')) return { tasks: [] }
    return { project: { id: 7, name: 'Zip Jacket', stage: 'in progress' }, colorways: [{ id: 3, name: 'Black', materials: [shell] }], files: [] }
  })
  render(
    <MemoryRouter initialEntries={['/projects/7']}>
      <Routes><Route path="/projects/:projectId" element={<ProjectPage />} /></Routes>
    </MemoryRouter>
  )
}

test('Add line saves a new BOM line to the colorway being viewed', async () => {
  renderPage((path, options) => ({ material: { id: 9, ...options.body } }))
  await userEvent.click(await screen.findByRole('button', { name: 'Add line' }))

  const form = screen.getByRole('form', { name: 'Add a BOM line to Black' })
  await userEvent.type(within(form).getByLabelText(/Description/), 'Hang tag')
  await userEvent.type(within(form).getByLabelText('Supplier'), 'Trimco')
  await userEvent.click(within(form).getByRole('button', { name: 'Add line' }))

  expect(api).toHaveBeenCalledWith('/projects/7/bom-lines', {
    method: 'POST',
    body: { colorway_id: 3, name: 'Hang tag', supplier: 'Trimco' },
  })
  // The new line shows up right away, flagged for what it's still missing
  const row = (await screen.findByRole('link', { name: 'Hang tag' })).closest('tr')
  expect(row).toHaveTextContent('Trimco')
  expect(within(row).getByRole('button', { name: /Missing/ })).toBeInTheDocument()
  expect(screen.queryByRole('form', { name: 'Add a BOM line to Black' })).not.toBeInTheDocument()
})

test('a new line needs at least a description', async () => {
  renderPage(() => { throw new Error('should not be called') })
  await userEvent.click(await screen.findByRole('button', { name: 'Add line' }))

  const form = screen.getByRole('form', { name: 'Add a BOM line to Black' })
  await userEvent.click(within(form).getByRole('button', { name: 'Add line' }))
  expect(within(form).getByText('Description is required.')).toBeInTheDocument()
  expect(api).not.toHaveBeenCalledWith('/projects/7/bom-lines', expect.anything())
})

test('Cancel closes the form without saving', async () => {
  renderPage(() => { throw new Error('should not be called') })
  await userEvent.click(await screen.findByRole('button', { name: 'Add line' }))
  await userEvent.click(within(screen.getByRole('form', { name: 'Add a BOM line to Black' })).getByRole('button', { name: 'Cancel' }))

  expect(screen.queryByRole('form', { name: 'Add a BOM line to Black' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add line' })).toBeEnabled()
})
