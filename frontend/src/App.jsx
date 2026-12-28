import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { Spinner } from './components/ui';
import AppLayout from './components/layout/AppLayout';
import Login from './pages/Login';
import Dashboard from './pages/dashboard';
import CaseList from './pages/cases/CaseList';
import CaseDetail from './pages/cases/CaseDetail';
import NewCase from './pages/cases/NewCase';
import Assignment from './pages/Assignment';
import Reviews from './pages/Reviews';
import Instructions from './pages/Instructions';
import Subdivisions from './pages/org/Subdivisions';
import SubdivisionDetail from './pages/org/SubdivisionDetail';
import StationDetail from './pages/org/StationDetail';
import Profile from './pages/Profile';
import { NotFound, Forbidden } from './pages/Errors';

function RequireAuth({ children }) {
  const { user, loading, signedOut } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner label="Loading..." className="h-screen" />;
  if (!user) return <Navigate to="/login" replace state={signedOut ? undefined : { from: location.pathname + location.search }} />;
  return children;
}

/** Frontend role guard (the backend enforces the same rules independently). */
function RequireRole({ roles, children }) {
  const { user } = useAuth();
  return roles.includes(user.role) ? children : <Forbidden />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="cases" element={<CaseList />} />
        <Route path="cases/new" element={<RequireRole roles={['SHO']}><NewCase /></RequireRole>} />
        <Route path="cases/:id" element={<CaseDetail />} />
        <Route path="assignment" element={<RequireRole roles={['SHO']}><Assignment /></RequireRole>} />
        <Route path="reviews" element={<RequireRole roles={['SHO']}><Reviews /></RequireRole>} />
        <Route path="instructions" element={<RequireRole roles={['IO']}><Instructions /></RequireRole>} />
        <Route path="subdivisions" element={<RequireRole roles={['DCP']}><Subdivisions /></RequireRole>} />
        <Route path="subdivisions/:id" element={<RequireRole roles={['ACP', 'DCP']}><SubdivisionDetail /></RequireRole>} />
        <Route path="stations/:id" element={<RequireRole roles={['SHO', 'ACP', 'DCP']}><StationDetail /></RequireRole>} />
        <Route path="profile" element={<Profile />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
