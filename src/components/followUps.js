import { useEffect, useState } from 'react'
import { api } from '../api.js'

// Follow-ups (RAMP-172), using Enmanuel's API from RAMP-171:
//   GET/POST /api/projects/:id/follow-ups   { asked_to, question, reply?, task_id?, remind_at? }   (newest first)
//   PATCH    /api/follow-ups/:id           { asked_to?, question?, reply?, task_id?, remind_at? }
//   GET      /api/customers                 (customers with one contact each, like vendors)
// task_id links a follow-up to a task of the same project. remind_at is a date and time in UTC; the
// API sends it, and created_at, without an offset ("2026-12-05T14:00:00"), so they are read as UTC.
// There's no contact id, so the contact is saved as text ("Mia Chen (YKK)") and a question logged
// from a task starts with the BOM line's name ("Snap (BLACK): ...").

// How a vendor's or customer's contact is written in asked_to, e.g. "Mia Chen (YKK)"
export function contactLabel(org) {
  const person = org.contact_name?.trim()
  return person ? `${person} (${org.name})` : org.name
}

// Suggestions for "Who was asked": every vendor and customer contact
export function contactSuggestions(vendors = [], customers = []) {
  return [...new Set([...vendors, ...customers].map(contactLabel))].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

// "Snap (BLACK)": how a question logged from a task names its BOM line
export function lineLabel(line) {
  if (!line) return ''
  return line.colorway ? `${line.name} (${line.colorway})` : line.name
}

export function isReplied(followUp) {
  return typeof followUp.reply === 'string' && followUp.reply.trim() !== ''
}

// Was this follow-up sent to that vendor or customer? (asked_to is free text)
export function sentTo(followUp, org) {
  const asked = (followUp.asked_to || '').toLowerCase()
  const name = (org.name || '').toLowerCase()
  const person = (org.contact_name || '').toLowerCase()
  return Boolean(name) && (asked === name || asked.endsWith(`(${name})`) || (Boolean(person) && asked === person))
}

// Follow-ups linked to tasks (asked of Enmanuel: an optional task_id on follow-ups). True once the
// API sends task_id, so per-task history only shows when it can be right.
export function linksTasks(followUps) {
  return followUps.some((f) => 'task_id' in f)
}

export function followUpsForTask(followUps, taskId) {
  return followUps.filter((f) => f.task_id === taskId)
}

// A server date and time: with an offset as given, without one as UTC (see above). Null if unreadable.
export function serverTime(value) {
  if (!value) return null
  const text = String(value).trim().replace(' ', 'T')
  const date = new Date(/(Z|[+-]\d{2}:\d{2})$/i.test(text) ? text : `${text}Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

// Reminders are picked as a day; they're set for 9:00 that morning, local time.
const REMINDER_HOUR = 9

// "2026-12-05" from the date picker -> "2026-12-05T14:00:00Z" for the API (9:00 in New York); '' -> null
export function reminderToApi(day) {
  if (!day) return null
  const [y, m, d] = day.split('-').map(Number)
  const local = new Date(y, m - 1, d, REMINDER_HOUR)
  if (Number.isNaN(local.getTime())) return null
  return `${local.toISOString().slice(0, 19)}Z`
}

// The API's remind_at -> "2026-12-05" for the date picker, in local time
export function reminderDay(value) {
  const date = serverTime(value)
  if (!date) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// Still waiting for a reply and the reminder time has come
export function isReminderDue(followUp, now = new Date()) {
  const date = serverTime(followUp.remind_at)
  return Boolean(date) && !isReplied(followUp) && date <= now
}

// Saves a follow-up. A server without task links or reminders rejects those fields
// ("cannot be edited"); then it is saved on the project without them.
export async function createFollowUp(projectId, body) {
  const path = `/projects/${encodeURIComponent(projectId)}/follow-ups`
  try {
    return (await api(path, { method: 'POST', body })).follow_up
  } catch (err) {
    const extras = body.task_id !== undefined || body.remind_at !== undefined
    if (!extras || err.status !== 400 || !/cannot be edited/i.test(err.message)) throw err
    const rest = { ...body }
    delete rest.task_id
    delete rest.remind_at
    return (await api(path, { method: 'POST', body: rest })).follow_up
  }
}

// A project's follow-ups. `available` is false when the server has no follow-ups API yet (404).
export function useFollowUps(projectId) {
  const [state, setState] = useState({ projectId: null, followUps: [], available: true, error: null })

  useEffect(() => {
    let cancelled = false
    api(`/projects/${encodeURIComponent(projectId)}/follow-ups`)
      .then((data) => { if (!cancelled) setState({ projectId, followUps: data.follow_ups ?? [], available: true, error: null }) })
      .catch((err) => {
        if (cancelled) return
        if (err.status === 404) setState({ projectId, followUps: [], available: false, error: null })
        else setState({ projectId, followUps: [], available: true, error: err })
      })
    return () => { cancelled = true }
  }, [projectId])

  // Newest first, like the API
  const add = (followUp) => setState((prev) => ({ ...prev, followUps: [followUp, ...prev.followUps] }))
  const replace = (followUp) => setState((prev) => ({
    ...prev, followUps: prev.followUps.map((f) => (f.id === followUp.id ? followUp : f)),
  }))
  return { ...state, loading: state.projectId !== projectId, add, replace }
}

// Customers, for contact suggestions; none when the server doesn't have them yet
export function useCustomers() {
  const [customers, setCustomers] = useState([])
  useEffect(() => {
    let cancelled = false
    api('/customers')
      .then((data) => { if (!cancelled) setCustomers(data.customers ?? []) })
      .catch(() => { if (!cancelled) setCustomers([]) })
    return () => { cancelled = true }
  }, [])
  return customers
}
