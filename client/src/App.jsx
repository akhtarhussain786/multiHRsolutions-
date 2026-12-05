import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { AppShell } from './components/AppShell.jsx';

const LandingPage = lazy(() => import('./pages/LandingPage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const PublicVerifyPage = lazy(() => import('./pages/PublicVerifyPage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const CompanySetupPage = lazy(() => import('./pages/CompanySetupPage.jsx'));
const TemplatesPage = lazy(() => import('./pages/TemplatesPage.jsx'));
const EmployeesPage = lazy(() => import('./pages/EmployeesPage.jsx'));
const GeneratorPage = lazy(() => import('./pages/GeneratorPage.jsx'));
const CardsDesignerPage = lazy(() => import('./pages/CardsDesignerPage.jsx'));
const VerificationManagementPage = lazy(() => import('./pages/VerificationManagementPage.jsx'));
const DocumentHistoryPage = lazy(() => import('./pages/DocumentHistoryPage.jsx'));
const SettingsBackupPage = lazy(() => import('./pages/SettingsBackupPage.jsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center' }}>Loading workspace...</div>;
  }
  if (!user) {
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" state={{ from: returnTo }} replace />;
  }
  return children;
}

export default function App() {
  return (
    <Suspense fallback={<div style={{ padding: 40, textAlign: 'center' }}>Loading...</div>}>
      <Routes>
        {/* Public SEO Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/workflow" element={<LandingPage section="workflow" />} />
        <Route path="/documents" element={<LandingPage section="documents" />} />
        <Route path="/features" element={<LandingPage section="features" />} />
        <Route path="/capabilities" element={<LandingPage section="features" />} />
        <Route path="/companies" element={<LandingPage section="companies" />} />

        {/* Public QR Verification Routes */}
        <Route path="/verify" element={<PublicVerifyPage />} />
        <Route path="/verify/:token" element={<PublicVerifyPage />} />

        {/* Auth Route */}
        <Route path="/login" element={<LoginPage />} />

        {/* Protected Workspace Routes */}
        <Route
          path="/app"
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="dashboard" element={<Navigate to="/app" replace />} />
          <Route path="companies" element={<CompanySetupPage />} />
          <Route path="templates" element={<TemplatesPage />} />
          <Route path="employees" element={<EmployeesPage />} />
          <Route path="generator" element={<GeneratorPage />} />
          <Route path="cards" element={<CardsDesignerPage />} />
          <Route path="verification" element={<VerificationManagementPage />} />
          <Route path="history" element={<DocumentHistoryPage />} />
          <Route path="settings" element={<SettingsBackupPage />} />
        </Route>

        {/* Direct Workspace Shortcut Routes */}
        <Route path="/dashboard" element={<Navigate to="/app" replace />} />
        <Route path="/company-setup" element={<Navigate to="/app/companies" replace />} />
        <Route path="/templates" element={<Navigate to="/app/templates" replace />} />
        <Route path="/employees" element={<Navigate to="/app/employees" replace />} />
        <Route path="/generator" element={<Navigate to="/app/generator" replace />} />
        <Route path="/cards" element={<Navigate to="/app/cards" replace />} />
        <Route path="/verification" element={<Navigate to="/app/verification" replace />} />
        <Route path="/history" element={<Navigate to="/app/history" replace />} />
        <Route path="/settings" element={<Navigate to="/app/settings" replace />} />

        {/* Explicit 404 Route */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
