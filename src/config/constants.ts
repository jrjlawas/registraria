import type { PermissionAction, PermissionModule, SchoolSettings, UserPermissions } from '@/types';

export const COLLECTIONS = {
  users: 'users',
  userInvites: 'userInvites',
  departments: 'departments',
  programs: 'programs',
  students: 'students',
  studentStatuses: 'studentStatuses',
  studentAcademicHistory: 'studentAcademicHistory',
  documentTypes: 'documentTypes',
  requirementTemplates: 'requirementTemplates',
  documentRequests: 'documentRequests',
  requestRequirements: 'requestRequirements',
  requestStatuses: 'requestStatuses',
  requestStatusHistory: 'requestStatusHistory',
  requestTasks: 'requestTasks',
  requestNotes: 'requestNotes',
  documents: 'documents',
  storageLocations: 'storageLocations',
  documentMovements: 'documentMovements',
  publicTracking: 'publicTracking',
  systemSettings: 'systemSettings',
  auditLogs: 'auditLogs',
  counters: 'counters',
  roles: 'roles',
  documentTypeWorkflows: 'documentTypeWorkflows',
  requestWorkflowInstances: 'requestWorkflowInstances',
  requestWorkflowSteps: 'requestWorkflowSteps',
  requestWorkflowActions: 'requestWorkflowActions',
  requestAssignments: 'requestAssignments',
  conversations: 'conversations',
  userCommunicationSettings: 'userCommunicationSettings',
} as const;

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolName: 'Registraria Educational Institution',
  schoolShortName: 'Registraria',
  schoolTagline:
    "A centralized Student Records, Document Request, Filing, and Monitoring System for the Registrar's Office.",
  schoolAddress: 'Institutional Campus, Academic Avenue',
  contactNumber: '',
  officialEmail: '',
  website: '',
  registrarOfficeName: 'Office of the Registrar',
  logoUrl: '',
  logoStoragePath: '',
  secondaryLogoUrl: '',
  secondaryLogoStoragePath: '',
  loginBackgroundUrl: '',
  loginBackgroundStoragePath: '',
  primaryColor: '#1B365D',
  secondaryColor: '#2E6B9E',
  accentColor: '#C59B27',
  themeMode: 'light',
  loginMethods: {
    usernamePassword: false,
    google: true,
    emailMagicLink: false,
  },
};

export interface PermissionModuleDefinition {
  key: PermissionModule;
  label: string;
  description: string;
  actions: PermissionAction[];
}

export const PERMISSION_ACTION_LABELS: Record<PermissionAction, string> = {
  view: 'View',
  create: 'Create',
  edit: 'Edit',
  delete: 'Delete',
  assign: 'Assign',
  reassign: 'Reassign',
  approve: 'Approve',
  reject: 'Reject',
  returnForCorrection: 'Return',
  verify: 'Verify',
  process: 'Process',
  release: 'Release',
  print: 'Print',
  export: 'Export',
  import: 'Import',
  configure: 'Configure',
};

