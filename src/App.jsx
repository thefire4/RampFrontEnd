import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import { RequireAdmin, RequireAuth } from './auth/guards.jsx'
import Login from './pages/Login.jsx'
import ProjectsList from './pages/ProjectsList.jsx'
import ProjectPage from './pages/ProjectPage.jsx'
import ChangePassword from './pages/ChangePassword.jsx'
import Users from './pages/Users.jsx'
import AllTasks from './pages/AllTasks.jsx'
import NotFound from './pages/NotFound.jsx'
import PlannedPage from './pages/PlannedPage.jsx'
import RecentActivity from './pages/RecentActivity.jsx'
import MissingItems from './pages/MissingItems.jsx'
import PartDetail from './pages/PartDetail.jsx'
import ActivityLog from './pages/ActivityLog.jsx'
import NewProject from './pages/NewProject.jsx'
import Vendors from './pages/Vendors.jsx'
import VendorDetail from './pages/VendorDetail.jsx'

export default function App() {
  return (
    <Routes>
      {/* Login sits outside the app shell */}
      <Route path="/login" element={<Login />} />

      {/* Everything else needs a session; logged-out users are sent to /login */}
      <Route element={<RequireAuth />}>
        {/* Every page inside here shares the header, nav and page shell */}
        <Route element={<Layout />}>
          <Route path="/" element={<Navigate to="/projects" replace />} />
          <Route path="/projects" element={<ProjectsList />} />
          <Route path="/projects/new" element={<NewProject />} />
          <Route path="/projects/:projectId" element={<ProjectPage />} />
          <Route path="/projects/:projectId/activity" element={<ActivityLog />} />
          <Route path="/projects/:projectId/missing" element={<MissingItems />} />
          <Route path="/projects/:projectId/parts/:partId" element={<PartDetail />} />
          <Route path="/vendors" element={<Vendors />} />
          <Route path="/vendors/:vendorId" element={<VendorDetail />} />
          <Route path="/tasks" element={<AllTasks />} />
          <Route path="/shipments" element={<PlannedPage section="shipments" />} />
          <Route path="/inventory" element={<PlannedPage section="inventory" />} />
          <Route path="/activity" element={<RecentActivity />} />
          <Route path="/account/password" element={<ChangePassword />} />

          {/* Admin-only pages */}
          <Route element={<RequireAdmin />}>
            <Route path="/users" element={<Users />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  )
}
