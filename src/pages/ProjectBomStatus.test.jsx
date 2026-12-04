import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api } from '../api.js'
import { statusOf } from '../components/bomStatus.js'
import ProjectPage from './ProjectPage.jsx'

vi.mock('../api.js', () => ({ api: vi.fn() }))
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 2, 12)) })
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks() })

const complete = {
  material: 'Cotton', supplier: 'Riopele', supplier_contact: 'Ana', color: 'Navy',
  quantity: 1, uom: 'm', location: 'Body', material_size: '58"',
  tracking_number: null, received: false, received_date: null, supplied_by: null,
}
const shell = { id: 1, name: 'Shell', ...complete, supplied_by: 'BTU', status: 'BTU Sourcing' }
const lining = { id: 2, name: 'Lining', ...complete, supplied_by: 'Customer', status: 'Awaiting customer' }
const zipper = { id: 3, name: 'Zipper', ...complete, tracking_number: '1Z999AA1', status: 'In Transit' }
const snap = { id: 4, name: 'Snap', ...complete, received: true, received_date: '2026-11-30', status: 'Received' }
const label = { id: 5, name: 'Label', ...complete, supplier: '', status: 'Incomplete' }
const allLines = [shell, lining, zipper, snap, label]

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

const rowFor = (name) => screen.getByRole('link', { name }).closest('tr')

test('every row is colored by its status, and says the status in words', async () => {
  renderPage()
  await screen.findByRole('region', { name: 'BOM lines for Black' })

  expect(rowFor('Label')).toHaveClass('row-status-incomplete')
  expect(within(rowFor('Label')).getByText('Incomplete')).toHaveClass('status-badge')
  expect(rowFor('Shell')).toHaveClass('row-status-sourcing')
  expect(within(rowFor('Shell')).getByText('BTU Sourcing')).toBeInTheDocument()
  expect(rowFor('Lining')).toHaveClass('row-status-customer')
  expect(within(rowFor('Lining')).getByText('Awaiting customer')).toBeInTheDocument()
  expect(rowFor('Zipper')).toHaveClass('row-status-transit')
  expect(rowFor('Zipper')).toHaveTextContent('Tracking: 1Z999AA1')
  expect(rowFor('Snap')).toHaveClass('row-status-received')
  expect(rowFor('Snap')).toHaveTextContent('Received Nov 30, 2026')
})

test('a legend above the table explains each color with a count', async () => {
  renderPage()
  const legend = await screen.findByRole('list', { name: 'Row colors' })
  const items = within(legend).getAllByRole('listitem').map((li) => li.textContent)
  expect(items).toEqual([
    'Incomplete · Required info is missing (1)',
    'BTU Sourcing · Complete, BTU is sourcing it (1)',
    'Awaiting customer · Complete, the customer is supplying it (1)',
    'In Transit · Has a tracking number (1)',
    'Received · At the warehouse (1)',
  ])
})

