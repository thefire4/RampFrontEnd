import { expect, test } from 'vitest'
import { isReminderDue, reminderDay, reminderToApi, serverTime } from './followUps.js'

// RAMP-172: the API sends follow-up times in UTC without an offset (RAMP-171)
test('server times without an offset are read as UTC', () => {
  expect(serverTime('2026-12-05T14:00:00')).toEqual(new Date(Date.UTC(2026, 11, 5, 14)))
  expect(serverTime('2026-12-05 14:00:00')).toEqual(new Date(Date.UTC(2026, 11, 5, 14)))
  expect(serverTime('2026-12-05T14:00:00Z')).toEqual(new Date(Date.UTC(2026, 11, 5, 14)))
  expect(serverTime('2026-12-05T09:00:00-05:00')).toEqual(new Date(Date.UTC(2026, 11, 5, 14)))
  expect(serverTime(null)).toBeNull()
  expect(serverTime('soon')).toBeNull()
})

test('a reminder day is sent as 9:00 that morning, local time, in the format the API accepts', () => {
  const sent = reminderToApi('2026-12-05')
  // YYYY-MM-DDTHH:MM:SSZ, no milliseconds (the API rejects them)
  expect(sent).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
  expect(new Date(sent)).toEqual(new Date(2026, 11, 5, 9))
  // and it reads back as the same day
  expect(reminderDay(sent.replace('Z', ''))).toBe('2026-12-05')
  expect(reminderToApi('')).toBeNull()
  expect(reminderToApi(null)).toBeNull()
  expect(reminderDay(null)).toBe('')
})

test('a reminder is due once its time has come, until there is a reply', () => {
  const now = new Date(Date.UTC(2026, 11, 5, 15))
  const waiting = { reply: null, remind_at: '2026-12-05T14:00:00' }
  expect(isReminderDue(waiting, now)).toBe(true)
  expect(isReminderDue({ ...waiting, remind_at: '2026-12-05T16:00:00' }, now)).toBe(false)
  expect(isReminderDue({ ...waiting, reply: 'Sent today' }, now)).toBe(false)
  expect(isReminderDue({ reply: null, remind_at: null }, now)).toBe(false)
})