export const PERMISSION_MODULES: PermissionModuleDefinition[] = [
  { key: 'dashboard', label: 'Dashboard', description: 'Institutional summary metrics', actions: ['view'] },
  { key: 'students', label: 'Student Management', description: 'Student master list and profiles', actions: ['view', 'create', 'edit', 'delete', 'print', 'export', 'import'] },
  { key: 'studentStatuses', label: 'Student Status Config', description: 'Configure student classifications', actions: ['view', 'configure'] },
  { key: 'documentTypes', label: 'Document Type Config', description: 'Configure document types and categories', actions: ['view', 'configure'] },
  { key: 'workflows', label: 'Workflow Designer', description: 'Design, validate, and activate document workflows', actions: ['view', 'create', 'edit', 'delete', 'configure'] },
  { key: 'documentRequests', label: 'Document Requests', description: 'Process document requests, facilitators, and QR tracking', actions: ['view', 'create', 'edit', 'delete', 'assign', 'reassign', 'approve', 'reject', 'returnForCorrection', 'process', 'release', 'print', 'export'] },
  { key: 'approvalInbox', label: 'Approval Inbox', description: 'Act on assigned workflow approval and verification steps', actions: ['view', 'approve', 'reject', 'returnForCorrection', 'verify', 'process'] },
  { key: 'requirements', label: 'Requirements & Checklists', description: 'Requirement templates and verification', actions: ['view', 'create', 'edit', 'delete', 'verify', 'print', 'configure'] },
  { key: 'requestStatuses', label: 'Request Status Config', description: 'Configure workflow statuses', actions: ['view', 'configure'] },
  { key: 'tasks', label: 'Tasks & Action Items', description: 'Staff task assignment and tracking', actions: ['view', 'create', 'edit', 'delete', 'assign', 'reassign', 'print', 'export'] },
  { key: 'documentRepository', label: 'Document Repository', description: 'External digital document links', actions: ['view', 'create', 'edit', 'delete', 'export', 'print'] },
  { key: 'physicalRecords', label: 'Physical Records Locator', description: 'Storage hierarchies and movements', actions: ['view', 'create', 'edit', 'delete', 'configure', 'export'] },
  { key: 'communication', label: 'Communication & Chat', description: 'Real-time direct, group, department, and request chat', actions: ['view', 'create', 'edit', 'delete', 'configure'] },
  { key: 'reports', label: 'Reports & Analytics', description: 'Request, workflow, facilitator, and student reports', actions: ['view', 'export', 'print'] },
  { key: 'users', label: 'User Management', description: 'Pre-provision accounts, roles, and departments', actions: ['view', 'create', 'edit', 'delete', 'configure'] },
  { key: 'roles', label: 'Role Management', description: 'Configure RBAC roles, permissions, and data scopes', actions: ['view', 'create', 'edit', 'delete', 'configure'] },
  { key: 'departments', label: 'Department Management', description: 'Manage departments, heads, and staff assignments', actions: ['view', 'create', 'edit', 'delete', 'assign', 'configure'] },
  { key: 'settings', label: 'System Settings', description: 'School branding, logos, retention, and programs', actions: ['view', 'configure'] },
  { key: 'auditLogs', label: 'Audit Logs', description: 'Read-only system activity audit trail', actions: ['view', 'export'] },
];

export function buildFullAdminPermissions(): UserPermissions {
  const perms: UserPermissions = {};
  for (const mod of PERMISSION_MODULES) {
    perms[mod.key] = {};
    for (const action of mod.actions) {
      perms[mod.key]![action] = true;
    }
  }
  return perms;
}

export function buildDefaultStaffPermissions(): UserPermissions {
  return {
    dashboard: { view: true },
    students: { view: true, create: true, edit: true, print: true },
    documentRequests: { view: true, create: true, edit: true, print: true },
    requirements: { view: true, verify: true, print: true },
    tasks: { view: true, edit: true },
    documentRepository: { view: true },
    physicalRecords: { view: true },
  };
}

export const INITIAL_STUDENT_STATUSES = [
  { statusName: 'Freshman', description: 'Newly admitted first-year student', color: '#0284C7', isDefault: false, displayOrder: 1 },
  { statusName: 'Currently Enrolled', description: 'Actively enrolled student for the current term', color: '#16A34A', isDefault: true, displayOrder: 2 },
  { statusName: 'Returnee', description: 'Student returning after a leave of absence', color: '#0D9488', isDefault: false, displayOrder: 3 },
  { statusName: 'Graduated', description: 'Completed program requirements and graduated', color: '#7C3AED', isDefault: false, displayOrder: 4 },
  { statusName: 'Transferred', description: 'Transferred to another educational institution', color: '#D97706', isDefault: false, displayOrder: 5 },
  { statusName: 'Dropped', description: 'Officially or unofficially dropped out', color: '#DC2626', isDefault: false, displayOrder: 6 },
];

