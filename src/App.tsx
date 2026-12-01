import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthPortal } from './components/AuthPortal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AdminDashboard } from './components/dashboards/AdminDashboard';
import { StaffDashboard } from './components/dashboards/StaffDashboard';
import { StudentDashboard } from './components/dashboards/StudentDashboard';
import { TeacherDashboard } from './components/dashboards/TeacherDashboard';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ACCOUNT_TYPE_META } from './types/portal';

function PortalRouter() {
  const {
    firebaseUser,
    profile,
    isLoading,
    isDemoSession,
    needsProfileSetup,
  } = useAuth();

  const [hash, setHash] = useState(() => window.location.hash || '#/login');

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash || '#/login');
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Enforce strict role-specific dashboard routing when authenticated with profile
  useEffect(() => {
    if (isLoading) return;
    const isSignedInSession = Boolean(firebaseUser) || isDemoSession;
    if (isSignedInSession && profile && !needsProfileSetup) {
      const targetRoute = ACCOUNT_TYPE_META[profile.accountType].dashboardRoute;
      if (hash !== targetRoute) {
        window.location.hash = targetRoute;
      }
    } else if (!isSignedInSession && hash.startsWith('#/dashboard/')) {
      window.location.hash = '#/login';
    }
  }, [firebaseUser, isDemoSession, profile, isLoading, needsProfileSetup, hash]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-600 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-800" />
          <span>Loading campus portal...</span>
        </div>
      </div>
    );
  }

  if ((!firebaseUser && !isDemoSession) || needsProfileSetup || !profile) {
    const initialMode = hash === '#/signup' ? 'signup' : 'login';
    return <AuthPortal initialMode={initialMode} />;
  }

  switch (profile.accountType) {
    case 'admin':
      return <AdminDashboard />;
    case 'staff':
      return <StaffDashboard />;
    case 'teacher':
      return <TeacherDashboard />;
    case 'student':
      return <StudentDashboard />;
    default:
      return <AuthPortal initialMode="login" />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <PortalRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
