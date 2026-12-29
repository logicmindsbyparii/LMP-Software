import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import Layout from './components/Layout';
import { PageLoader } from './components/ui';
import Login from './pages/Login';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Attendance = lazy(() => import('./pages/Attendance'));
const Tasks = lazy(() => import('./pages/Tasks'));
const Projects = lazy(() => import('./pages/Projects'));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'));
const DailyReports = lazy(() => import('./pages/DailyReports'));
const CalendarPage = lazy(() => import('./pages/Calendar'));
const Leaves = lazy(() => import('./pages/Leaves'));
const Development = lazy(() => import('./pages/Development'));
const Marketing = lazy(() => import('./pages/Marketing'));
const Employees = lazy(() => import('./pages/Employees'));
const EmployeeProfile = lazy(() => import('./pages/EmployeeProfile'));
const Departments = lazy(() => import('./pages/Departments'));
const Analytics = lazy(() => import('./pages/Analytics'));
const ActivityLog = lazy(() => import('./pages/ActivityLog'));
const Announcements = lazy(() => import('./pages/Announcements'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Settings = lazy(() => import('./pages/Settings'));

function Protected({ children, roles }) {
  const { user, loading, token } = useAuth();
  const location = useLocation();
  if (loading || (token && !user)) return <div className="flex h-screen items-center justify-center"><PageLoader /></div>;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

const staff = ['admin', 'manager'];

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <Protected>
            <RealtimeProvider>
              <Layout />
            </RealtimeProvider>
          </Protected>
        }
      >
        {[
          ['/', <Dashboard />],
          ['/attendance', <Attendance />],
          ['/tasks', <Tasks />],
          ['/projects', <Projects />],
          ['/projects/:id', <ProjectDetail />],
          ['/daily-reports', <DailyReports />],
          ['/calendar', <CalendarPage />],
          ['/leaves', <Leaves />],
          ['/development', <Development />],
          ['/marketing', <Marketing />],
          ['/employees', <Protected roles={staff}><Employees /></Protected>],
          ['/employees/:id', <Protected roles={staff}><EmployeeProfile /></Protected>],
          ['/departments', <Protected roles={['admin']}><Departments /></Protected>],
          ['/analytics', <Protected roles={staff}><Analytics /></Protected>],
          ['/activity', <Protected roles={staff}><ActivityLog /></Protected>],
          ['/announcements', <Announcements />],
          ['/notifications', <Notifications />],
          ['/settings', <Settings />],
        ].map(([path, el]) => (
          <Route key={path} path={path} element={<Suspense fallback={<PageLoader />}>{el}</Suspense>} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
