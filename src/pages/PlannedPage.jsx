import { Link } from 'react-router-dom'

// RAMP-169: sections that are planned but not part of this version (Shipments, Inventory).
// They say what they will do, and where the related information lives today.
const PLANNED = {
  shipments: {
    title: 'Shipments',
    summary: 'Track materials on their way to BTU: what was shipped, by whom, and when it should arrive.',
    today: <>Until then, each BOM line&apos;s <strong>Supplied by</strong>, <strong>Required arrival</strong> and <strong>Status</strong> show where a material is. Lines past their arrival date are marked Late.</>,
  },
  inventory: {
    title: 'Inventory',
    summary: 'See which materials BTU has in stock, how much, and which projects need them.',
    today: <>Until then, a BOM line with the sourcing status <strong>In stock</strong> has arrived at BTU.</>,
  },
}

export default function PlannedPage({ section }) {
  const page = PLANNED[section]
  return (
    <>
      <div className="page-header">
        <div className="project-title">
          <h1>{page.title}</h1>
          <span className="badge badge-planned">Planned</span>
        </div>
        <p>{page.summary}</p>
      </div>
      <section className="panel planned-panel" aria-label="About this section">
        <p>This section is planned for a future version of RAMP CORE OS.</p>
        <p>{page.today}</p>
        <div>
          <Link to="/projects" className="secondary-button link-button">Go to projects</Link>
        </div>
      </section>
    </>
  )
}
