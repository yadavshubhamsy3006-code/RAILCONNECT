import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth, type UserRole } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';

import { HomePage } from './pages/HomePage';
import { SearchResultsPage } from './pages/SearchResultsPage';
import { BookingPage } from './pages/BookingPage';
import { PnrEnquiryPage } from './pages/PnrEnquiryPage';
import { LiveTrainStatusPage } from './pages/LiveTrainStatusPage';
import { AboutUsPage } from './pages/AboutUsPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';

import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminTrainsPage } from './pages/admin/AdminTrainsPage';
import { AdminStationsPage } from './pages/admin/AdminStationsPage';
import { AdminRoutesPage } from './pages/admin/AdminRoutesPage';
import { AdminSchedulesPage } from './pages/admin/AdminSchedulesPage';
import { AdminCoachesSeatsPage } from './pages/admin/AdminCoachesSeatsPage';
import { AdminPassengersPage } from './pages/admin/AdminPassengersPage';
import {
  AdminAuditLogsPage,
  AdminBookingsPage,
  AdminCancellationsPage,
  AdminPaymentsPage,
  AdminWaitlistPage,
} from './pages/admin/AdminOperationsPages';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { SqlCommandCenterPage } from './pages/admin/SqlCommandCenterPage';
import { AdminUsersSettingsPage } from './pages/admin/AdminUsersSettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ roles, children }: { roles?: UserRole[]; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FB] text-sm font-semibold text-slate-500">
        Verifying session...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public / Passenger Routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/search" element={<SearchResultsPage />} />
              <Route path="/book" element={<BookingPage />} />
              <Route path="/pnr" element={<PnrEnquiryPage />} />
              <Route path="/live-status" element={<LiveTrainStatusPage />} />
              <Route path="/about" element={<AboutUsPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route
                path="/my-bookings"
                element={
                  <ProtectedRoute>
                    <MyBookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/sql-lab"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF', 'STUDENT_SQL']}>
                    <SqlCommandCenterPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin & Staff Operations Routes */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/trains"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminTrainsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/stations"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminStationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/routes"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminRoutesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/schedules"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminSchedulesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/coaches"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminCoachesSeatsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/passengers"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminPassengersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/bookings"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminBookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/payments"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminPaymentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/cancellations"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminCancellationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/waitlist"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminWaitlistPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/reports"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/sql"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF', 'STUDENT_SQL']}>
                    <SqlCommandCenterPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/explorer"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF', 'STUDENT_SQL']}>
                    <SqlCommandCenterPage explorerOnly />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/audit-logs"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminAuditLogsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/settings"
                element={
                  <ProtectedRoute roles={['ADMIN', 'STAFF']}>
                    <AdminUsersSettingsPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
