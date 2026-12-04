import { useState } from 'react'
import { api } from '../api.js'
import EditForm from './EditForm.jsx'
import { createFollowUp, isReminderDue, isReplied, reminderDay, reminderToApi, serverTime } from './followUps.js'

// RAMP-172: a project's follow-ups, newest first: who was asked, what, when, and the reply.
// The team logs follow-ups by hand now; the same records are what a future AI agent would fill in (RAMP-170).

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'waiting', label: 'Waiting for reply' },
  { value: 'replied', label: 'Replied' },
]

function formatWhen(value) {
  const date = serverTime(value)
  return date ? date.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''
}

function formatDay(value) {
  const date = serverTime(value)
  return date ? date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : ''
}

// The next reminder, picked as a day (see reminderToApi)
const REMINDER_FIELD = { name: 'remind_at', label: 'Remind me on', type: 'date' }

const LOG_FIELDS = (suggestions) => [
  { name: 'asked_to', label: 'Who was asked', maxLength: 255, required: true, suggestions },
  { name: 'question', label: 'What was asked', type: 'textarea', maxLength: 5000, required: true },
  REMINDER_FIELD,
]
const REPLY_FIELDS = [{ name: 'reply', label: 'Their reply', type: 'textarea', maxLength: 5000, required: true }]

export function FollowUpItem({ followUp, onSaved, onUpdateBom }) {
  const [editing, setEditing] = useState(null) // 'reply' | 'reminder' | null
  const [justReplied, setJustReplied] = useState(false)
  const replied = isReplied(followUp)
  const due = isReminderDue(followUp)

  async function saveReply(changes) {
    const data = await api(`/follow-ups/${encodeURIComponent(followUp.id)}`, { method: 'PATCH', body: changes })
    onSaved(data.follow_up ?? { ...followUp, ...changes })
    setEditing(null)
    setJustReplied(true)
  }

  async function saveReminder(changes) {
    const body = { remind_at: reminderToApi(changes.remind_at) }
    const data = await api(`/follow-ups/${encodeURIComponent(followUp.id)}`, { method: 'PATCH', body })
    onSaved(data.follow_up ?? { ...followUp, ...body })
    setEditing(null)
  }

  return (
    <li className={`follow-up ${replied ? 'follow-up-replied' : 'follow-up-waiting'}`}>
      <div className="follow-up-head">
        <span className={`badge ${replied ? 'badge-ok' : 'badge-waiting'}`}>{replied ? 'Replied' : 'Waiting for reply'}</span>
        <span className="follow-up-who">Asked <strong>{followUp.asked_to}</strong></span>
        <time className="muted" dateTime={followUp.created_at}>{formatWhen(followUp.created_at)}</time>
        {!replied && followUp.remind_at && (
          due
            ? <span className="badge badge-missing">Reminder due {formatDay(followUp.remind_at)}</span>
            : <span className="follow-up-reminder">Reminder {formatDay(followUp.remind_at)}</span>
        )}
      </div>
      <p className="follow-up-question">{followUp.question}</p>
      {replied && editing !== 'reply' && (
        <div className="follow-up-reply">
          <span className="follow-up-label">Reply</span>
          <p>{followUp.reply}</p>
        </div>
      )}
      {editing === 'reminder' ? (
        <EditForm
          label={`Reminder for the follow-up to ${followUp.asked_to}`}
          idPrefix={`reminder-${followUp.id}`}
          fields={[REMINDER_FIELD]}
          values={{ remind_at: reminderDay(followUp.remind_at) }}
          saveLabel="Save reminder"
          onSave={saveReminder}
          onCancel={() => setEditing(null)}
        />
      ) : editing === 'reply' ? (
        <EditForm
          label={`Reply from ${followUp.asked_to}`}
          idPrefix={`reply-${followUp.id}`}
          fields={REPLY_FIELDS}
          values={followUp}
          creating
          saveLabel="Save reply"
          onSave={saveReply}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <div className="follow-up-actions">
          <button type="button" className="secondary-button small-button" onClick={() => { setEditing('reply'); setJustReplied(false) }}>
            {replied ? 'Edit reply' : 'Record reply'}
          </button>
          {!replied && (
            <button type="button" className="secondary-button small-button" onClick={() => setEditing('reminder')}>
              {followUp.remind_at ? 'Change reminder' : 'Set reminder'}
            </button>
          )}
          {justReplied && (
            // e.g. the reply has the tracking number or the missing supplier
            <button type="button" className="secondary-button small-button" onClick={onUpdateBom}>
              Update the BOM line from this reply
            </button>
          )}
        </div>
      )}
    </li>
  )
}

export default function FollowUpsPanel({ projectId, followUps, error, suggestions, draft, onDraftDone, onAdded, onSaved, onUpdateBom }) {
  const [logging, setLogging] = useState(false)
  const [filter, setFilter] = useState('all')
  // A draft from a task's "Log follow-up" opens the form straight away
  const open = logging || Boolean(draft)

  async function create(changes) {
    // A prefilled field the user didn't touch isn't in `changes`, so start from the draft
    const body = { ...(draft ?? {}), ...changes }
    if (body.remind_at !== undefined) body.remind_at = reminderToApi(body.remind_at)
    onAdded(await createFollowUp(projectId, body))
    close()
  }

  function close() {
    setLogging(false)
    onDraftDone()
  }

  const counts = {
    all: followUps.length,
    waiting: followUps.filter((f) => !isReplied(f)).length,
    replied: followUps.filter(isReplied).length,
  }
  const shown = followUps.filter((f) => filter === 'all' || (filter === 'replied') === isReplied(f))

  return (
    <section className="panel" aria-label="Follow-ups">
      <div className="follow-ups-toolbar">
        <p className="muted">Every follow-up for this project, newest first: who was asked, what, when, and the reply.</p>
        {!open && (
          <button type="button" className="primary-button" onClick={() => setLogging(true)}>Log follow-up</button>
        )}
      </div>
      {error && <div className="alert alert-error" role="alert">Couldn&apos;t load follow-ups: {error.message}</div>}

      {open && (
        <div className="follow-up-form">
          <h3>Log a follow-up</h3>
          <EditForm
            key={draft?.question ?? 'new'}
            label="Log a follow-up"
            idPrefix="new-follow-up"
            fields={LOG_FIELDS(suggestions)}
            values={{ asked_to: draft?.asked_to, question: draft?.question }}
            creating
            saveLabel="Log follow-up"
            onSave={create}
            onCancel={close}
          />
        </div>
      )}

      {followUps.length > 0 && (
        <div className="segmented" role="group" aria-label="Filter follow-ups">
          {FILTERS.map((f) => (
            <button key={f.value} type="button" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
              {f.label} · {counts[f.value]}
            </button>
          ))}
        </div>
      )}

      {followUps.length === 0 ? (
        !open && <p className="muted">No follow-ups yet. Log one when you ask a vendor, the customer or BTU for missing information.</p>
      ) : shown.length === 0 ? (
        <p className="muted">No follow-ups {filter === 'waiting' ? 'waiting for a reply' : 'with a reply yet'}.</p>
      ) : (
        <ul className="follow-up-list" aria-label="Follow-up history">
          {shown.map((f) => <FollowUpItem key={f.id} followUp={f} onSaved={onSaved} onUpdateBom={onUpdateBom} />)}
        </ul>
      )}
    </section>
  )
}