export const INITIAL_REQUEST_STATUSES = [
  { statusName: 'Submitted', description: 'Request has been logged and awaits initial check', color: '#64748B', category: 'Pending' as const, isDefault: true, isTerminal: false, isReadyForRelease: false, studentFacingDefaultMessage: "Your document request has been received by the Registrar's Office.", displayOrder: 1 },
  { statusName: 'For Verification', description: 'Documents and student records are being verified', color: '#0284C7', category: 'Pending' as const, isDefault: false, isTerminal: false, isReadyForRelease: false, studentFacingDefaultMessage: 'Your request is currently undergoing verification.', displayOrder: 2 },
  { statusName: 'Requirements Pending', description: 'Waiting for missing or unverified requirements', color: '#D97706', category: 'Pending' as const, isDefault: false, isTerminal: false, isReadyForRelease: false, studentFacingDefaultMessage: 'Please submit the remaining required items to proceed with your request.', displayOrder: 3 },
  { statusName: 'For Processing', description: 'Requirements complete; queued for processing', color: '#2563EB', category: 'In Progress' as const, isDefault: false, isTerminal: false, isReadyForRelease: false, studentFacingDefaultMessage: 'Your request is queued for document preparation.', displayOrder: 4 },
  { statusName: 'In Progress', description: 'Document is actively being prepared by staff', color: '#4F46E5', category: 'In Progress' as const, isDefault: false, isTerminal: false, isReadyForRelease: false, studentFacingDefaultMessage: 'Your requested document is currently being prepared.', displayOrder: 5 },
  { statusName: 'For Approval', description: 'Prepared document awaiting authorized signatory approval', color: '#7C3AED', category: 'In Progress' as const, isDefault: false, isTerminal: false, isReadyForRelease: false, studentFacingDefaultMessage: 'Your document is awaiting final review and signature.', displayOrder: 6 },
  { statusName: 'Approved', description: 'Document approved and ready for release staging', color: '#059669', category: 'Completed' as const, isDefault: false, isTerminal: false, isReadyForRelease: false, studentFacingDefaultMessage: 'Your document has been approved and is being prepared for release.', displayOrder: 7 },
  { statusName: 'Ready for Release', description: 'Document is finalized and available for pickup', color: '#16A34A', category: 'Completed' as const, isDefault: false, isTerminal: false, isReadyForRelease: true, studentFacingDefaultMessage: "Your document is READY FOR RELEASE. Please visit the Registrar's Office to claim it.", displayOrder: 8 },
  { statusName: 'Released', description: 'Document has been claimed by the student or representative', color: '#15803D', category: 'Completed' as const, isDefault: false, isTerminal: true, isReadyForRelease: false, studentFacingDefaultMessage: 'Your document has been released. Thank you.', displayOrder: 9 },
  { statusName: 'On Hold', description: 'Request temporarily paused pending clarification or clearance', color: '#EA580C', category: 'Pending' as const, isDefault: false, isTerminal: false, isReadyForRelease: false, studentFacingDefaultMessage: "Your request is currently on hold. Please coordinate with the Registrar's Office.", displayOrder: 10 },
  { statusName: 'Rejected', description: 'Request declined due to ineligible or invalid submission', color: '#DC2626', category: 'Closed' as const, isDefault: false, isTerminal: true, isReadyForRelease: false, studentFacingDefaultMessage: "Your request could not be processed. Please contact the Registrar's Office for details.", displayOrder: 11 },
  { statusName: 'Cancelled', description: 'Request withdrawn or cancelled', color: '#991B1B', category: 'Closed' as const, isDefault: false, isTerminal: true, isReadyForRelease: false, studentFacingDefaultMessage: 'This document request has been cancelled.', displayOrder: 12 },
];

