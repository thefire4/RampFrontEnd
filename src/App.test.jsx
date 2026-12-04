import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { api } from './api.js'
import AuthProvider from './auth/AuthProvider.jsx'
import App from './App.jsx'

vi.mock('./api.js', () => ({ api: vi.fn(), setUnauthorizedHandler: vi.fn() }))

const employee = { id: 1, username: 'andy', role: 'user' }
const admin = { id: 2, username: 'boss', role: 'admin' }

// Fake backend: /login starts a session, /me reports it
function fakeBackend(startingUser = null) {
  let session = startingUser
  api.mockImplementation(async (path) => {
    if (path === '/me') {
      if (!session) throw Object.assign(new Error('Unauthorized'), { status: 401 })
      return session
    }
    if (path === '/login') { session = employee; return {} }
    if (path === '/projects') return { projects: [] }
    if (path === '/users') return { users: [session] }
    return {}
  })
}

function renderAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider><App /></AuthProvider>
    </MemoryRouter>
  )
}

afterEach(() => vi.clearAllMocks())

test('logged-out user is sent to login, signs in, lands on projects', async () => {
  fakeBackend(null)
  renderAt('/projects')

  await userEvent.type(await screen.findByLabelText('Username'), 'andy')
  await userEvent.type(screen.getByLabelText('Password'), 'secret123')
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

  expect(await screen.findByRole('heading', { name: 'Projects' })).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith('/login', { method: 'POST', body: { username: 'andy', password: 'secret123' } })
})

test('employee does not see Users nav and is bounced from /users', async () => {
  fakeBackend(employee)
  renderAt('/users')

  expect(await screen.findByRole('heading', { name: 'Projects' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument()
})

test('admin can open Users page', async () => {
  fakeBackend(admin)
  renderAt('/users')

  expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument()
})
// RAMP-169: no page shows "Coming in a later sprint" any more
test.each(['/tasks', '/activity', '/shipments', '/inventory', '/no-such-page'])('%s is a real page, not a placeholder', async (path) => {
  fakeBackend(employee)
  renderAt(path)

  expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
  expect(screen.queryByText(/coming in a later sprint/i)).not.toBeInTheDocument()
  expect(screen.queryByText(/not built yet/i)).not.toBeInTheDocument()
})

test('Shipments and Inventory are labelled as planned', async () => {
  fakeBackend(employee)
  renderAt('/shipments')

  const nav = await screen.findByRole('navigation', { name: 'Main' })
  expect(within(nav).getByRole('link', { name: /Shipments/ })).toHaveTextContent('ShipmentsPlanned')
  expect(within(nav).getByRole('link', { name: /Inventory/ })).toHaveTextContent('InventoryPlanned')
  expect(within(nav).getByRole('link', { name: 'Projects' })).not.toHaveTextContent('Planned')
  expect(screen.getByRole('heading', { level: 1, name: 'Shipments' })).toBeInTheDocument()
  expect(screen.getByText('Planned', { selector: '.badge' })).toBeInTheDocument()
})

test('an unknown address says the page was not found, with a way back', async () => {
  fakeBackend(employee)
  renderAt('/projects/7/nonsense')

  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  expect(screen.getByText('/projects/7/nonsense')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Go to projects' })).toHaveAttribute('href', '/projects')
})

test('the header search opens the projects list filtered by what was typed', async () => {
  fakeBackend(employee)
  const projects = [
    { id: 1, name: 'Zip Jacket', stage: 'in progress', total_bom_lines: 1, missing_bom_items: 0 },
    { id: 2, name: 'Shirt Jac', stage: 'in progress', total_bom_lines: 1, missing_bom_items: 0 },
  ]
  const backend = api.getMockImplementation()
  api.mockImplementation(async (path, options) => (path === '/projects' ? { projects } : backend(path, options)))
  renderAt('/vendors')

  const search = await screen.findByRole('searchbox', { name: 'Search projects' })
  await userEvent.type(search, 'zip jacket{Enter}')

  // The projects list reads ?q= into its own search box and filters by it
  expect(await screen.findByLabelText('Search')).toHaveValue('zip jacket')
  expect(screen.getByRole('link', { name: 'Zip Jacket' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Shirt Jac' })).not.toBeInTheDocument()
})
