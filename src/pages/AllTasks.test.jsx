import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api } from '../api.js'
import { AuthContext } from '../auth/authContext.js'
import AllTasks from './AllTasks.jsx'

vi.mock('../api.js', () => ({ api: vi.fn() }))
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 2, 12)) })
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks() })

// RAMP-169: the sidebar's Tasks page lists open tasks from every project
const projects = [{ id: 1, name: 'Snowcrest' }, { id: 2, name: 'Zip Jacket' }]
const detail = (id, lines) => ({ project: { id }, colorways: [{ id: `c${id}`, name: 'Black', materials: lines }] })
const tasksFor = {
  1: [
    { id: 10, project_id: 1, bom_line_id: 101, missing_fields: ['uom'], owner_id: 2, owner: 'andy', status: 'open', due_date: '2026-11-20' },
    { id: 11, project_id: 1, bom_line_id: 102, missing_fields: [], owner_id: null, owner: null, status: 'done', due_date: null },
  ],
  2: [
    { id: 20, project_id: 2, bom_line_id: 201, missing_fields: ['supplier'], owner_id: null, owner: null, status: 'in progress', due_date: '2026-12-20' },
  ],
}
const lines = {
  1: [{ id: 101, name: 'Snap', material: 'Brass' }, { id: 102, name: 'Shell', material: 'Wool' }],
  2: [{ id: 201, name: 'Zipper', material: 'Metal' }],
}

function mockApi(onPatch) {
  api.mockImplementation(async (path, options) => {
    if (options?.method === 'PATCH') return onPatch(path, options)
    if (path === '/projects') return { projects }
    const m = /^\/projects\/(\d+)(\/tasks)?$/.exec(path)
    if (m?.[2]) return { tasks: tasksFor[m[1]] }
    if (m) return detail(Number(m[1]), lines[m[1]])
    return {}
  })
}

function renderPage(user = { id: 2, username: 'andy' }) {
  render(
    <AuthContext.Provider value={{ user, isAdmin: false }}>
      <MemoryRouter><AllTasks /></MemoryRouter>
    </AuthContext.Provider>
  )
}

const rows = () => within(screen.getByRole('region', { name: 'Tasks' })).getAllByRole('row').slice(1)

test('lists open tasks from every project, with the project and BOM line', async () => {
  mockApi()
  renderPage()

  const panel = await screen.findByRole('region', { name: 'Tasks' })
  expect(rows()).toHaveLength(2)
  // The done task isn't listed
  expect(within(panel).queryByText(/Shell/)).not.toBeInTheDocument()
  expect(within(panel).getByRole('link', { name: 'Snowcrest' })).toHaveAttribute('href', '/projects/1')
  expect(within(panel).getByRole('link', { name: 'Zipper · Metal' })).toHaveAttribute('href', '/projects/2/parts/201')
  expect(within(panel).getByRole('link', { name: 'Snap · Brass' }).closest('tr')).toHaveTextContent('Overdue')
  expect(panel).toHaveTextContent('Open tasks from 2 projects')
})

test('Mine only and Overdue only narrow the list', async () => {
  mockApi()
  renderPage()
  await screen.findByRole('region', { name: 'Tasks' })

  await userEvent.click(screen.getByRole('button', { name: 'Mine only' }))
  await waitFor(() => expect(rows()).toHaveLength(1))
  expect(rows()[0]).toHaveTextContent('Snap')

  await userEvent.click(screen.getByRole('button', { name: 'Mine only' }))
  await userEvent.click(screen.getByRole('button', { name: 'Overdue only · 1' }))
  await waitFor(() => expect(rows()).toHaveLength(1))
  expect(rows()[0]).toHaveTextContent('Snap')
})

test('tasks can be updated from here', async () => {
  mockApi((path, options) => ({ task: { ...tasksFor[2][0], ...options.body } }))
  renderPage()
  await screen.findByRole('region', { name: 'Tasks' })

  await userEvent.selectOptions(screen.getByLabelText('Status for Zipper'), 'Done')
  expect(api).toHaveBeenCalledWith('/tasks/20', { method: 'PATCH', body: { status: 'done' } })
  // Stays on the list until the page is reloaded, so it doesn't vanish under the cursor
  await waitFor(() => expect(screen.getByLabelText('Status for Zipper')).toHaveValue('done'))
})

test('says so when there is nothing open', async () => {
  api.mockImplementation(async (path) => {
    if (path === '/projects') return { projects }
    if (path.endsWith('/tasks')) return { tasks: [] }
    return detail(1, [])
  })
  renderPage()
  expect(await screen.findByText('No tasks. Every BOM line has its required details.')).toBeInTheDocument()
})

