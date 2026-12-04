import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'
import { api } from '../api.js'
import ProjectPage from './ProjectPage.jsx'
import { reminderToApi } from '../components/followUps.js'

vi.mock('../api.js', () => ({ api: vi.fn() }))
afterEach(() => vi.clearAllMocks())

// RAMP-172: log follow-ups, record replies and see the history (API from RAMP-171)
const full = {
  supplier: 'YKK', supplier_contact: 'Ana', color: 'Black', location: 'CF', material_size: '5"', material: 'Zip',
  quantity: 1, uom: 'pc',
}
const zipper = { ...full, id: 2, name: 'Zipper', supplier: '', vendor_id: 1 }
const shell = { ...full, id: 1, name: 'Shell' }
const projectData = {
  project: { id: 7, name: 'Zip Jacket', stage: 'in progress' },
  colorways: [{ id: 'c1', name: 'Black', materials: [shell, zipper] }],
  files: [],
}
const ykk = { id: 1, name: 'YKK', contact_name: 'Mia Chen', email: 'mia@ykk.example', phone: null }
const older = { id: 1, project_id: 7, asked_to: 'Andy (BTU)', question: 'Shell (Black): Which lining?', reply: 'Cotton', created_at: '2026-11-30T10:00:00', updated_at: '2026-11-30T12:00:00' }
const newer = { id: 2, project_id: 7, asked_to: 'Mia Chen (YKK)', question: 'Zipper (Black): Can you send the supplier?', reply: null, created_at: '2026-12-01T09:00:00', updated_at: '2026-12-01T09:00:00' }
const zipperTask = { id: 20, project_id: 7, bom_line_id: 2, missing_fields: ['supplier'], owner_id: null, owner: null, status: 'open', due_date: null }

function mockApi({ followUps = [newer, older], onPost, onPatch } = {}) {
  api.mockImplementation(async (path, options) => {
    if (options?.method === 'POST') return onPost(path, options)
    if (options?.method === 'PATCH') return onPatch(path, options)
    if (path === '/projects/7/follow-ups') {
      if (followUps === null) throw Object.assign(new Error('Not found.'), { status: 404 })
      return { follow_ups: followUps }
    }
    if (path === '/projects/7/tasks') return { tasks: [zipperTask] }
    if (path === '/vendors') return { vendors: [ykk] }
    if (path === '/customers') return { customers: [{ id: 5, name: 'Duckworth', contact_name: 'Sam Lee' }] }
    return projectData
  })
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/projects/7']}>
      <Routes><Route path="/projects/:projectId" element={<ProjectPage />} /></Routes>
    </MemoryRouter>
  )
}

async function openFollowUps() {
  await userEvent.click(await screen.findByRole('tab', { name: 'Follow-ups (1 waiting)' }))
  return screen.getByRole('region', { name: 'Follow-ups' })
}

test('shows every follow-up, newest first, with who was asked, the status and any reply', async () => {
  mockApi()
  renderPage()
  const panel = await openFollowUps()

  const items = within(panel).getAllByRole('listitem')
  expect(items[0]).toHaveTextContent('Waiting for reply')
  expect(items[0]).toHaveTextContent('Asked Mia Chen (YKK)')
  expect(items[0]).toHaveTextContent('Zipper (Black): Can you send the supplier?')
  expect(items[1]).toHaveTextContent('Replied')
  expect(items[1]).toHaveTextContent('Cotton')
})

test('follow-ups can be filtered by whether they have a reply', async () => {
  mockApi()
  renderPage()
  const panel = await openFollowUps()

  await userEvent.click(within(panel).getByRole('button', { name: 'Replied · 1' }))
  expect(within(panel).getAllByRole('listitem')).toHaveLength(1)
  expect(within(panel).getByRole('listitem')).toHaveTextContent('Andy (BTU)')
  await userEvent.click(within(panel).getByRole('button', { name: 'Waiting for reply · 1' }))
  expect(within(panel).getByRole('listitem')).toHaveTextContent('Mia Chen (YKK)')
})

test('a follow-up can be logged, with vendor and customer contacts suggested', async () => {
  const created = { ...newer, id: 3, asked_to: 'Sam Lee (Duckworth)', question: 'Which care label?', created_at: '2026-12-02T09:00:00' }
  mockApi({ onPost: () => ({ follow_up: created }) })
  renderPage()
  const panel = await openFollowUps()

  await userEvent.click(within(panel).getByRole('button', { name: 'Log follow-up' }))
  const form = within(panel).getByRole('form', { name: 'Log a follow-up' })
  const who = within(form).getByLabelText(/Who was asked/)
  expect([...document.getElementById(who.getAttribute('list')).options].map((o) => o.value)).toEqual(['Mia Chen (YKK)', 'Sam Lee (Duckworth)'])

  await userEvent.type(who, 'Sam Lee (Duckworth)')
  await userEvent.type(within(form).getByLabelText(/What was asked/), 'Which care label?')
  await userEvent.click(within(form).getByRole('button', { name: 'Log follow-up' }))

  expect(api).toHaveBeenCalledWith('/projects/7/follow-ups', {
    method: 'POST', body: { asked_to: 'Sam Lee (Duckworth)', question: 'Which care label?' },
  })
  expect(within(panel).getAllByRole('listitem')[0]).toHaveTextContent('Which care label?')
  expect(screen.getByRole('tab', { name: 'Follow-ups (2 waiting)' })).toBeInTheDocument()
})