export const INITIAL_DOCUMENT_TYPES = [
  {
    documentTypeName: 'Transcript of Records (TOR)',
    code: 'TOR',
    description: 'Official academic transcript listing all subjects taken and grades earned.',
    processingDays: 7,
    processingInstructions: 'Verify clearance and payment before preparing official transcript.',
    displayOrder: 1,
    requirements: [
      { requirementName: 'Clearance', description: 'Signed institutional clearance form', isMandatory: true },
      { requirementName: 'Valid School ID', description: 'Photocopy or presentation of valid ID', isMandatory: true },
      { requirementName: 'Request Form', description: 'Accomplished document request form', isMandatory: true },
      { requirementName: 'Payment Verification', description: 'Official receipt or payment verification slip', isMandatory: true },
    ],
  },
  {
    documentTypeName: 'Certificate of Enrollment',
    code: 'COE',
    description: 'Official certification verifying current or past enrollment status.',
    processingDays: 2,
    processingInstructions: 'Confirm enrollment term and active student status before issuance.',
    displayOrder: 2,
    requirements: [
      { requirementName: 'Valid School ID', description: 'Presentation of valid student ID', isMandatory: true },
      { requirementName: 'Request Form', description: 'Accomplished document request form', isMandatory: true },
    ],
  },
  {
    documentTypeName: 'Certificate of Grades',
    code: 'COG',
    description: 'Certified summary of grades for a specific term or academic year.',
    processingDays: 3,
    processingInstructions: 'Validate posted grades with academic records prior to signing.',
    displayOrder: 3,
    requirements: [
      { requirementName: 'Valid School ID', description: 'Presentation of valid student ID', isMandatory: true },
      { requirementName: 'Payment Verification', description: 'Official receipt for document fee', isMandatory: true },
    ],
  },
  {
    documentTypeName: 'Good Moral Certificate',
    code: 'GMC',
    description: 'Certification of good moral standing issued for transfer, employment, or scholarship.',
    processingDays: 3,
    processingInstructions: 'Confirm no pending disciplinary cases prior to issuance.',
    displayOrder: 4,
    requirements: [
      { requirementName: 'Guidance Clearance', description: 'Clearance from Student Affairs / Guidance Office', isMandatory: true },
      { requirementName: 'Valid School ID', description: 'Presentation of valid ID', isMandatory: true },
    ],
  },
  {
    documentTypeName: 'Diploma',
    code: 'DIP',
    description: 'Official institutional diploma or certified true copy.',
    processingDays: 14,
    processingInstructions: 'Verify graduation records and archival copy before printing.',
    displayOrder: 5,
    requirements: [
      { requirementName: 'Graduation Clearance', description: 'Completed graduation clearance form', isMandatory: true },
      { requirementName: 'Valid Government/School ID', description: 'Presentation of valid identification', isMandatory: true },
      { requirementName: 'Payment Verification', description: 'Official receipt for diploma issuance', isMandatory: true },
    ],
  },
  {
    documentTypeName: 'Certificate of Graduation',
    code: 'CGR',
    description: 'Official certification stating program completion and date of graduation.',
    processingDays: 3,
    processingInstructions: 'Confirm official graduation date in student academic history.',
    displayOrder: 6,
    requirements: [
      { requirementName: 'Valid ID', description: 'Photocopy or presentation of valid ID', isMandatory: true },
      { requirementName: 'Payment Verification', description: 'Official receipt for certificate fee', isMandatory: true },
    ],
  },
  {
    documentTypeName: 'Certificate of Transfer Credentials',
    code: 'CTC',
    description: 'Honorable dismissal and transfer credentials for transferring students.',
    processingDays: 5,
    processingInstructions: 'Ensure complete institutional clearance before issuing transfer credentials.',
    displayOrder: 7,
    requirements: [
      { requirementName: 'Clearance', description: 'Complete institutional clearance', isMandatory: true },
      { requirementName: 'Request Letter', description: 'Formal letter stating transfer reason', isMandatory: true },
      { requirementName: 'Payment Verification', description: 'Official receipt for transfer credentials', isMandatory: true },
    ],
  },
  {
    documentTypeName: 'Authentication of School Records',
    code: 'ASR',
    description: 'Certified true copy / authentication of previously issued institutional documents.',
    processingDays: 4,
    processingInstructions: 'Compare submitted photocopies against official master records.',
    displayOrder: 8,
    requirements: [
      { requirementName: 'Photocopy of Document', description: 'Clear copies of records for authentication', isMandatory: true },
      { requirementName: 'Original Document (if available)', description: 'Original copy for sight verification', isMandatory: false },
      { requirementName: 'Payment Verification', description: 'Official receipt for authentication fee', isMandatory: true },
    ],
  },
];

export const STORAGE_LOCATION_TYPES = [
  'Building',
  'Floor',
  'Room',
  'Storage Area',
  'Cabinet',
  'Drawer',
  'Shelf',
  'Folder',
  'Box',
] as const;

export const PHYSICAL_AVAILABILITY_STATUSES = [
  'Available',
  'Borrowed',
  'In Transit',
  'Under Verification',
  'Archived',
  'Missing',
] as const;

export const TASK_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'] as const;
export const TASK_STATUSES = ['Pending', 'In Progress', 'For Review', 'Completed', 'Cancelled'] as const;
export const REQUIREMENT_STATUSES = ['Pending', 'Submitted', 'Verified', 'Rejected', 'Waived'] as const;
export const ACCOUNT_STATUSES = ['Pending Approval', 'Active', 'Inactive', 'Suspended'] as const;
export const ACADEMIC_YEARS = ['2023-2024', '2024-2025', '2025-2026', '2026-2027', '2027-2028'];
export const YEAR_LEVELS = [
  'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12',
  '1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', 'Graduate', 'Alumni',
];