test('says tasks are not available on a server without them', async () => {
  api.mockImplementation(async (path) => {
    if (path === '/projects') return { projects }
    throw Object.assign(new Error('Not found.'), { status: 404 })
  })
  renderPage()
  expect(await screen.findByRole('heading', { name: "Tasks aren't available yet" })).toBeInTheDocument()
})

// RAMP-172: follow-ups under their tasks, and logging one from here
test('each task shows its follow-ups, and Waiting for reply narrows the list', async () => {
  const followUps = {
    1: [{ id: 7, project_id: 1, task_id: 10, asked_to: 'Mia Chen (YKK)', question: 'Snap (Black): unit?', reply: null, created_at: '2026-12-01T10:00:00' }],
    2: [{ id: 8, project_id: 2, task_id: 20, asked_to: 'Andy (BTU)', question: 'Zipper (Black): supplier?', reply: 'RIRI', created_at: '2026-12-01T09:00:00' }],
  }
  mockApi()
  const backend = api.getMockImplementation()
  api.mockImplementation(async (path, options) => {
    const m = /^\/projects\/(\d+)\/follow-ups$/.exec(path)
    return m ? { follow_ups: followUps[m[1]] } : backend(path, options)
  })
  renderPage()
  await screen.findByRole('region', { name: 'Tasks' })

  const toggle = screen.getByRole('button', { name: 'Follow-ups for Snap: 1, 1 waiting for a reply' })
  await userEvent.click(toggle)
  expect(screen.getByRole('list', { name: 'Follow-ups for task 10' })).toHaveTextContent('Asked Mia Chen (YKK)')

  await userEvent.click(screen.getByRole('button', { name: 'Waiting for reply · 1' }))
  await waitFor(() => expect(rows().filter((r) => !r.classList.contains('task-follow-ups-row'))).toHaveLength(1))
  expect(rows()[0]).toHaveTextContent('Snap')
})

test("Log follow-up opens the task's project with the form ready", async () => {
  api.mockImplementation(async (path) => {
    if (path === '/projects') return { projects: [projects[0]] }
    if (path.endsWith('/follow-ups')) return { follow_ups: [] }
    if (path.endsWith('/tasks')) return { tasks: tasksFor[1] }
    return detail(1, lines[1])
  })
  render(
    <AuthContext.Provider value={{ user: { id: 2, username: 'andy' }, isAdmin: false }}>
      <MemoryRouter initialEntries={['/tasks']}>
        <Routes>
          <Route path="/tasks" element={<AllTasks />} />
          <Route path="/projects/:projectId" element={<ProjectStub />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  )

  await userEvent.click(await screen.findByRole('button', { name: 'Log follow-up for Snap' }))
  expect(await screen.findByText('Project 1, follow-up for task 10')).toBeInTheDocument()
})

function ProjectStub() {
  const { projectId } = useParams()
  const { state } = useLocation()
  return <p>Project {projectId}, follow-up for task {state?.followUpForTask}</p>
}

test('a task whose follow-up reminder has come says so, and Reminder due narrows the list', async () => {
  // Now is Dec 2, 2026 at noon
  const followUps = {
    1: [{ id: 7, project_id: 1, task_id: 10, asked_to: 'Mia Chen (YKK)', question: 'Snap (Black): unit?', reply: null, remind_at: '2026-12-01T14:00:00', created_at: '2026-11-28T10:00:00' }],
    2: [{ id: 8, project_id: 2, task_id: 20, asked_to: 'Andy (BTU)', question: 'Zipper (Black): supplier?', reply: null, remind_at: '2026-12-09T14:00:00', created_at: '2026-12-01T09:00:00' }],
  }
  mockApi()
  const backend = api.getMockImplementation()
  api.mockImplementation(async (path, options) => {
    const m = /^\/projects\/(\d+)\/follow-ups$/.exec(path)
    return m ? { follow_ups: followUps[m[1]] } : backend(path, options)
  })
  renderPage()
  await screen.findByRole('region', { name: 'Tasks' })

  expect(screen.getByRole('button', { name: 'Follow-ups for Snap: 1, 1 waiting for a reply, 1 reminder due' })).toHaveTextContent('reminder due')
  expect(screen.getByRole('button', { name: 'Follow-ups for Zipper: 1, 1 waiting for a reply' })).toHaveTextContent('1 waiting')

  await userEvent.click(screen.getByRole('button', { name: 'Reminder due · 1' }))
  await waitFor(() => expect(rows()).toHaveLength(1))
  expect(rows()[0]).toHaveTextContent('Snap')
})
