import { Link, useLocation } from 'react-router-dom'

// RAMP-169: an address that doesn't match any page (used to say "Coming in a later sprint")
export default function NotFound() {
  const { pathname } = useLocation()
  return (
    <div className="empty-state" role="alert">
      <h1>Page not found</h1>
      <p>There&apos;s no page at <code>{pathname}</code>. The link may be wrong or out of date.</p>
      <Link to="/projects" className="primary-button link-button">Go to projects</Link>
    </div>
  )
}
