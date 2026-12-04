import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { api } from '../api.js'
import RecentActivity from './RecentActivity.jsx'

vi.mock('../api.js', () => ({ api: vi.fn() }))
afterEach(() => vi.clearAllMocks())

// RAMP-169: the sidebar's Activity log shows the latest changes from every project
const projects = [{ id: 1, name: 'Snowcrest' }, { id: 2, name: 'Zip Jacket' }]
const history = {
  1: [
    { id: 5, entity_id: 101, field_name: 'uom', action: 'updated', old_value: null, new_value: 'EACH', username: 'andy', changed_at: '2026-12-01T10:00:00' },
  ],
  2: [
    { id: 9, entity_id: 201, field_name: 'sourcing_status', action: 'updated', old_value: 'awaiting', new_value: 'in stock', username: 'emi', changed_at: '2026-12-02T09:00:00' },
    { id: 8, entity_id: 999, field_name: 'supplier', action: 'deleted', old_value: 'RIRI', new_value: null, username: null, changed_at: '2026-11-30T09:00:00' },
  ],
}
const lines = { 1: [{ id: 101, name: 'Snap' }], 2: [{ id: 201, name: 'Zipper' }] }

function mockApi() {
  api.mockImplementation(async (path) => {
    if (path === '/projects') return { projects }
    const m = /^\/projects\/(\d+)(\/history)?$/.exec(path)
    if (m?.[2]) return { history: history[m[1]] }
    return { project: { id: Number(m[1]) }, colorways: [{ id: 'c', name: 'Black', materials: lines[m[1]] }] }
  })
}

const renderPage = () => render(<MemoryRouter><RecentActivity /></MemoryRouter>)
const rows = () => within(screen.getByRole('region', { name: 'Recent changes' })).getAllByRole('row').slice(1)

test('shows the latest changes from every project, newest first', async () => {
  mockApi()
  renderPage()
  await screen.findByRole('region', { name: 'Recent changes' })

  expect(rows().map((r) => within(r).getAllByRole('cell')[1].textContent)).toEqual(['Zip Jacket', 'Snowcrest', 'Zip Jacket'])
  const newest = rows()[0]
  expect(newest).toHaveTextContent('emi')
  expect(newest).toHaveTextContent('Sourcing status')
  expect(newest).toHaveTextContent('awaiting')
  expect(newest).toHaveTextContent('in stock')
  expect(within(newest).getByRole('link', { name: 'Zip Jacket' })).toHaveAttribute('href', '/projects/2/activity')
  expect(within(newest).getByRole('link', { name: 'Zipper' })).toHaveAttribute('href', '/projects/2/parts/201')
  // A line that no longer exists, by a user the server didn't name
  expect(rows()[2]).toHaveTextContent('Removed line')
  expect(rows()[2]).toHaveTextContent('Unknown user')
  expect(screen.getByText('3 changes')).toBeInTheDocument()
})

test('can be narrowed to one project, with a link to its full log', async () => {
  mockApi()
  renderPage()
  await screen.findByRole('region', { name: 'Recent changes' })

  await userEvent.selectOptions(screen.getByLabelText('Project'), 'Snowcrest')
  await waitFor(() => expect(rows()).toHaveLength(1))
  expect(rows()[0]).toHaveTextContent('Snap')
  expect(screen.getByRole('link', { name: 'Open full log for this project' })).toHaveAttribute('href', '/projects/1/activity')
})

test('says so when nothing has changed yet', async () => {
  api.mockImplementation(async (path) => {
    if (path === '/projects') return { projects }
    if (path.endsWith('/history')) return { history: [] }
    return { project: {}, colorways: [] }
  })
  renderPage()
  expect(await screen.findByRole('heading', { name: 'No changes yet' })).toBeInTheDocument()
})

test('still shows the other projects if one fails to load', async () => {
  mockApi()
  const backend = api.getMockImplementation()
  api.mockImplementation(async (path) => {
    if (path === '/projects/1/history') throw new Error('Server error')
    return backend(path)
  })
  renderPage()

  expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load activity for one project. The rest are shown.")
  expect(rows()).toHaveLength(2)
})

test('follow-up changes read as follow-ups, and empty changes are left out', async () => {
  api.mockImplementation(async (path) => {
    if (path === '/projects') return { projects: [projects[0]] }
    if (path.endsWith('/history')) {
      return { history: [
        { id: 2, entity_type: 'follow_up', entity_id: 9, field_name: 'reply', action: 'created', old_value: null, new_value: null, username: 'emi', changed_at: '2026-12-02T09:00:00' },
        { id: 1, entity_type: 'follow_up', entity_id: 9, field_name: 'asked_to', action: 'created', old_value: null, new_value: 'Mia Chen (YKK)', username: 'emi', changed_at: '2026-12-02T09:00:00' },
      ] }
    }
    return { project: {}, colorways: [] }
  })
  renderPage()
  await screen.findByRole('region', { name: 'Recent changes' })

  expect(rows()).toHaveLength(1)
  expect(rows()[0]).toHaveTextContent('Follow-up')
  expect(rows()[0]).toHaveTextContent('Who was asked')
  expect(rows()[0]).not.toHaveTextContent('Removed line')
})
