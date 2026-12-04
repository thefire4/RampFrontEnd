import { useContext, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { COST_FIELD_NAMES, formatMoney, formatQuantity, hasCosts, lineTotals, sumCosts } from '../components/costs.js'
import { AuthContext } from '../auth/authContext.js'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { percentComplete } from './bomFields.js'
import EditForm from '../components/EditForm.jsx'
import ImageGallery from '../components/ImageGallery.jsx'
import {
  approvalsText, hasSourcing, isLate, localToday, SOURCING_FIELDS, sourcingFieldsFor, statusInfo,
} from '../components/sourcing.js'
import TaskList from '../components/TaskList.jsx'
import FollowUpsPanel, { FollowUpItem } from '../components/FollowUpsPanel.jsx'
import {
  contactLabel, contactSuggestions, followUpsForTask, isReplied, lineLabel, linksTasks, useCustomers, useFollowUps,
} from '../components/followUps.js'
import { BOM_STATUSES, hasStatus, STATUS_FIELD_NAMES, STATUS_FIELDS, statusOf } from '../components/bomStatus.js'
import {
  CATEGORIES, CATEGORY_FIELD, categoryCounts, categoryOf, groupByKnownCategory, hasCategories, UNCATEGORIZED,
} from '../components/categories.js'
import { isOpenTask, useProjectTasks } from '../components/tasks.js'
import VendorContact from '../components/VendorContact.jsx'
import { useVendors, vendorOptions, vendorsById } from '../components/vendors.js'
import UploadList from '../components/UploadList.jsx'
import { ACCEPT_ATTRIBUTE, ACCEPTED_DESCRIPTION, friendlyUploadError, toUploadItems } from '../components/uploads.js'

// Follows the Sprint 1 project page wireframe.
// Expects GET /api/projects/:id to return
// { project: {...}, colorways: [{ id, name, materials: [...] }], files: [{ id, file_name, file_type, url, created_at }] }
// A material may include an optional `category` (e.g. "Fabric", "Trims"); the BOM table groups by it when present.
// The project and each material may include `fields: { [field]: { value, source } }` saying where each value came from.

const stageLabels = {
  'in progress': 'In progress',
  blocked: 'Blocked',
  finished: 'Finished',
}

const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg']

// Same rule as the backend's missing-BOM count (MISSING_BOM_ITEM in projects.py):
// a line is missing info when any of these is blank, or the yield is 0 or less.
const REQUIRED_BOM_FIELDS = [
  ['material', 'material'],
  ['supplier', 'supplier'],
  ['supplier_contact', 'supplier contact'],
  ['location', 'placement'],
  ['material_size', 'size / width'],
  ['color', 'color'],
  ['quantity', 'yield'],
  ['uom', 'unit'],
]
const REQUIRED_BOM_KEYS = new Set(REQUIRED_BOM_FIELDS.map(([field]) => field))

// Fields a user can edit on a BOM line. Length limits match the backend.
const BOM_FIELDS = [
  { name: 'name', label: 'Description', maxLength: 50 },
  { name: 'material', label: 'Material', maxLength: 100 },
  { name: 'supplier', label: 'Supplier', maxLength: 100 },
  { name: 'color', label: 'Color', maxLength: 50 },
  { name: 'quantity', label: 'Yield', type: 'number' },
  { name: 'uom', label: 'Unit', maxLength: 50 },
  { name: 'location', label: 'Placement', maxLength: 1000 },
  { name: 'material_size', label: 'Size / width', maxLength: 50 },
  { name: 'article_no', label: 'Article #', maxLength: 100 },
  { name: 'supplier_contact', label: 'Supplier contact', maxLength: 255 },
  { name: 'notes', label: 'Notes', maxLength: 1000 },
].map((f) => ({ ...f, required: REQUIRED_BOM_KEYS.has(f.name) }))

// Project details a user can edit. None are required; length limits match the backend.
const PROJECT_FIELDS = [
  { name: 'customer', label: 'Customer', maxLength: 255 },
  { name: 'season', label: 'Season', maxLength: 50 },
  { name: 'project_date', label: 'Date', type: 'date' },
  { name: 'size_range', label: 'Size range', maxLength: 50 },
  { name: 'fabric_yarn', label: 'Main fabric', maxLength: 100 },
  { name: 'designer', label: 'Designer', maxLength: 100 },
  { name: 'style_no', label: 'Style #', maxLength: 100 },
  { name: 'po_no', label: 'PO #', maxLength: 100 },
  { name: 'weight', label: 'Weight', maxLength: 100 },
]

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === ''
}

function isFieldMissing(material, field) {
  if (field === 'quantity') return isBlank(material.quantity) || Number(material.quantity) <= 0
  return isBlank(material[field])
}

// Field names that still need filling in, e.g. ['supplier', 'uom']
function missingKeys(material) {
  return REQUIRED_BOM_FIELDS.filter(([field]) => isFieldMissing(material, field)).map(([field]) => field)
}

// Readable names of the same fields, e.g. ['supplier', 'unit']
function missingFields(material) {
  return REQUIRED_BOM_FIELDS.filter(([field]) => isFieldMissing(material, field)).map(([, label]) => label)
}

function isImage(file) {
  const type = (file.file_type || '').toLowerCase()
  const ext = (file.file_name || '').split('.').pop().toLowerCase()
  return type.startsWith('image/') || IMAGE_EXTENSIONS.includes(type) || IMAGE_EXTENSIONS.includes(ext)
}

// Different Tech Pack Formats that could be given
const TECH_PACK_EXTENSIONS = ['xlsx', 'xlsm', 'xltx', 'xltm']

function isTechPack(file) {
  const ext = (file.file_name || '').split('.').pop().toLowerCase()
  return !file.source_sheet && TECH_PACK_EXTENSIONS.includes(ext)
}

// Message that shows when there is no images in the gallery
function sketchEmptyMessage(files) {
  return files.some(isTechPack) ? 'No sketches found in the tech pack' : undefined
}