test('who was asked and what are required', async () => {
  mockApi()
  renderPage()
  const panel = await openFollowUps()

  await userEvent.click(within(panel).getByRole('button', { name: 'Log follow-up' }))
  const form = within(panel).getByRole('form', { name: 'Log a follow-up' })
  await userEvent.click(within(form).getByRole('button', { name: 'Log follow-up' }))

  expect(within(form).getByLabelText(/Who was asked/)).toHaveAccessibleDescription('Who was asked is required.')
  expect(api).not.toHaveBeenCalledWith('/projects/7/follow-ups', expect.objectContaining({ method: 'POST' }))
})

test("an open task's Log follow-up asks the line's vendor contact for what's missing", async () => {
  mockApi({ onPost: (path, options) => ({ follow_up: { ...newer, id: 4, ...options.body, created_at: '2026-12-02T10:00:00' } }) })
  renderPage()

  await userEvent.click(await screen.findByRole('tab', { name: 'Tasks (1 open)' }))
  await userEvent.click(screen.getByRole('button', { name: 'Log follow-up for Zipper' }))

  const form = screen.getByRole('form', { name: 'Log a follow-up' })
  expect(screen.getByRole('tab', { name: /Follow-ups/ })).toHaveAttribute('aria-selected', 'true')
  expect(within(form).getByLabelText(/Who was asked/)).toHaveValue('Mia Chen (YKK)')
  expect(within(form).getByLabelText(/What was asked/)).toHaveValue('Zipper (Black): Can you send the supplier?')

  // Sent as prefilled, even though nothing was typed, and linked to the task
  await userEvent.click(within(form).getByRole('button', { name: 'Log follow-up' }))
  expect(api).toHaveBeenCalledWith('/projects/7/follow-ups', {
    method: 'POST', body: { asked_to: 'Mia Chen (YKK)', question: 'Zipper (Black): Can you send the supplier?', task_id: 20 },
  })
})

