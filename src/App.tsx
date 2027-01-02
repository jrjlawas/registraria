import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SnackbarProvider } from 'notistack';
import { isFirebaseConfigured } from '@/services/firebase/config';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { AuthProvider } from '@/contexts/AuthContext';
import { PermissionProvider } from '@/contexts/PermissionContext';
import { SetupRequiredNotice } from '@/components/feedback/SetupRequiredNotice';
import { MainLayout } from '@/layouts/MainLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';

const LoginPage = lazy(() =>
  import('@/pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const PublicTrackingPage = lazy(() =>
  import('@/pages/tracking/PublicTrackingPage').then((m) => ({
    default: m.PublicTrackingPage,
  }))
);
const DashboardPage = lazy(() =>
  import('@/pages/dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  }))
);
const StudentsPage = lazy(() =>
  import('@/pages/students/StudentsPage').then((m) => ({
    default: m.StudentsPage,
  }))
);
const StudentProfilePage = lazy(() =>
  import('@/pages/students/StudentProfilePage').then((m) => ({
    default: m.StudentProfilePage,
  }))
);
const StudentStatusesPage = lazy(() =>
  import('@/pages/students/StudentStatusesPage').then((m) => ({
    default: m.StudentStatusesPage,
  }))
);
const DocumentTypesPage = lazy(() =>
  import('@/pages/document-requests/DocumentTypesPage').then((m) => ({
    default: m.DocumentTypesPage,
  }))
);
const RequirementsConfigPage = lazy(() =>
  import('@/pages/requirements/RequirementsConfigPage').then((m) => ({
    default: m.RequirementsConfigPage,
  }))
);
const RequestStatusesPage = lazy(() =>
  import('@/pages/document-requests/RequestStatusesPage').then((m) => ({
    default: m.RequestStatusesPage,
  }))
);
const DocumentRequestsPage = lazy(() =>
  import('@/pages/document-requests/DocumentRequestsPage').then((m) => ({
    default: m.DocumentRequestsPage,
  }))
);
const NewDocumentRequestPage = lazy(() =>
  import('@/pages/document-requests/NewDocumentRequestPage').then((m) => ({
    default: m.NewDocumentRequestPage,
  }))
);
const DocumentRequestDetailPage = lazy(() =>
  import('@/pages/document-requests/DocumentRequestDetailPage').then((m) => ({
    default: m.DocumentRequestDetailPage,
  }))
);
const PrintableReceiptPage = lazy(() =>
  import('@/pages/document-requests/PrintableReceiptPage').then((m) => ({
    default: m.PrintableReceiptPage,
  }))
);
const PrintableChecklistPage = lazy(() =>
  import('@/pages/document-requests/PrintableChecklistPage').then((m) => ({
    default: m.PrintableChecklistPage,
  }))
);
const TasksPage = lazy(() =>
  import('@/pages/tasks/TasksPage').then((m) => ({ default: m.TasksPage }))
);
const DocumentRepositoryPage = lazy(() =>
  import('@/pages/document-repository/DocumentRepositoryPage').then((m) => ({
    default: m.DocumentRepositoryPage,
  }))
);
const PhysicalRecordsPage = lazy(() =>
  import('@/pages/physical-records/PhysicalRecordsPage').then((m) => ({
    default: m.PhysicalRecordsPage,
  }))
);
const ReportsPage = lazy(() =>
  import('@/pages/reports/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const UsersPage = lazy(() =>
  import('@/pages/users/UsersPage').then((m) => ({ default: m.UsersPage }))
);
const SettingsPage = lazy(() =>
  import('@/pages/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  }))
);
const AuditLogsPage = lazy(() =>
  import('@/pages/audit/AuditLogsPage').then((m) => ({
    default: m.AuditLogsPage,
  }))
);
const RolesPage = lazy(() =>
  import('@/pages/roles/RolesPage').then((m) => ({ default: m.RolesPage }))
);
const DepartmentsPage = lazy(() =>
  import('@/pages/departments/DepartmentsPage').then((m) => ({
    default: m.DepartmentsPage,
  }))
);
const WorkflowDesignerPage = lazy(() =>
  import('@/pages/workflows/WorkflowDesignerPage').then((m) => ({
    default: m.WorkflowDesignerPage,
  }))
);
const ApprovalInboxPage = lazy(() =>
  import('@/pages/workflows/ApprovalInboxPage').then((m) => ({
    default: m.ApprovalInboxPage,
  }))
);
const MessagesPage = lazy(() =>
  import('@/pages/communication/MessagesPage').then((m) => ({
    default: m.MessagesPage,
  }))
);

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
              <Suspense
                fallback={
                  <div style={{ padding: 24 }}>
                    <SkeletonLoader variant="table" />
                  </div>
                }
              >
                <Routes>
                  {/* Public Routes */}
                  <Route path="/login" element={<LoginPage />} />
                  <Route
                    path="/track/:trackingToken"
                    element={<PublicTrackingPage />}
                  />

                  {/* Protected Application Routes */}
                  <Route element={<ProtectedRoute />}>
                    <Route element={<MainLayout />}>
                      <Route
                        path="/"
                        element={
                          <ProtectedRoute module="dashboard" action="view">
                            <Suspense fallback={<SkeletonLoader variant="dashboard" />}>
                              <DashboardPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/students"
                        element={
                          <ProtectedRoute module="students" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <StudentsPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/students/:id"
                        element={
                          <ProtectedRoute module="students" action="view">
                            <Suspense fallback={<SkeletonLoader variant="detail" />}>
                              <StudentProfilePage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/document-requests"
                        element={
                          <ProtectedRoute module="documentRequests" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <DocumentRequestsPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/document-requests/new"
                        element={
                          <ProtectedRoute module="documentRequests" action="create">
                            <Suspense fallback={<SkeletonLoader variant="form" />}>
                              <NewDocumentRequestPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/document-requests/:id"
                        element={
                          <ProtectedRoute module="documentRequests" action="view">
                            <Suspense fallback={<SkeletonLoader variant="detail" />}>
                              <DocumentRequestDetailPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/document-requests/:id/receipt"
                        element={
                          <ProtectedRoute module="documentRequests" action="print">
                            <Suspense fallback={<SkeletonLoader variant="form" />}>
                              <PrintableReceiptPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/document-requests/:id/checklist"
                        element={
                          <ProtectedRoute module="documentRequests" action="print">
                            <Suspense fallback={<SkeletonLoader variant="form" />}>
                              <PrintableChecklistPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/tasks"
                        element={
                          <ProtectedRoute module="tasks" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <TasksPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/document-repository"
                        element={
                          <ProtectedRoute module="documentRepository" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <DocumentRepositoryPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/physical-records"
                        element={
                          <ProtectedRoute module="physicalRecords" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <PhysicalRecordsPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/reports"
                        element={
                          <ProtectedRoute module="reports" action="view">
                            <Suspense fallback={<SkeletonLoader variant="dashboard" />}>
                              <ReportsPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/config/document-types"
                        element={
                          <ProtectedRoute module="documentTypes" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <DocumentTypesPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/config/requirements"
                        element={
                          <ProtectedRoute module="requirements" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <RequirementsConfigPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/config/student-statuses"
                        element={
                          <ProtectedRoute module="studentStatuses" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <StudentStatusesPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/config/request-statuses"
                        element={
                          <ProtectedRoute module="requestStatuses" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <RequestStatusesPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/users"
                        element={
                          <ProtectedRoute module="users" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <UsersPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/settings"
                        element={
                          <ProtectedRoute module="settings" action="view">
                            <Suspense fallback={<SkeletonLoader variant="form" />}>
                              <SettingsPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/audit-logs"
                        element={
                          <ProtectedRoute module="auditLogs" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <AuditLogsPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/roles"
                        element={
                          <ProtectedRoute module="roles" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <RolesPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/departments"
                        element={
                          <ProtectedRoute module="departments" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <DepartmentsPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/config/workflows/:documentTypeId"
                        element={
                          <ProtectedRoute module="workflows" action="view">
                            <Suspense fallback={<SkeletonLoader variant="form" />}>
                              <WorkflowDesignerPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/approval-inbox"
                        element={
                          <ProtectedRoute module="approvalInbox" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <ApprovalInboxPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/messages"
                        element={
                          <ProtectedRoute module="communication" action="view">
                            <Suspense fallback={<SkeletonLoader variant="table" />}>
                              <MessagesPage />
                            </Suspense>
                          </ProtectedRoute>
                        }
                      />
                    </Route>
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </PermissionProvider>
        </AuthProvider>
      </SnackbarProvider>
    </SettingsProvider>
  );
};

export default App;
