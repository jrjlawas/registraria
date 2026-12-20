import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SnackbarProvider } from 'notistack';
import { isFirebaseConfigured } from '@/services/firebase/config';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { AuthProvider } from '@/contexts/AuthContext';
import { PermissionProvider } from '@/contexts/PermissionContext';
import { SetupRequiredNotice } from '@/components/feedback/SetupRequiredNotice';
import { MainLayout } from '@/layouts/MainLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';

import { LoginPage } from '@/pages/auth/LoginPage';
import { PublicTrackingPage } from '@/pages/tracking/PublicTrackingPage';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { StudentsPage } from '@/pages/students/StudentsPage';
import { StudentProfilePage } from '@/pages/students/StudentProfilePage';
import { StudentStatusesPage } from '@/pages/students/StudentStatusesPage';
import { DocumentTypesPage } from '@/pages/document-requests/DocumentTypesPage';
import { RequirementsConfigPage } from '@/pages/requirements/RequirementsConfigPage';
import { RequestStatusesPage } from '@/pages/document-requests/RequestStatusesPage';
import { DocumentRequestsPage } from '@/pages/document-requests/DocumentRequestsPage';
import { NewDocumentRequestPage } from '@/pages/document-requests/NewDocumentRequestPage';
import { DocumentRequestDetailPage } from '@/pages/document-requests/DocumentRequestDetailPage';
import { PrintableReceiptPage } from '@/pages/document-requests/PrintableReceiptPage';
import { PrintableChecklistPage } from '@/pages/document-requests/PrintableChecklistPage';
import { TasksPage } from '@/pages/tasks/TasksPage';
import { DocumentRepositoryPage } from '@/pages/document-repository/DocumentRepositoryPage';
import { PhysicalRecordsPage } from '@/pages/physical-records/PhysicalRecordsPage';
import { ReportsPage } from '@/pages/reports/ReportsPage';
import { UsersPage } from '@/pages/users/UsersPage';
import { SettingsPage } from '@/pages/settings/SettingsPage';
import { AuditLogsPage } from '@/pages/audit/AuditLogsPage';

export const App: React.FC = () => {
  if (!isFirebaseConfigured) {
    return (
      <SettingsProvider>
        <SetupRequiredNotice />
      </SettingsProvider>
    );
  }

  return (
    <SettingsProvider>
      <SnackbarProvider
        maxSnack={4}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        autoHideDuration={4000}
      >
        <AuthProvider>
          <PermissionProvider>
            <BrowserRouter>
              <Routes>
                {/* Public Routes */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/track/:trackingToken" element={<PublicTrackingPage />} />

                {/* Protected Application Routes */}
                <Route element={<ProtectedRoute />}>
                  <Route element={<MainLayout />}>
                    <Route
                      path="/"
                      element={
                        <ProtectedRoute module="dashboard" action="view">
                          <DashboardPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/students"
                      element={
                        <ProtectedRoute module="students" action="view">
                          <StudentsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/students/:id"
                      element={
                        <ProtectedRoute module="students" action="view">
                          <StudentProfilePage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/document-requests"
                      element={
                        <ProtectedRoute module="documentRequests" action="view">
                          <DocumentRequestsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/document-requests/new"
                      element={
                        <ProtectedRoute module="documentRequests" action="create">
                          <NewDocumentRequestPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/document-requests/:id"
                      element={
                        <ProtectedRoute module="documentRequests" action="view">
                          <DocumentRequestDetailPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/document-requests/:id/receipt"
                      element={
                        <ProtectedRoute module="documentRequests" action="print">
                          <PrintableReceiptPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/document-requests/:id/checklist"
                      element={
                        <ProtectedRoute module="documentRequests" action="print">
                          <PrintableChecklistPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/tasks"
                      element={
                        <ProtectedRoute module="tasks" action="view">
                          <TasksPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/document-repository"
                      element={
                        <ProtectedRoute module="documentRepository" action="view">
                          <DocumentRepositoryPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/physical-records"
                      element={
                        <ProtectedRoute module="physicalRecords" action="view">
                          <PhysicalRecordsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/reports"
                      element={
                        <ProtectedRoute module="reports" action="view">
                          <ReportsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/config/document-types"
                      element={
                        <ProtectedRoute module="documentTypes" action="view">
                          <DocumentTypesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/config/requirements"
                      element={
                        <ProtectedRoute module="requirements" action="view">
                          <RequirementsConfigPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/config/student-statuses"
                      element={
                        <ProtectedRoute module="studentStatuses" action="view">
                          <StudentStatusesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/config/request-statuses"
                      element={
                        <ProtectedRoute module="requestStatuses" action="view">
                          <RequestStatusesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/users"
                      element={
                        <ProtectedRoute module="users" action="view">
                          <UsersPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/settings"
                      element={
                        <ProtectedRoute module="settings" action="view">
                          <SettingsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/audit-logs"
                      element={
                        <ProtectedRoute module="auditLogs" action="view">
                          <AuditLogsPage />
                        </ProtectedRoute>
                      }
                    />
                  </Route>
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </PermissionProvider>
        </AuthProvider>
      </SnackbarProvider>
    </SettingsProvider>
  );
};

export default App;
