import React from 'react';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import FolderSharedOutlinedIcon from '@mui/icons-material/FolderSharedOutlined';
import WarehouseOutlinedIcon from '@mui/icons-material/WarehouseOutlined';
import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined';
import ManageAccountsOutlinedIcon from '@mui/icons-material/ManageAccountsOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import HistoryEduOutlinedIcon from '@mui/icons-material/HistoryEduOutlined';
import LabelOutlinedIcon from '@mui/icons-material/LabelOutlined';
import RuleOutlinedIcon from '@mui/icons-material/RuleOutlined';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import ChatOutlinedIcon from '@mui/icons-material/ChatOutlined';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import type { PermissionModule } from '@/types';

export interface NavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
  module: PermissionModule;
  section: 'Main' | 'Records' | 'Configuration' | 'Administration';
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: <DashboardOutlinedIcon fontSize="small" />, module: 'dashboard', section: 'Main' },
  { label: 'Document Requests', path: '/document-requests', icon: <DescriptionOutlinedIcon fontSize="small" />, module: 'documentRequests', section: 'Main' },
  { label: 'Approval Inbox', path: '/approval-inbox', icon: <InboxOutlinedIcon fontSize="small" />, module: 'approvalInbox', section: 'Main' },
  { label: 'Messages', path: '/messages', icon: <ChatOutlinedIcon fontSize="small" />, module: 'communication', section: 'Main' },
  { label: 'Tasks & Action Items', path: '/tasks', icon: <TaskAltOutlinedIcon fontSize="small" />, module: 'tasks', section: 'Main' },
  { label: 'Student Master List', path: '/students', icon: <PeopleOutlineIcon fontSize="small" />, module: 'students', section: 'Records' },
  { label: 'Document Repository', path: '/document-repository', icon: <FolderSharedOutlinedIcon fontSize="small" />, module: 'documentRepository', section: 'Records' },
  { label: 'Physical Records', path: '/physical-records', icon: <WarehouseOutlinedIcon fontSize="small" />, module: 'physicalRecords', section: 'Records' },
  { label: 'Reports & Analytics', path: '/reports', icon: <BarChartOutlinedIcon fontSize="small" />, module: 'reports', section: 'Records' },
  { label: 'Document Types', path: '/config/document-types', icon: <ArticleOutlinedIcon fontSize="small" />, module: 'documentTypes', section: 'Configuration' },
  { label: 'Requirement Templates', path: '/config/requirements', icon: <AssignmentTurnedInOutlinedIcon fontSize="small" />, module: 'requirements', section: 'Configuration' },
  { label: 'Student Statuses', path: '/config/student-statuses', icon: <LabelOutlinedIcon fontSize="small" />, module: 'studentStatuses', section: 'Configuration' },
  { label: 'Request Statuses', path: '/config/request-statuses', icon: <RuleOutlinedIcon fontSize="small" />, module: 'requestStatuses', section: 'Configuration' },
  { label: 'User Management', path: '/users', icon: <ManageAccountsOutlinedIcon fontSize="small" />, module: 'users', section: 'Administration' },
  { label: 'Roles & Permissions', path: '/roles', icon: <AdminPanelSettingsOutlinedIcon fontSize="small" />, module: 'roles', section: 'Administration' },
  { label: 'Departments', path: '/departments', icon: <BusinessOutlinedIcon fontSize="small" />, module: 'departments', section: 'Administration' },
  { label: 'System Settings', path: '/settings', icon: <SettingsOutlinedIcon fontSize="small" />, module: 'settings', section: 'Administration' },
  { label: 'Audit Logs', path: '/audit-logs', icon: <HistoryEduOutlinedIcon fontSize="small" />, module: 'auditLogs', section: 'Administration' },
];

export const ROUTE_LABELS: Record<string, string> = {
  '': 'Dashboard',
  students: 'Students',
  'document-requests': 'Document Requests',
  'approval-inbox': 'Approval Inbox',
  messages: 'Messages',
  tasks: 'Tasks & Action Items',
  'document-repository': 'Document Repository',
  'physical-records': 'Physical Records',
  reports: 'Reports & Analytics',
  config: 'Configuration',
  'document-types': 'Document Types',
  workflows: 'Workflow Designer',
  requirements: 'Requirement Templates',
  'student-statuses': 'Student Statuses',
  'request-statuses': 'Request Statuses',
  users: 'User Management',
  roles: 'Roles & Permissions',
  departments: 'Departments',
  settings: 'System Settings',
  'audit-logs': 'Audit Logs',
  new: 'New',
  receipt: 'Receipt',
  checklist: 'Requirements Checklist',
};