function formatDate(value) {
  if (!value) return null
  // A plain YYYY-MM-DD is a calendar date; reading it as UTC would show the day before in US time zones
  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  const date = plain ? new Date(Number(plain[1]), Number(plain[2]) - 1, Number(plain[3])) : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function joinList(items) {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`
}

function StageBadge({ stage }) {
  const key = (stage || '').replace(/\s+/g, '-')
  return <span className={`badge stage-${key}`}>{stageLabels[stage] || stage || '—'}</span>
}

function Missing() {
  return <span className="missing-text">Missing</span>
}

// Where a value came from, as sent by the API in `fields[field].source`.
// kind is "file", "manual", "generated", "unknown" or "missing".
function sourceOf(entity, field) {
  return entity.fields?.[field]?.source ?? null
}

// Real tech pack names run 70+ characters; keep the start and the extension so the label stays on one line
const MAX_FILE_LABEL = 28

function shortFileName(name) {
  if (name.length <= MAX_FILE_LABEL) return name
  return `${name.slice(0, MAX_FILE_LABEL - 10).trimEnd()}…${name.slice(-8).trimStart()}`
}

function describeSource(source) {
  if (!source) return null
  if (source.kind === 'file') {
    const where = [source.sheet && `sheet ${source.sheet}`, source.row && `row ${source.row}`].filter(Boolean).join(', ')
    const fullName = source.file_name || 'Uploaded file'
    return { label: shortFileName(fullName), fullName, where, url: source.url }
  }
  if (source.kind === 'manual') return { label: 'Entered by hand' }
  if (source.kind === 'generated') return { label: 'Set automatically' }
  // "unknown" and "missing" have nothing useful to show
  return null
}

// Text for hover tooltips, e.g. "From BOM.xlsx (sheet BLACK, row 14)"
function sourceTitle(source) {
  const info = describeSource(source)
  if (!info) return undefined
  if (!info.fullName) return info.label
  return `From ${info.fullName}${info.where ? ` (${info.where})` : ''}`
}

// Same source = same kind and same file
function sourceKey(source) {
  return source ? `${source.kind}:${source.file_id ?? ''}` : ''
}

function SourceTag({ source }) {
  const info = describeSource(source)
  if (!info) return null
  const title = sourceTitle(source)

  if (info.url) {
    return (
      <a className="source-tag source-file" href={info.url} target="_blank" rel="noreferrer" title={`${title}. Opens the original file.`}>
        {info.label}
      </a>
    )
  }
  return <span className="source-tag source-manual" title={title}>{info.label}</span>
}

// The source most of the filled-in values share, shown once per BOM row or once for the project details.
// `only` limits it to some fields, e.g. the details the page shows.
function primarySource(entity, only) {
  const counts = new Map()
  for (const [field, entry] of Object.entries(entity.fields ?? {})) {
    if (only && !only.includes(field)) continue
    if (isBlank(entry?.value) || !describeSource(entry.source)) continue
    const key = sourceKey(entry.source)
    const current = counts.get(key) ?? { source: entry.source, count: 0 }
    counts.set(key, { ...current, count: current.count + 1 })
  }
  let best = null
  for (const candidate of counts.values()) {
    if (!best || candidate.count > best.count) best = candidate
  }
  return best?.source ?? null
}

// After a save, the edited fields were typed in by hand
function markEnteredByHand(fields, changes) {
  if (!fields) return fields
  const next = { ...fields }
  for (const [field, value] of Object.entries(changes)) {
    next[field] = { value, source: { kind: 'manual' } }
  }
  return next
}

function MissingTotal({ count }) {
  if (count === 0) return <span className="badge badge-ok">BOM complete</span>
  return (
    <span className="badge badge-missing" role="status">
      {count} {count === 1 ? 'line' : 'lines'} missing info
    </span>
  )
}

function ProjectHeader({ project, missingTotal, isAdmin, archiving, onArchive, onRestore, onDelete }) {
  const subtitle = [
    project.customer,
    project.season,
    project.po_no && `PO ${project.po_no}`,
    project.style_description,
  ].filter((v) => !isBlank(v))

  return (
    <>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/projects">Projects</Link>
        {project.customer && <> / <span>{project.customer}</span></>}
        {' / '}<span>{project.style_no || project.name}</span>
      </nav>

      <div className="page-header">
        <div className="project-title">
          <h1>{project.name}</h1>
          {project.style_no && <span className="chip">{project.style_no}</span>}
          <StageBadge stage={project.stage} />
          {project.archived && <span className="badge badge-archived">Archived</span>}
          <MissingTotal count={missingTotal} />
          <Link to={`/projects/${project.id}/missing`} className="secondary-button link-button small-button">
            View missing items
          </Link>
          <div className="project-actions">
            {project.archived ? (
              <button type="button" className="secondary-button small-button" onClick={onRestore} disabled={archiving}>
                {archiving ? 'Restoring…' : 'Restore'}
              </button>
            ) : (
              <button type="button" className="secondary-button small-button" onClick={onArchive} disabled={archiving}>
                {archiving ? 'Archiving…' : 'Archive'}
              </button>
            )}
            {isAdmin && (
              <button type="button" className="danger-button" onClick={onDelete}>Delete project</button>
            )}
          </div>
          <Link to={`/projects/${project.id}/activity`} className="secondary-button link-button small-button">
             Activity log
          </Link>
        </div>
        {subtitle.length > 0 && <p>{subtitle.join(' · ')}</p>}
      </div>
    </>
  )
}

// The date input needs YYYY-MM-DD; the API may send a full timestamp
function dateInputValue(value) {
  if (isBlank(value)) return ''
  const match = /^\d{4}-\d{2}-\d{2}/.exec(String(value))
  return match ? match[0] : ''
}

// RAMP-166: garments on the production PO, once the server has it (RAMP-165)
const PO_QUANTITY_FIELD = { name: 'production_po_quantity', label: 'Production PO quantity (garments)', type: 'number', integer: true }

function projectFields(project) {
  if (!('production_po_quantity' in project)) return PROJECT_FIELDS
  const at = PROJECT_FIELDS.findIndex((f) => f.name === 'po_no') + 1
  return [...PROJECT_FIELDS.slice(0, at), PO_QUANTITY_FIELD, ...PROJECT_FIELDS.slice(at)]
}

function ProjectDetailsForm({ project, onCancel, onSaved }) {
  const values = { ...project, project_date: dateInputValue(project.project_date) }
  const fields = projectFields(project)
  const missing = fields.filter((f) => isBlank(values[f.name])).map((f) => f.name)

  async function save(changes) {
    const data = await api(`/projects/${encodeURIComponent(project.id)}`, { method: 'PATCH', body: changes })
    const saved = data.project ?? { ...project, ...changes }
    // The save response has no sources, so mark what was just typed in as entered by hand
    onSaved({ ...saved, fields: markEnteredByHand(project.fields, changes) })
  }

  return (
    <EditForm
      label="Edit project details"
      idPrefix={`project-${project.id}`}
      fields={fields}
      values={values}
      missing={missing}
      onSave={save}
      onCancel={onCancel}
    />
  )
}

// Whole-project overview: how many BOM lines are complete vs still missing info
function ProjectCompleteness({ colorways }) {
  const lines = colorways.flatMap((c) => c.materials)
  const missing = lines.filter((m) => missingFields(m).length > 0).length
  const complete = lines.length - missing
  const percent = percentComplete(lines.length, missing)

  return (
    <section className="panel" aria-label="BOM completeness">
      <h2>BOM completeness</h2>
      {lines.length === 0 ? (
        <p className="muted">No BOM lines yet. Upload a BOM to see what's complete.</p>
      ) : (
        <>
          <div className="stat-grid">
            <div className="stat-card">
              <div className="eyebrow">Complete</div>
              <div className="stat-value stat-good">{complete}</div>
              <div className="muted">lines with every required field</div>
            </div>
            <div className="stat-card">
              <div className="eyebrow">Missing info</div>
              <div className={`stat-value ${missing ? 'stat-bad' : ''}`}>{missing}</div>
              <div className="muted">lines still need details</div>
            </div>
            <div className="stat-card">
              <div className="eyebrow">Total lines</div>
              <div className="stat-value">{lines.length}</div>
              <div className="muted">across {colorways.length} {colorways.length === 1 ? 'colorway' : 'colorways'}</div>
            </div>
          </div>
          <div className="progress-cell">
            <div
              className="progress"
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Project BOM complete"
            >
              <div style={{ width: `${percent}%` }} />
            </div>
            <span className="percent">{percent}% complete</span>
          </div>
        </>
      )}
    </section>
  )
}

function ProjectSummary({ project, sketches, emptyMessage, onSaved }) {
  const [editing, setEditing] = useState(false)

  // [label, value, field name the API uses for its source]
  const details = [
    ['Customer', project.customer, 'customer'],
    ['Season', project.season, 'season'],
    ['Date', formatDate(project.project_date || project.created_at), 'project_date'],
    ['Size range', project.size_range, 'size_range'],
    ['Main fabric', project.fabric_yarn, 'fabric_yarn'],
    ['Designer', project.designer, 'designer'],
    ['Style #', project.style_no, 'style_no'],
    ['PO #', project.po_no, 'po_no'],
    // RAMP-166: only once the server has it
    ...('production_po_quantity' in project
      ? [['Production PO', isBlank(project.production_po_quantity) ? null : `${formatQuantity(project.production_po_quantity)} garments`, 'production_po_quantity']]
      : []),
    ['Weight', project.weight, 'weight'],
  ]

  // When most details came from one file, name it once instead of under every value
  const main = primarySource(project, details.map(([, , field]) => field))
  const shared = main?.kind === 'file' ? main : null

  return (
    <section className="panel project-summary" aria-label="Project details">
      <div className="summary-details">
        <div className="summary-head">
          <h2 className="eyebrow">Details</h2>
          {!editing && (
            <button type="button" className="secondary-button small-button" onClick={() => setEditing(true)}>
              Edit details
            </button>
          )}
        </div>
        {editing ? (
          <ProjectDetailsForm
            project={project}
            onCancel={() => setEditing(false)}
            onSaved={(updated) => {
              onSaved(updated)
              setEditing(false)
            }}
          />
        ) : (
          <>
            {shared && (
              <p className="summary-source">
                Details from <SourceTag source={shared} />
              </p>
            )}
            <dl className="detail-grid">
              {details.map(([label, value, field]) => {
                const source = sourceOf(project, field)
                const ownLabel = !isBlank(value) && sourceKey(source) !== sourceKey(shared)
                return (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd title={isBlank(value) ? undefined : sourceTitle(source)}>
                      {isBlank(value) ? '—' : value}
                      {ownLabel && <SourceTag source={source} />}
                    </dd>
                  </div>
                )
              })}
            </dl>
          </>
        )}
      </div>

      <div className="summary-sketches">
               <h2 className="eyebrow">Sketches &amp; images{sketches.length > 0 && ` · ${sketches.length}`}</h2>
        <ImageGallery images={sketches} emptyMessage={emptyMessage} />
      </div>
    </section>
  )
}

// RAMP-166: the material cost for the colorway being viewed, at the top of the BOM
function CostSummary({ project, colorways, selected }) {
  const po = project.production_po_quantity
  const { total, missing, priced } = sumCosts(selected.materials, project)
  const ownPo = selected.materials.filter((m) => !isBlank(m.production_po_quantity)).length
  const noPo = isBlank(po) && ownPo === 0
  return (
    <section className="panel cost-summary" aria-label="Material cost">
      <div>
        <div className="eyebrow">Material cost{colorways.length > 1 ? ` · ${selected.name}` : ''}</div>
        <div className="stat-value">{noPo || priced === 0 ? <span className="muted-dash">—</span> : formatMoney(total)}</div>
      </div>
      <div className="cost-summary-notes">
        {noPo ? (
          <p>Add the <strong>production PO quantity</strong> in the project details to see totals.</p>
        ) : (
          <p>
            {isBlank(po) ? 'Using each line\'s own PO quantity.' : `For ${formatQuantity(po)} garments.`}
            {!isBlank(po) && ownPo > 0 && ` ${ownPo === 1 ? 'One line uses' : `${ownPo} lines use`} its own PO quantity.`}
          </p>
        )}
        {!noPo && missing > 0 && (
          <p className="muted">
            {priced} of {selected.materials.length} lines priced. {missing === 1 ? 'One line needs' : `${missing} lines need`} a yield per garment, cost per unit or PO quantity.
          </p>
        )}
      </div>
    </section>
  )
}

function StatCards({ lines }) {
  const missingCount = lines.filter((m) => missingFields(m).length > 0).length
  const covered = lines.length - missingCount
  const percent = percentComplete(lines.length, missingCount)

  return (
    <div className="stat-grid">
      <div className="stat-card">
        <div className="eyebrow">Lines covered</div>
        <div className="stat-value">{covered} / {lines.length}</div>
        <div className="progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Lines covered">
          <div style={{ width: `${percent}%` }} />
        </div>
      </div>
      <div className="stat-card">
        <div className="eyebrow">Missing info</div>
        <div className={`stat-value ${missingCount ? 'stat-bad' : ''}`}>{missingCount}</div>
        <div className="muted">lines with blank required fields</div>
      </div>
    </div>
  )
}

function NeedsAttention({ lines, colorwayName, vendors, onEdit, editDisabled }) {
  const open = lines.filter((m) => missingFields(m).length > 0)
  if (open.length === 0) return null

  return (
    <section className="panel attention" aria-labelledby="attention-heading">
      <h2 id="attention-heading">Needs attention · {colorwayName}</h2>
      <ul className="attention-list">
        {open.map((m) => (
          <li key={m.id}>
            <span className="badge badge-missing">Missing info</span>
            <div className="attention-body">
              <div className="row-title">{[m.name, m.material].filter((v) => !isBlank(v)).join(' · ') || 'Unnamed line'}</div>
              <div className="muted">No {joinList(missingFields(m))} entered.</div>
            </div>
            <div className="attention-owner">
              Supplier contact: <strong>{isBlank(m.supplier_contact) ? '[Unassigned]' : m.supplier_contact}</strong>
              {vendors.byId.has(m.vendor_id) && (
                <div className="attention-vendor">
                  Vendor: <VendorContact vendor={vendors.byId.get(m.vendor_id)} />
                </div>
              )}
            </div>
            <button
              type="button"
              className="secondary-button small-button"
              onClick={() => onEdit(m.id)}
              disabled={editDisabled}
              aria-label={`Edit missing info for ${m.name || 'unnamed line'}`}
            >
              Edit
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Keeps the order categories first appear in. With no categories, everything is one unlabelled group.
function groupByCategory(lines) {
  const groups = new Map()
  for (const m of lines) {
    const key = isBlank(m.category) ? '' : m.category
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(m)
  }
  return [...groups.entries()]
}

function MissingLabel({ fields }) {
  const [open, setOpen] = useState(false)
  const list = `Missing: ${fields.join(', ')}`

  return (
    <span className="missing-label">
      <button
        type="button"
        className="badge badge-missing missing-toggle"
        title={list}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Missing {fields.length}
      </button>
      {open && <span className="missing-list">{list}</span>}
    </span>
  )
}

// RAMP-142: sourcing status as a colored badge that also says it in words
function SourcingStatus({ value }) {
  const info = statusInfo(value)
  if (!info) return <span className="muted">Not set</span>
  return <span className={`badge sourcing-badge sourcing-${info.tone}`}>{info.label}</span>
}

// RAMP-166: a line's cost per unit, total required (yield x PO quantity) and total cost
function CostCells({ m, project }) {
  const { required, total, needs, po, ownPo } = lineTotals(m, project)
  const why = needs.length ? `Needs ${needs.join(' and ')}` : undefined
  return (
    <>
      <td className="mono nowrap-cell">
        {isBlank(m.cost_per_unit)
          ? <span className="muted-dash">—</span>
          : <>{formatMoney(m.cost_per_unit)}{m.uom ? <span className="per-unit"> / {m.uom}</span> : null}</>}
      </td>
      <td className="mono nowrap-cell" title={required === null ? why : undefined}>
        {required === null ? <span className="muted-dash">—</span> : formatQuantity(required, m.uom)}
        {/* The inputs, since yield per garment isn't one of the other columns */}
        {required !== null && (
          <div className="cost-inputs">
            {formatQuantity(m.material_yield, m.uom)} × {formatQuantity(po)}{ownPo ? ' (this line)' : ''}
          </div>
        )}
      </td>
      <td className="mono nowrap-cell cost-total" title={total === null ? why : undefined}>
        {total === null ? <span className="muted-dash">—</span> : formatMoney(total)}
      </td>
    </>
  )
}

// RAMP-163: line material status
function StatusLabel({ m, status }) {
  return (
    <div className="status-label">
      <span className={`badge status-badge status-${status.tone}`}>{status.value}</span>
      {status.value === 'In Transit' && !isBlank(m.tracking_number) && (
        <span className="status-detail">Tracking: <span className="mono">{m.tracking_number}</span></span>
      )}
      {status.value === 'Received' && m.received_date && (
        <span className="status-detail">Received {formatDate(m.received_date)}</span>
      )}
    </div>
  )
}

// What each row color means, with how many lines of the colorway have it
function StatusLegend({ counts }) {
  return (
    <ul className="status-legend" aria-label="Row colors">
      {BOM_STATUSES.map((s) => (
        <li key={s.value} className={`status-key status-${s.tone}`}>
          <span className="status-swatch" aria-hidden="true" />
          <span><strong>{s.value}</strong> · {s.meaning} <span className="status-count">({counts[s.value] ?? 0})</span></span>
        </li>
      ))}
    </ul>
  )
}

function BomRow({ m, vendors, sourcing, costs, project, status, today, onEdit, editDisabled }) {
  const { projectId } = useParams()
  const gaps = missingFields(m)
  const isOpen = gaps.length > 0
  const lineStatus = status ? statusOf(m, isOpen) : null
  const cell = (value) => (isBlank(value) ? <span className="muted-dash">—</span> : value)
  const required = (value) => (isBlank(value) ? <Missing /> : value)
  // Highlights the cell itself when a required value is empty (yield shares its cell with the unit)
  const requiredCell = (...fields) => (fields.some((f) => isFieldMissing(m, f)) ? 'cell-missing' : undefined)

  // The row shows its main source once; a value only gets its own label when it came from somewhere else
  const rowSource = primarySource(m)
  const tip = (field) => (isBlank(m[field]) ? undefined : sourceTitle(sourceOf(m, field)))
  const ownSource = (field) => {
    const source = sourceOf(m, field)
    if (isBlank(m[field]) || sourceKey(source) === sourceKey(rowSource)) return null
    return <SourceTag source={source} />
  }

  return (
    <tr
      className={[
        isOpen && 'row-open', sourcing && isLate(m, today) && 'row-late', lineStatus && `row-status-${lineStatus.tone}`,
      ].filter(Boolean).join(' ') || undefined}
    >
      <td>
        <div className="row-title">
           <Link to={`/projects/${projectId}/parts/${m.id}`} title={tip('name')} className="row-title">
            {m.name || 'Unnamed line'}
          </Link>
          {' · '}
          <span title={tip('material')}>{required(m.material)}</span>
        </div>
        {!isBlank(m.article_no) && <div className="row-subtitle mono" title={tip('article_no')}>{m.article_no}</div>}
        {rowSource && <SourceTag source={rowSource} />}
        {ownSource('material')}
        {isOpen && <MissingLabel fields={gaps} />}
        {lineStatus && <StatusLabel m={m} status={lineStatus} />}
      </td>
      <td className={['wrap-cell', requiredCell('supplier')].filter(Boolean).join(' ')} title={tip('supplier')}>
        {required(m.supplier)}
        {ownSource('supplier')}
        {/* RAMP-145: the linked vendor's contact, so it's clear who to follow up with */}
        {vendors.byId.has(m.vendor_id) && (
          <VendorContact vendor={vendors.byId.get(m.vendor_id)} className="vendor-contact-cell" />
        )}
      </td>
      <td className={requiredCell('color')} title={tip('color')}>{required(m.color)}{ownSource('color')}</td>
      <td className={['wrap-cell', requiredCell('location')].filter(Boolean).join(' ')} title={tip('location')}>
        {required(m.location)}{ownSource('location')}
      </td>
      <td className={requiredCell('material_size')} title={tip('material_size')}>
        {required(m.material_size)}{ownSource('material_size')}
      </td>
      <td className={requiredCell('supplier_contact')} title={tip('supplier_contact')}>
        {required(m.supplier_contact)}
        {ownSource('supplier_contact')}
      </td>
      <td className={['mono', requiredCell('quantity', 'uom')].filter(Boolean).join(' ')} title={tip('quantity')}>
        {isBlank(m.quantity) ? (
          <Missing />
        ) : isBlank(m.uom) ? (
          <>{m.quantity} <span className="missing-text">no unit</span></>
        ) : (
          `${m.quantity} ${m.uom}`
        )}
        {ownSource('quantity')}
      </td>
      {costs && <CostCells m={m} project={project} />}
      {sourcing && (
        <>
          <td>{isBlank(m.supplied_by) ? <span className="muted-dash">—</span> : m.supplied_by}</td>
          <td className="nowrap-cell">
            {m.required_arrival ? formatDate(m.required_arrival) : <span className="muted-dash">—</span>}
            {isLate(m, today) && <div><span className="badge badge-missing">Late</span></div>}
          </td>
          <td className="wrap-cell">
            <SourcingStatus value={m.sourcing_status} />
            {approvalsText(m.approvals_needed) && (
              <div className="approvals-text">
                <span className="approvals-label">Approvals:</span> {approvalsText(m.approvals_needed)}
              </div>
            )}
          </td>
        </>
      )}
      <td className="wrap-cell" title={tip('notes')}>{cell(m.notes)}{ownSource('notes')}</td>
      <td className="actions">
        <button
          type="button"
          className="secondary-button small-button"
          onClick={onEdit}
          disabled={editDisabled}
          aria-label={`Edit ${m.name || 'line'}`}
        >
          Edit
        </button>
      </td>
    </tr>
  )
}

// The BOM line form, plus a vendor dropdown after Supplier when the server has vendors (RAMP-145)
function bomFieldsWithVendor(vendors) {
  if (!vendors.available) return BOM_FIELDS
  const vendorField = { name: 'vendor_id', label: 'Vendor', type: 'select', options: vendorOptions(vendors.list) }
  const at = BOM_FIELDS.findIndex((f) => f.name === 'supplier') + 1
  return [...BOM_FIELDS.slice(0, at), vendorField, ...BOM_FIELDS.slice(at)]
}

// RAMP-166: the planning fields go right after Yield and Unit in the BOM line form
const COST_FIELDS = [
  { name: 'material_yield', label: 'Yield per garment', type: 'number' },
  { name: 'cost_per_unit', label: 'Cost per unit ($)', type: 'number' },
  { name: 'production_po_quantity', label: 'PO quantity for this line (optional)', type: 'number', integer: true },
]

function withCostField(fields) {
  const at = fields.findIndex((f) => f.name === 'uom') + 1
  return [...fields.slice(0, at), ...COST_FIELDS, ...fields.slice(at)]
}

function withCategoryField(fields) {
  const at = fields.findIndex((f) => f.name === 'name') + 1
  return [...fields.slice(0, at), CATEGORY_FIELD, ...fields.slice(at)]
}

// The BOM line form: vendor dropdown, then Category after Description, then cost fields after Unit
function lineFormFields(vendors, categories, costs) {
  let fields = bomFieldsWithVendor(vendors)
  if (categories) fields = withCategoryField(fields)
  if (costs) fields = withCostField(fields)
  return fields
}

function BomEditRow({ m, vendors, sourcing, costs, status, categories, columns, onCancel, onSaved }) {
  const formFields = lineFormFields(vendors, categories, costs)

  async function save(changes) {
    const data = await api(`/materials/${encodeURIComponent(m.id)}`, { method: 'PATCH', body: changes })
    const saved = data.material ?? { ...m, ...changes }
    // The save response has no sources, so mark what was just typed in as entered by hand.
 // Sourcing details and the vendor link aren't values read from a file, so they don't get source labels.
    const typed = { ...changes }
    for (const f of SOURCING_FIELDS) delete typed[f.name]
    delete typed.vendor_id
    for (const name of COST_FIELD_NAMES) delete typed[name]
    for (const name of STATUS_FIELD_NAMES) delete typed[name]
    onSaved({ ...saved, fields: markEnteredByHand(m.fields, typed) })
  }

  return (
    <tr className="edit-row">
      <td colSpan={columns}>
        <EditForm
          label={`Edit ${m.name || 'line'}`}
          idPrefix={`edit-${m.id}`}
          fields={[
            ...formFields,
            ...(sourcing ? sourcingFieldsFor(m) : []),
            ...(status ? STATUS_FIELDS : []),
          ]}
          // RAMP-163: one click to mark the line received (or undo it), saving anything typed to it
          extraActions={!status ? [] : m.received
            ? [{ label: 'Mark not received', changes: { received: false, received_date: null } }]
            : [{ label: 'Mark received', changes: { received: true, received_date: localToday() } }]}
          values={m}
          missing={missingKeys(m)}
          onSave={save}
          onCancel={onCancel}
        />
      </td>
    </tr>
  )
}

// A BOM line the parser missed, typed in by hand. Only a description is needed to save it;
// anything left blank is flagged as missing like any other line.
function AddLineForm({ projectId, colorway, vendors, sourcing, costs, categories, onCancel, onAdded }) {
  const fields = [
    ...lineFormFields(vendors, categories, costs).map((f) => ({ ...f, required: f.name === 'name' })),
    ...(sourcing ? SOURCING_FIELDS.filter((f) => f.name === 'supplied_by') : []),
  ]

  async function save(changes) {
    const data = await api(`/projects/${encodeURIComponent(projectId)}/bom-lines`, {
      method: 'POST',
      body: { colorway_id: colorway.id, ...changes },
    })
    onAdded(data.material ?? { id: Date.now(), ...changes })
  }

  return (
    <section className="panel" aria-label={`Add a BOM line to ${colorway.name}`}>
      <h2>Add a line to {colorway.name}</h2>
      <EditForm
        label={`Add a BOM line to ${colorway.name}`}
        idPrefix={`add-${colorway.id}`}
        fields={fields}
        values={{}}
        creating
        saveLabel="Add line"
        onSave={save}
        onCancel={onCancel}
      />
    </section>
  )
}

function CategoryFilter({ counts, total, value, onChange }) {
  const options = [
    ['', `All (${total})`],
    ...CATEGORIES.map((c) => [c, `${c} (${counts[c] ?? 0})`]),
    ...(counts[UNCATEGORIZED] ? [[UNCATEGORIZED, `${UNCATEGORIZED} (${counts[UNCATEGORIZED]})`]] : []),
  ]
  return (
    <div className="segmented category-filter" role="group" aria-label="Filter by category">
      {options.map(([key, label]) => (
        <button key={key || 'all'} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>
          {label}
        </button>
      ))}
    </div>
  )
}

function BomTab({ project, colorways, vendors, onMaterialSaved, onMaterialAdded }) {
  const [selectedId, setSelectedId] = useState(colorways[0]?.id)
  const [adding, setAdding] = useState(false)
  const [openOnly, setOpenOnly] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')

  if (colorways.length === 0) return <p className="muted">No BOM lines yet.</p>

  const selected = colorways.find((c) => c.id === selectedId) || colorways[0]
  const lines = selected.materials
  // RAMP-163: row colors, a legend and a status filter for when the server sends statuses
  const status = hasStatus(colorways)
  const statusName = (m) => statusOf(m, missingFields(m).length > 0).value
  const statusCounts = {}
  if (status) for (const m of lines) statusCounts[statusName(m)] = (statusCounts[statusName(m)] ?? 0) + 1
  const categories = hasCategories(colorways)
  const visible = lines.filter((m) =>
    (!openOnly || missingFields(m).length > 0)
    && (!status || !statusFilter || statusName(m) === statusFilter)
    && (!categories || !categoryFilter || categoryOf(m) === categoryFilter)
  )
  const groups = categories ? groupByKnownCategory(visible) : groupByCategory(visible)
  const filterName = [categories && categoryFilter, status && statusFilter].filter(Boolean).join(' ')
  // RAMP-142: sourcing columns once the server sends sourcing details (RAMP-141)
  const sourcing = hasSourcing(colorways)
  const today = localToday()
  // RAMP-166: cost columns once the server sends cost fields (RAMP-165)
  const costs = hasCosts(project, colorways)
  const columns = 9 + (sourcing ? 3 : 0) + (costs ? 3 : 0)

  return (
    <>
      <div className="bom-toolbar">
        <div className="segmented" role="group" aria-label="Colorway">
          {colorways.map((c) => (
            <button key={c.id} type="button" aria-pressed={c.id === selected.id} onClick={() => { setSelectedId(c.id); setEditingId(null); setAdding(false) }}>
              {c.name} · {c.materials.length}
            </button>
          ))}
        </div>
        <div className="bom-toolbar-actions">
          {status && (
            <div className="field status-filter">
              <label htmlFor="bom-status-filter">Filter by status</label>
              <select id="bom-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All statuses ({lines.length})</option>
                {BOM_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>{s.value} ({statusCounts[s.value] ?? 0})</option>
                ))}
              </select>
            </div>
          )}
          <button type="button" className="secondary-button" aria-pressed={openOnly} onClick={() => setOpenOnly(!openOnly)}>
            {openOnly ? 'Show all lines' : 'Show only open lines'}
          </button>
          <button
            type="button"
            className="primary-button add-line-button"
            onClick={() => { setAdding(true); setEditingId(null) }}
            disabled={adding || editingId !== null}
          >
            Add line
          </button>
        </div>
      </div>

      {adding && (
        <AddLineForm
          projectId={project.id}
          colorway={selected}
          vendors={vendors}
          sourcing={sourcing}
          costs={costs}
          categories={categories}
          onCancel={() => setAdding(false)}
          onAdded={(line) => { onMaterialAdded(selected.id, line); setAdding(false) }}
        />
      )}

      {costs && <CostSummary project={project} colorways={colorways} selected={selected} />}
      {categories && (
        <CategoryFilter
          counts={categoryCounts(lines)}
          total={lines.length}
          value={categoryFilter}
          onChange={(key) => { setCategoryFilter(key); setEditingId(null) }}
        />
      )}

      <StatCards lines={lines} />
      <NeedsAttention
        lines={lines}
        colorwayName={selected.name}
        vendors={vendors}
        onEdit={(id) => setEditingId(id)}
        editDisabled={editingId !== null}
      />

      {status && <StatusLegend counts={statusCounts} />}

      <section className="panel panel-flush" aria-label={`BOM lines for ${selected.name}`}>
        {visible.length === 0 ? (
          <p className="muted panel-pad">
            {filterName && lines.length > 0
              ? `No ${filterName} lines for ${selected.name}${openOnly ? ' with missing info' : ''}.`
              : openOnly ? `Every line for ${selected.name} is complete.` : `No BOM lines for ${selected.name} yet.`}
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table bom-table">
              <thead>
                <tr>
                  <th scope="col">Description</th>
                  <th scope="col">Supplier</th>
                  <th scope="col">Color</th>
                  <th scope="col">Placement</th>
                  <th scope="col">Size / width</th>
                  <th scope="col">Supplier contact</th>
                  <th scope="col">Yield</th>
                  {costs && (
                    <>
                      <th scope="col">Cost / unit</th>
                      <th scope="col">Total required</th>
                      <th scope="col">Total cost</th>
                    </>
                  )}
                  {sourcing && (
                    <>
                      <th scope="col">Responsible party</th>
                      <th scope="col">Required arrival</th>
                      <th scope="col">Status</th>
                    </>
                  )}
                  <th scope="col">Notes</th>
                  <th scope="col"><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              {groups.map(([category, rows]) => (
                <tbody key={category || 'all'}>
                  {category && (
                    <tr className="group-row">
                      <th scope="colgroup" colSpan={columns}>
                        {category} <span>{rows.length} {rows.length === 1 ? 'line' : 'lines'}</span>
                      </th>
                    </tr>
                  )}
                  {rows.map((m) =>
                    m.id === editingId ? (
                      <BomEditRow
                        key={m.id}
                        m={m}
                        vendors={vendors}
                        sourcing={sourcing}
                        costs={costs}
                        status={status}
                        categories={categories}
                        columns={columns}
                        onCancel={() => setEditingId(null)}
                        onSaved={(updated) => {
                          onMaterialSaved(selected.id, updated)
                          setEditingId(null)
                        }}
                      />
                    ) : (
                      <BomRow key={m.id} m={m} vendors={vendors} sourcing={sourcing} costs={costs} project={project} status={status} today={today} onEdit={() => setEditingId(m.id)} editDisabled={editingId !== null} />
                    )
                  )}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </section>
    </>
  )
}

// RAMP-132: add files to the project from the Files tab.
// Each file is checked when chosen, uploads one at a time, and says why if it fails;
// the rest of the page keeps working and a failed file can be tried again.
function FileUploader({ projectId, onUploaded }) {
  const [items, setItems] = useState([])
  const [busy, setBusy] = useState(false)

  function setStatus(key, status, message = null) {
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, status, message } : item)))
  }

  async function upload(toUpload) {
    setBusy(true)
    let uploaded = 0
    for (const item of toUpload) {
      setStatus(item.key, 'uploading')
      try {
        const form = new FormData()
        form.append('file', item.file)
        await api(`/projects/${encodeURIComponent(projectId)}/import`, { method: 'POST', body: form })
        setStatus(item.key, 'done')
        uploaded += 1
      } catch (err) {
        setStatus(item.key, 'failed', friendlyUploadError(err.message))
      }
    }
    setBusy(false)
    // New files can add BOM lines and details, so reload the project once
    if (uploaded > 0) onUploaded()
  }

  function handleChoose(e) {
    const added = toUploadItems(e.target.files)
    // Clear the input so the same file can be chosen again after fixing it
    e.target.value = ''
    if (added.length === 0) return
    setItems((prev) => [...prev, ...added])
    const valid = added.filter((i) => i.status === 'waiting')
    if (valid.length) upload(valid)
  }

  return (
    <div className="file-uploader">
      <div className="field">
        <label htmlFor={`upload-${projectId}`}>Upload files</label>
        <input
          id={`upload-${projectId}`}
          type="file"
          multiple
          accept={ACCEPT_ATTRIBUTE}
          onChange={handleChoose}
          disabled={busy}
          aria-describedby={`upload-${projectId}-hint`}
        />
        <p className="field-hint" id={`upload-${projectId}-hint`}>{ACCEPTED_DESCRIPTION}</p>
      </div>
      <UploadList
        items={items}
        label="Uploads"
        busy={busy}
        onRetry={(item) => upload([item])}
        onRemove={(item) => setItems((prev) => prev.filter((i) => i.key !== item.key))}
      />
    </div>
  )
}

function FilesTab({ files, projectId, onUploaded, canDelete, onDelete }) {
  return (
    <section className="panel" aria-label="Files">
      <FileUploader projectId={projectId} onUploaded={onUploaded} />
      {files.length === 0 ? (
        <p className="muted">No files uploaded yet.</p>
      ) : (
        <ul className="file-list">
          {files.map((file) => (
            <li key={file.id}>
              <a href={file.url} target="_blank" rel="noreferrer">{file.file_name}</a>
              <span className="muted">
                {[isImage(file) ? 'Sketch' : file.file_type, formatDate(file.created_at)].filter(Boolean).join(' · ')}
              </span>
              {canDelete && (
                <button
                  type="button"
                  className="danger-button small-button"
                  onClick={() => onDelete(file)}
                  aria-label={`Delete ${file.file_name}`}
                >
                  Delete
                </button>
              )}  
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Tabs({ tabs, active, onChange }) {
  return (
    <div className="tabs" role="tablist" aria-label="Project sections">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`tab-${t.id}`}
          aria-selected={t.id === active}
          aria-controls={`panel-${t.id}`}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

function ProjectView({ projectId }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  // RAMP-172: arriving from the Tasks & follow-ups page with "log a follow-up for this task"
  const location = useLocation()
  const [followUpFor, setFollowUpFor] = useState(location.state?.followUpForTask ?? null)
  const [tab, setTab] = useState(followUpFor ? 'follow-ups' : 'bom')
  // Bumped after an upload so the project reloads with the new file's details and BOM lines
  const [reloads, setReloads] = useState(0)
  // RAMP-139: tasks reload after a BOM line is saved, since the backend opens and closes them
  const [taskReloads, setTaskReloads] = useState(0)
  const taskState = useProjectTasks(projectId, reloads + taskReloads)
  // RAMP-172: the project's follow-ups, and a draft when "Log follow-up" is pressed on a task
  const followUps = useFollowUps(projectId)
  const customers = useCustomers()
  const [followUpDraft, setFollowUpDraft] = useState(null)
  // RAMP-145: BOM lines only carry vendor_id, so load the vendor list once to show contacts
  const vendorList = useVendors()
  const vendorInfo = {
    available: vendorList.available && !vendorList.error,
    list: vendorList.vendors,
    byId: vendorsById(vendorList.vendors),
  }

    // RAMP-148: archive, restore and delete
  const navigate = useNavigate()
  const isAdmin = useContext(AuthContext)?.isAdmin ?? false
  const [archiving, setArchiving] = useState(false)
  const [actionError, setActionError] = useState('')
  const [confirm, setConfirm] = useState(null) // { type: 'project' } or { type: 'file', file }

  useEffect(() => {
    let cancelled = false
    api(`/projects/${encodeURIComponent(projectId)}`)
      .then((result) => { if (!cancelled) setData(result) })
      .catch((err) => {
        // A failed reload keeps showing what's already on the page
        if (!cancelled && reloads === 0) setError(err)
      })
    return () => { cancelled = true }
  }, [projectId, reloads])

  // Swap the saved line into state; stats, flags and Needs attention recalculate from it
  function handleMaterialSaved(colorwayId, updated) {
    setTaskReloads((n) => n + 1)
    setData((prev) => ({
      ...prev,
      colorways: prev.colorways.map((c) =>
        c.id !== colorwayId
          ? c
          : { ...c, materials: c.materials.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)) }
      ),
    }))
  }

  // A line typed in by hand joins its colorway; tasks reload since a new line can open one
  function handleMaterialAdded(colorwayId, added) {
    setTaskReloads((n) => n + 1)
    setData((prev) => ({
      ...prev,
      colorways: prev.colorways.map((c) => (c.id !== colorwayId ? c : { ...c, materials: [...c.materials, added] })),
    }))
  }

  function handleProjectSaved(updated) {
    setData((prev) => ({ ...prev, project: { ...prev.project, ...updated } }))
  }

  
  async function setArchived(archived) {
    setArchiving(true)
    setActionError('')
    try {
      const result = await api(`/projects/${encodeURIComponent(projectId)}/${archived ? 'archive' : 'restore'}`, { method: 'POST' })
      const saved = result?.project?.archived ?? archived
      setData((prev) => ({ ...prev, project: { ...prev.project, archived: saved } }))
    } catch (err) {
      setActionError(`Couldn't ${archived ? 'archive' : 'restore'} this project: ${err.message}`)
    } finally {
      setArchiving(false)
    }
  }

  // Errors are shown in the confirm dialog, which stays open
  async function deleteProject() {
    await api(`/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' })
    navigate('/projects', { replace: true })
  }

  async function deleteFile(file) {
    await api(`/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(file.id)}`, { method: 'DELETE' })
    setConfirm(null)
    setData((prev) => ({ ...prev, files: prev.files.filter((f) => f.id !== file.id) }))
    // Values read from the file lose their source, so refresh the rest of the page too
    setReloads((n) => n + 1)
  }



  if (error) {
    const notFound = error.status === 404
    return (
      <>
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to="/projects">Projects</Link> / <span>{notFound ? 'Not found' : 'Error'}</span>
        </nav>
        <div className="empty-state" role="alert">
          <h2>{notFound ? 'Project not found' : "Couldn't load this project"}</h2>
          <p>{notFound ? "This project doesn't exist or may have been deleted." : error.message}</p>
          <Link to="/projects" className="primary-button link-button">Back to projects</Link>
        </div>
      </>
    )
  }

  if (!data) {
    return (
      <>
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to="/projects">Projects</Link> / <span>Loading…</span>
        </nav>
        <p className="muted" role="status">Loading project…</p>
      </>
    )
  }

  const { project, colorways = [], files = [] } = data
  const sketches = files.filter(isImage)
  const totalLines = colorways.reduce((sum, c) => sum + c.materials.length, 0)
  const missingTotal = colorways.reduce(
    (sum, c) => sum + c.materials.filter((m) => missingFields(m).length > 0).length,
    0
  )
  const tabs = [
    { id: 'bom', label: `BOM (${totalLines})` },
    { id: 'files', label: `Files (${files.length})` },
    // Only when the server has tasks (RAMP-138)
    ...(taskState.available ? [{ id: 'tasks', label: `Tasks (${taskState.tasks.filter(isOpenTask).length} open)` }] : []),
    // Only when the server has follow-ups (RAMP-171)
    ...(followUps.available ? [{ id: 'follow-ups', label: `Follow-ups (${followUps.followUps.filter((f) => !isReplied(f)).length} waiting)` }] : []),
  ]

  // A task's "Log follow-up": ask the line's vendor contact (or its supplier) for what's missing.
  // task_id links it to the task once the API supports it (see createFollowUp).
  function draftFor(task) {
    const colorway = colorways.find((c) => c.materials.some((m) => m.id === task.bom_line_id))
    const material = colorway?.materials.find((m) => m.id === task.bom_line_id)
    const vendor = material && vendorInfo.byId.get(material.vendor_id)
    const askedTo = vendor ? contactLabel(vendor) : (material?.supplier?.trim() || '')
    const missing = material ? missingFields(material) : []
    const what = missing.length ? `Can you send the ${missing.join(', ')}?` : ''
    const line = lineLabel({ name: material?.name || 'BOM line', colorway: colorway?.name })
    return { asked_to: askedTo, question: `${line}: ${what}`.trim(), task_id: task.id }
  }

  function logFollowUp(task) {
    setFollowUpDraft(draftFor(task))
    setTab('follow-ups')
  }

  // The draft asked for by the Tasks & follow-ups page, once that task has loaded
  const pendingTask = followUpFor && taskState.tasks.find((t) => t.id === followUpFor)
  const draft = followUpDraft ?? (pendingTask ? draftFor(pendingTask) : null)

  // Each task's follow-ups, once follow-ups are linked to tasks
  const followUpsByTask = linksTasks(followUps.followUps)
    ? new Map(taskState.tasks.map((t) => [t.id, followUpsForTask(followUps.followUps, t.id)]))
    : undefined

  return (
    <>
            <ProjectHeader
        project={project}
        missingTotal={missingTotal}
        isAdmin={isAdmin}
        archiving={archiving}
        onArchive={() => setArchived(true)}
        onRestore={() => setArchived(false)}
        onDelete={() => setConfirm({ type: 'project' })}
      />
      {project.archived && (
        <div className="alert alert-archived" role="status">
          This project is archived. It&apos;s hidden from the projects list until you restore it.
        </div>
      )}
      {actionError && <div className="alert alert-error" role="alert">{actionError}</div>}
      <ProjectSummary project={project} sketches={sketches} emptyMessage={sketchEmptyMessage(files)} onSaved={handleProjectSaved} />
      <ProjectCompleteness colorways={colorways} />

      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="tab-panel">
        {tab === 'bom' && <BomTab project={project} colorways={colorways} vendors={vendorInfo} onMaterialSaved={handleMaterialSaved} onMaterialAdded={handleMaterialAdded} />}
        {tab === 'files' && <FilesTab files={files} projectId={project.id ?? projectId} onUploaded={() => setReloads((n) => n + 1)} canDelete={isAdmin} onDelete={(file) => setConfirm({ type: 'file', file })} />}
        {tab === 'tasks' && taskState.available && (
          <TaskList
            projectId={project.id ?? projectId}
            tasks={taskState.tasks}
            error={taskState.error}
            lines={new Map(colorways.flatMap((c) => c.materials.map((m) => [m.id, { name: m.name, material: m.material, colorway: c.name }])))}
            onTaskSaved={(saved) => taskState.setTasks((prev) => prev.map((t) => (t.id === saved.id ? saved : t)))}
            onLogFollowUp={followUps.available ? logFollowUp : undefined}
            followUpsByTask={followUpsByTask}
            renderFollowUps={(task, list) => (
              <ul className="follow-up-list" aria-label={`Follow-ups for task ${task.id}`}>
                {list.map((f) => <FollowUpItem key={f.id} followUp={f} onSaved={followUps.replace} onUpdateBom={() => setTab('bom')} />)}
              </ul>
            )}
          />
        )}
        {tab === 'follow-ups' && followUps.available && (
          <FollowUpsPanel
            projectId={project.id ?? projectId}
            followUps={followUps.followUps}
            error={followUps.error}
            suggestions={contactSuggestions(vendorInfo.list, customers)}
            draft={draft}
            onDraftDone={() => { setFollowUpDraft(null); setFollowUpFor(null) }}
            onAdded={followUps.add}
            onSaved={followUps.replace}
            onUpdateBom={() => setTab('bom')}
          />
        )}
      </div>

      {confirm?.type === 'project' && (
        <ConfirmDialog
          title={`Delete ${project.name}?`}
          confirmLabel="Delete project"
          onConfirm={deleteProject}
          onCancel={() => setConfirm(null)}
        >
          <p>
            This permanently removes <strong>{project.name}</strong> with its BOM, change history and all of its files.
            This can&apos;t be undone. To hide it instead, use Archive.
          </p>
        </ConfirmDialog>
      )}
      {confirm?.type === 'file' && (
        <ConfirmDialog
          title={`Delete ${confirm.file.file_name}?`}
          confirmLabel="Delete file"
          onConfirm={() => deleteFile(confirm.file)}
          onCancel={() => setConfirm(null)}
        >
          <p>
            This permanently removes <strong>{confirm.file.file_name}</strong> from {project.name}.
            Values already read from it stay in the BOM. This can&apos;t be undone.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

export default function ProjectPage() {
  const { projectId } = useParams()
  // Keyed so switching projects starts fresh instead of showing the previous one.
  return <ProjectView key={projectId} projectId={projectId} />
}