test('the status filter shows only lines with that status', async () => {
  renderPage()
  await screen.findByRole('region', { name: 'BOM lines for Black' })

  await userEvent.selectOptions(screen.getByLabelText('Filter by status'), 'In Transit')
  expect(screen.getByRole('link', { name: 'Zipper' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Shell' })).not.toBeInTheDocument()

  await userEvent.selectOptions(screen.getByLabelText('Filter by status'), '')
  expect(screen.getAllByRole('link', { name: /Shell|Lining|Zipper|Snap|Label/ })).toHaveLength(5)
})

test('a filter with no matches says so', async () => {
  renderPage([shell, lining])
  await screen.findByRole('region', { name: 'BOM lines for Black' })

  await userEvent.selectOptions(screen.getByLabelText('Filter by status'), 'Received')
  expect(screen.getByText('No Received lines for Black.')).toBeInTheDocument()
})

test('entering a tracking number turns the row yellow', async () => {
  renderPage(allLines, (path, options) => ({ material: { ...shell, ...options.body, status: 'In Transit' } }))

  await userEvent.click(await screen.findByRole('button', { name: 'Edit Shell' }))
  const form = screen.getByRole('form', { name: 'Edit Shell' })
  await userEvent.type(within(form).getByLabelText('Tracking number'), '1Z555')
  await userEvent.click(within(form).getByRole('button', { name: 'Save' }))

  expect(api).toHaveBeenCalledWith('/materials/1', { method: 'PATCH', body: { tracking_number: '1Z555' } })
  await waitFor(() => expect(rowFor('Shell')).toHaveClass('row-status-transit'))
  expect(rowFor('Shell')).toHaveTextContent('Tracking: 1Z555')
  expect(rowFor('Shell')).not.toHaveTextContent('Entered by hand')
})

test('Mark received saves the line as received today and turns it green', async () => {
  renderPage(allLines, (path, options) => ({ material: { ...zipper, ...options.body, status: 'Received' } }))

  await userEvent.click(await screen.findByRole('button', { name: 'Edit Zipper' }))
  const form = screen.getByRole('form', { name: 'Edit Zipper' })
  await userEvent.click(within(form).getByRole('button', { name: 'Mark received' }))

  expect(api).toHaveBeenCalledWith('/materials/3', {
    method: 'PATCH', body: { received: true, received_date: '2026-12-02' },
  })
  expect(screen.queryByRole('form')).not.toBeInTheDocument()
  expect(rowFor('Zipper')).toHaveClass('row-status-received')
  expect(rowFor('Zipper')).toHaveTextContent('Received Dec 2, 2026')
})

test('Mark received also saves anything typed in the form', async () => {
  renderPage(allLines, (path, options) => ({ material: { ...shell, ...options.body, status: 'Received' } }))

  await userEvent.click(await screen.findByRole('button', { name: 'Edit Shell' }))
  const form = screen.getByRole('form', { name: 'Edit Shell' })
  await userEvent.type(within(form).getByLabelText('Tracking number'), '1Z777')
  await userEvent.click(within(form).getByRole('button', { name: 'Mark received' }))

  expect(api).toHaveBeenCalledWith('/materials/1', {
    method: 'PATCH', body: { tracking_number: '1Z777', received: true, received_date: '2026-12-02' },
  })
})

test('a received line can be marked not received', async () => {
  renderPage(allLines, (path, options) => ({ material: { ...snap, ...options.body, status: 'BTU Sourcing' } }))

  await userEvent.click(await screen.findByRole('button', { name: 'Edit Snap' }))
  const form = screen.getByRole('form', { name: 'Edit Snap' })
  expect(within(form).queryByRole('button', { name: 'Mark received' })).not.toBeInTheDocument()
  await userEvent.click(within(form).getByRole('button', { name: 'Mark not received' }))

  expect(api).toHaveBeenCalledWith('/materials/4', {
    method: 'PATCH', body: { received: false, received_date: null },
  })
  await waitFor(() => expect(rowFor('Snap')).toHaveClass('row-status-sourcing'))
  expect(within(rowFor('Snap')).getByText('BTU Sourcing')).toBeInTheDocument()
})

test('filling in the missing info moves the row out of Incomplete right away', async () => {
  renderPage(allLines, (path, options) => ({ material: { ...label, ...options.body, status: 'BTU Sourcing' } }))

  await userEvent.click(await screen.findByRole('button', { name: 'Edit Label' }))
  await userEvent.type(screen.getByLabelText('Supplier'), 'Avery')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByText('Avery')).toBeInTheDocument()
  expect(rowFor('Label')).toHaveClass('row-status-sourcing')
})

test('before the server sends statuses, no colors, legend or filter show', async () => {
  const { status: _s1, ...plainShell } = shell
  const { status: _s2, ...plainLabel } = label
  renderPage([plainShell, plainLabel])
  await screen.findByRole('region', { name: 'BOM lines for Black' })

  expect(screen.queryByRole('list', { name: 'Row colors' })).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Filter by status')).not.toBeInTheDocument()
  expect(rowFor('Shell').className).not.toMatch(/row-status/)
  await userEvent.click(screen.getByRole('button', { name: 'Edit Shell' }))
  expect(screen.queryByLabelText('Tracking number')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Mark received' })).not.toBeInTheDocument()
})

test('statusOf follows the server, and never shows a flagged line as complete', () => {
  expect(statusOf({ status: 'In Transit' }, false).value).toBe('In Transit')
  expect(statusOf({ status: 'Received' }, true).value).toBe('Incomplete')
  expect(statusOf({ received: true, tracking_number: 'X' }, false).value).toBe('Received')
  expect(statusOf({ tracking_number: '1Z' }, false).value).toBe('In Transit')
  expect(statusOf({ supplied_by: ' customer ' }, false).value).toBe('Awaiting customer')
  expect(statusOf({ supplied_by: 'Factory A', status: 'Lost' }, false).value).toBe('BTU Sourcing')
})