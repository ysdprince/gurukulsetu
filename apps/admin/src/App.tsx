import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './components/Toast';
import { AdminAuthProvider, useAdminAuth } from './context/AdminAuthContext';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { ForcePasswordChangePage } from './pages/ForcePasswordChangePage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { StudentsPage } from './pages/StudentsPage';
import { CoursesPage } from './pages/CoursesPage';
import { AssignAccessPage } from './pages/AssignAccessPage';
import { PlatformsPage } from './pages/PlatformsPage';
import { CertificatesAdminPage } from './pages/CertificatesAdminPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { StoragePage } from './pages/StoragePage';
import { AdminSettingsPage } from './pages/AdminSettingsPage';

function AdminProtected({
  children,
  allowMustChange = false,
}: {
  children: React.ReactNode;
  allowMustChange?: boolean;
}) {
  const { admin, loading } = useAdminAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FC] dark:bg-[#0B1120] text-sm text-slate-500">
        Loading GurukulSetu Admin...
      </div>
    );
  }
  if (!admin) {
    return <Navigate to="/login" replace />;
  }
  if (admin.mustChangePassword && !allowMustChange) {
    return <Navigate to="/force-password-change" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AdminAuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<AdminLoginPage />} />
              <Route
                path="/force-password-change"
                element={
                  <AdminProtected allowMustChange>
                    <ForcePasswordChangePage />
                  </AdminProtected>
                }
              />
              <Route
                path="/dashboard"
                element={
                  <AdminProtected>
                    <AdminDashboardPage />
                  </AdminProtected>
                }
              />
              <Route
                path="/students"
                element={
                  <AdminProtected>
                    <StudentsPage />
                  </AdminProtected>
                }
              />
              <Route
                path="/courses"
                element={
                  <AdminProtected>
                    <CoursesPage />
                  </AdminProtected>
                }
              />
              <Route
                path="/access"
                element={
                  <AdminProtected>
                    <AssignAccessPage />
                  </AdminProtected>
                }
              />
              <Route
                path="/platforms"
                element={
                  <AdminProtected>
                    <PlatformsPage />
                  </AdminProtected>
                }
              />
              <Route
                path="/certificates"
                element={
                  <AdminProtected>
                    <CertificatesAdminPage />
                  </AdminProtected>
                }
              />
              <Route
                path="/analytics"
                element={
                  <AdminProtected>
                    <AnalyticsPage />
                  </AdminProtected>
                }
              />
              <Route
                path="/storage"
                element={
                  <AdminProtected>
                    <StoragePage />
                  </AdminProtected>
                }
              />
              <Route
                path="/settings"
                element={
                  <AdminProtected>
                    <AdminSettingsPage />
                  </AdminProtected>
                }
              />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BrowserRouter>
        </AdminAuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