test('a server without task links still saves the follow-up, on the project', async () => {
  mockApi({
    onPost: (path, options) => {
      if ('task_id' in options.body) throw Object.assign(new Error('One or more follow-up fields cannot be edited.'), { status: 400 })
      return { follow_up: { ...newer, id: 5, ...options.body, created_at: '2026-12-02T10:00:00' } }
    },
  })
  renderPage()

  await userEvent.click(await screen.findByRole('tab', { name: 'Tasks (1 open)' }))
  await userEvent.click(screen.getByRole('button', { name: 'Log follow-up for Zipper' }))
  await userEvent.click(within(screen.getByRole('form', { name: 'Log a follow-up' })).getByRole('button', { name: 'Log follow-up' }))

  expect(api).toHaveBeenLastCalledWith('/projects/7/follow-ups', {
    method: 'POST', body: { asked_to: 'Mia Chen (YKK)', question: 'Zipper (Black): Can you send the supplier?' },
  })
  await waitFor(() => expect(screen.getByRole('tab', { name: 'Follow-ups (2 waiting)' })).toBeInTheDocument())
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('with task links, each task shows its own follow-ups under it', async () => {
  const linked = [{ ...newer, task_id: 20 }, { ...older, task_id: null }]
  mockApi({ followUps: linked })
  renderPage()

  await userEvent.click(await screen.findByRole('tab', { name: 'Tasks (1 open)' }))
  const toggle = screen.getByRole('button', { name: 'Follow-ups for Zipper: 1, 1 waiting for a reply' })
  expect(toggle).toHaveTextContent('Follow-ups · 1 (1 waiting)')
  await userEvent.click(toggle)

  const history = screen.getByRole('list', { name: 'Follow-ups for task 20' })
  expect(within(history).getAllByRole('listitem')).toHaveLength(1)
  expect(history).toHaveTextContent('Asked Mia Chen (YKK)')
  // The project-level one (not linked to this task) isn't under it
  expect(history).not.toHaveTextContent('Andy (BTU)')
})

test('without task links, tasks have no follow-up history toggle', async () => {
  mockApi()
  renderPage()
  await userEvent.click(await screen.findByRole('tab', { name: 'Tasks (1 open)' }))
  expect(screen.queryByRole('button', { name: /^Follow-ups for/ })).not.toBeInTheDocument()
})

test('a reply is recorded, and the BOM line can be updated from it', async () => {
  mockApi({ onPatch: (path, options) => ({ follow_up: { ...newer, ...options.body } }) })
  renderPage()
  const panel = await openFollowUps()

  const item = within(panel).getAllByRole('listitem')[0]
  await userEvent.click(within(item).getByRole('button', { name: 'Record reply' }))
  await userEvent.type(within(item).getByLabelText(/Their reply/), 'Supplier is RIRI, tracking 1Z999')
  await userEvent.click(within(item).getByRole('button', { name: 'Save reply' }))

  expect(api).toHaveBeenCalledWith('/follow-ups/2', { method: 'PATCH', body: { reply: 'Supplier is RIRI, tracking 1Z999' } })
  await waitFor(() => expect(within(panel).getAllByRole('listitem')[0]).toHaveTextContent('Replied'))
  expect(screen.getByRole('tab', { name: 'Follow-ups (0 waiting)' })).toBeInTheDocument()

  await userEvent.click(within(panel).getByRole('button', { name: 'Update the BOM line from this reply' }))
  expect(screen.getByRole('tab', { name: /^BOM/ })).toHaveAttribute('aria-selected', 'true')
})

test('without a follow-ups API there is no tab and no button on tasks', async () => {
  mockApi({ followUps: null })
  renderPage()

  await userEvent.click(await screen.findByRole('tab', { name: 'Tasks (1 open)' }))
  expect(screen.queryByRole('tab', { name: /Follow-ups/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Log follow-up/ })).not.toBeInTheDocument()
})

test('arriving from the Tasks & follow-ups page opens the form for that task', async () => {
  mockApi()
  render(
    <MemoryRouter initialEntries={[{ pathname: '/projects/7', state: { followUpForTask: 20 } }]}>
      <Routes><Route path="/projects/:projectId" element={<ProjectPage />} /></Routes>
    </MemoryRouter>
  )

  const form = await screen.findByRole('form', { name: 'Log a follow-up' })
  expect(screen.getByRole('tab', { name: /Follow-ups/ })).toHaveAttribute('aria-selected', 'true')
  expect(within(form).getByLabelText(/Who was asked/)).toHaveValue('Mia Chen (YKK)')
  expect(within(form).getByLabelText(/What was asked/)).toHaveValue('Zipper (Black): Can you send the supplier?')
})

test('a follow-up can be logged with a reminder date', async () => {
  mockApi({ onPost: (path, options) => ({ follow_up: { ...newer, id: 5, ...options.body, created_at: '2026-12-02T10:00:00' } }) })
  renderPage()
  const panel = await openFollowUps()

  await userEvent.click(within(panel).getByRole('button', { name: 'Log follow-up' }))
  const form = within(panel).getByRole('form', { name: 'Log a follow-up' })
  await userEvent.type(within(form).getByLabelText(/Who was asked/), 'Mia Chen (YKK)')
  await userEvent.type(within(form).getByLabelText(/What was asked/), 'Zipper tape color?')
  await userEvent.type(within(form).getByLabelText('Remind me on'), '2099-12-05')
  await userEvent.click(within(form).getByRole('button', { name: 'Log follow-up' }))

  // 9:00 that morning, sent in UTC
  expect(api).toHaveBeenCalledWith('/projects/7/follow-ups', {
    method: 'POST', body: { asked_to: 'Mia Chen (YKK)', question: 'Zipper tape color?', remind_at: reminderToApi('2099-12-05') },
  })
})

test('a waiting follow-up shows its reminder, says when it is due, and the reminder can be changed', async () => {
  const due = { ...newer, remind_at: '2026-11-30T14:00:00' }
  const later = { ...newer, id: 3, asked_to: 'Sam Lee (Duckworth)', remind_at: '2099-01-10T14:00:00' }
  const answered = { ...older, remind_at: '2026-11-29T14:00:00' }
  mockApi({
    followUps: [later, due, answered],
    onPatch: (path, options) => ({ follow_up: { ...due, ...options.body } }),
  })
  renderPage()
  await userEvent.click(await screen.findByRole('tab', { name: 'Follow-ups (2 waiting)' }))
  const items = within(screen.getByRole('region', { name: 'Follow-ups' })).getAllByRole('listitem')

  expect(items[0]).toHaveTextContent(/Reminder .*Jan/)
  expect(items[0]).not.toHaveTextContent('Reminder due')
  expect(items[1]).toHaveTextContent('Reminder due')
  // A reply ends the reminder
  expect(items[2]).not.toHaveTextContent('Reminder')

  await userEvent.click(within(items[1]).getByRole('button', { name: 'Change reminder' }))
  const form = within(items[1]).getByRole('form', { name: 'Reminder for the follow-up to Mia Chen (YKK)' })
  const day = within(form).getByLabelText('Remind me on')
  await userEvent.clear(day)
  await userEvent.type(day, '2099-12-08')
  await userEvent.click(within(form).getByRole('button', { name: 'Save reminder' }))

  expect(api).toHaveBeenCalledWith('/follow-ups/2', { method: 'PATCH', body: { remind_at: reminderToApi('2099-12-08') } })
  await waitFor(() => expect(items[1]).not.toHaveTextContent('Reminder due'))
})
