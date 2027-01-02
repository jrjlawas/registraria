import type { Timestamp } from 'firebase/firestore';

export type FirestoreDate = Timestamp | Date | string | null;
export type UserRole = 'Admin' | 'User';
export type AccountStatus = 'Pending Approval' | 'Active' | 'Inactive' | 'Suspended';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'assign'
  | 'reassign'
  | 'approve'
  | 'reject'
  | 'returnForCorrection'
  | 'verify'
  | 'process'
  | 'release'
  | 'print'
  | 'export'
  | 'import'
  | 'configure';

export type PermissionModule =
  | 'dashboard'
  | 'students'
  | 'studentStatuses'
  | 'documentTypes'
  | 'documentRequests'
  | 'requirements'
  | 'requestStatuses'
  | 'tasks'
  | 'documentRepository'
  | 'physicalRecords'
  | 'reports'
  | 'users'
  | 'roles'
  | 'departments'
  | 'workflows'
  | 'approvalInbox'
  | 'communication'
  | 'settings'
  | 'auditLogs';

export type DataAccessScope =
  | 'Global'
  | 'Assigned Departments'
  | 'Assigned Records Only'
  | 'Restricted';

export interface CommunicationPermissions {
  canCreateConversation: boolean;
  canCreateGroup: boolean;
  canAddParticipants: boolean;
  canManageGroup: boolean;
  canEditMessages: boolean;
  canDeleteMessages: boolean;
  canAccessDepartmentChat: boolean;
  canAccessRequestChat: boolean;
}

export interface RoleDefinition {
  id: string;
  roleName: string;
  roleCode: string;
  description: string;
  isSystemAdmin: boolean;
  isActive: boolean;
  permissions: UserPermissions;
  dataScopes: Partial<Record<PermissionModule, DataAccessScope>>;
  communicationPermissions: CommunicationPermissions;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  createdBy: string;
}

export type UserPermissions = Partial<
  Record<PermissionModule, Partial<Record<PermissionAction, boolean>>>
>;

export interface UserProfile {
  uid: string;
  email: string;
  normalizedEmail: string;
  username?: string;
  normalizedUsername?: string;
  firstName: string;
  lastName: string;
  displayName: string;
  photoURL?: string;
  contactNumber?: string;
  employeeId?: string;
  role: UserRole;
  roleIds?: string[];
  roleNames?: string[];
  departmentId: string;
  departmentName: string;
  departmentIds?: string[];
  departmentNames?: string[];
  primaryDepartmentId?: string;
  primaryDepartmentName?: string;
  permissions: UserPermissions;
  status: AccountStatus;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  createdBy?: string;
  updatedBy?: string;
  lastLoginAt?: FirestoreDate;
}

export interface UserInvite {
  id: string;
  email: string;
  normalizedEmail: string;
  username?: string;
  normalizedUsername?: string;
  firstName: string;
  lastName: string;
  contactNumber?: string;
  employeeId?: string;
  role: UserRole;
  roleIds?: string[];
  roleNames?: string[];
  departmentId: string;
  departmentName: string;
  departmentIds?: string[];
  departmentNames?: string[];
  primaryDepartmentId?: string;
  primaryDepartmentName?: string;
  permissions: UserPermissions;
  status: AccountStatus;
  claimed: boolean;
  claimedByUid: string | null;
  claimedAt?: FirestoreDate;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  createdBy: string;
  updatedBy: string;
}

export interface Department {
  id: string;
  departmentName: string;
  departmentCode: string;
  description: string;
  headUid?: string;
  headName?: string;
  assignedUserIds?: string[];
  accessRestrictionNote?: string;
  isActive: boolean;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  createdBy: string;
}

export interface Program {
  id: string;
  programCode: string;
  programName: string;
  departmentId?: string;
  departmentName?: string;
  description?: string;
  isActive: boolean;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  createdBy: string;
}

export interface SchoolSettings {
  schoolName: string;
  schoolShortName: string;
  schoolTagline: string;
  schoolAddress: string;
  contactNumber: string;
  officialEmail: string;
  website: string;
  registrarOfficeName: string;
  logoUrl: string;
  logoStoragePath: string;
  secondaryLogoUrl: string;
  secondaryLogoStoragePath: string;
  loginBackgroundUrl: string;
  loginBackgroundStoragePath: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  themeMode: 'light' | 'dark';
  communicationRetentionDays?: number;
  loginMethods?: {
    usernamePassword: boolean;
    google: boolean;
    emailMagicLink: boolean;
  };
  archiveInsteadOfDelete?: boolean;
  updatedAt?: FirestoreDate;
  updatedBy?: string;
}

export interface StudentStatus {
  id: string;
  statusName: string;
  description: string;
  color: string;
  isActive: boolean;
  isDefault: boolean;
  displayOrder: number;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  createdBy: string;
}

export type GenderOption = 'Male' | 'Female' | 'Prefer not to say' | 'Other';

export interface Student {
  id: string;
  studentId: string;
  firstName: string;
  middleName: string;
  lastName: string;
  suffix: string;
  fullName: string;
  gender: GenderOption;
  birthDate: string;
  contactNumber: string;
  email: string;
  programId: string;
  programName: string;
  programCode: string;
  yearLevel: string;
  academicYear: string;
  studentStatusId: string;
  studentStatusName: string;
  remarks?: string;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  createdBy: string;
  updatedBy: string;
}

export interface StudentAcademicHistory {
  id: string;
  studentDocId: string;
  studentId: string;
  programId: string;
  programName: string;
  yearLevel: string;
  academicYear: string;
  startDate: string;
  endDate: string;
  remarks: string;
  createdAt: FirestoreDate;
  createdBy: string;
}

export interface DocumentType {
  id: string;
  documentTypeName: string;
  code: string;
  category?: string;
  description: string;
  processingDays: number;
  processingInstructions: string;
  associatedDepartmentId?: string;
  associatedDepartmentName?: string;
  defaultFacilitatorUid?: string;
  defaultFacilitatorName?: string;
  activeWorkflowId?: string;
  activeWorkflowVersion?: number;
  fee?: number;
  allowedStudentStatusIds: string[];
  isActive: boolean;
  displayOrder: number;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  createdBy: string;
}

export interface RequirementTemplate {
  id: string;
  documentTypeIds: string[];
  documentTypeNames: string[];
  /** @deprecated Legacy single-document assignment kept for backward compatibility */
  documentTypeId?: string;
  /** @deprecated Legacy single-document assignment kept for backward compatibility */
  documentTypeName?: string;
  requirementName: string;
  description: string;
  isMandatory: boolean;
  displayOrder: number;
  isActive: boolean;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  createdBy: string;
}

export type RequestStatusCategory = 'Pending' | 'In Progress' | 'Completed' | 'Closed';

export interface RequestStatus {
  id: string;
  statusName: string;
  description: string;
  color: string;
  category: RequestStatusCategory;
  isActive: boolean;
  isDefault: boolean;
  isTerminal: boolean;
  isReadyForRelease?: boolean;
  studentFacingDefaultMessage?: string;
  displayOrder: number;
  allowedNextStatusIds: string[];
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  createdBy: string;
}

export interface StudentSnapshot {
  studentDocId: string;
  studentId: string;
  fullName: string;
  firstName: string;
  lastName: string;
  programId: string;
  programName: string;
  programCode: string;
  yearLevel: string;
  academicYear: string;
  studentStatusId: string;
  studentStatusName: string;
}

export interface RequestedDocumentItem {
  itemId: string;
  documentTypeId: string;
  documentTypeNameSnapshot: string;
  copies: number;
  purpose: string;
}

export interface DocumentRequest {
  id: string;
  requestReferenceNumber: string;
  idempotencyKey?: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  studentSnapshot: StudentSnapshot;
  documentTypeId: string;
  documentTypeNameSnapshot: string;
  requestedItems?: RequestedDocumentItem[];
  academicYear: string;
  purpose: string;
  copies: number;
  requestDate: FirestoreDate;
  expectedCompletionDate: string;
  completedAt?: FirestoreDate;
  releasedAt?: FirestoreDate;
  requestStatusId: string;
  requestStatusNameSnapshot: string;
  requestStatusColorSnapshot: string;
  requestStatusCategorySnapshot: RequestStatusCategory;
  assignedPersonnelUid?: string;
  assignedPersonnelName?: string;
  facilitatorUid?: string;
  facilitatorName?: string;
  assignedDepartmentId?: string;
  assignedDepartmentName?: string;
  workflowDefinitionId?: string;
  workflowVersion?: number;
  workflowInstanceId?: string;
  currentWorkflowStepName?: string;
  pendingApproverNames?: string[];
  internalRemarks: string;
  studentFacingMessage: string;
  trackingToken: string;
  trackingActive: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  updatedBy: string;
}

export type RequirementStatus = 'Pending' | 'Submitted' | 'Verified' | 'Rejected' | 'Waived';

export interface RequestRequirement {
  id: string;
  requestId: string;
  requestReferenceNumber: string;
  requestItemId?: string;
  documentTypeId?: string;
  documentTypeNameSnapshot?: string;
  requirementId: string;
  requirementNameSnapshot: string;
  descriptionSnapshot: string;
  isMandatorySnapshot: boolean;
  displayOrder: number;
  requirementStatus: RequirementStatus;
  remarks: string;
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedAt?: FirestoreDate;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
}

export interface RequestStatusHistory {
  id: string;
  requestId: string;
  requestReferenceNumber: string;
  previousStatusId: string;
  previousStatusName: string;
  newStatusId: string;
  newStatusName: string;
  changedBy: string;
  changedByName: string;
  changedAt: FirestoreDate;
  remarks: string;
}

export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export type TaskStatus = 'Pending' | 'In Progress' | 'For Review' | 'Completed' | 'Cancelled';

export interface RequestTask {
  id: string;
  requestId: string;
  requestReferenceNumber: string;
  title: string;
  description: string;
  assignedPersonnelUid: string;
  assignedPersonnelName: string;
  assignedDepartmentId: string;
  assignedDepartmentName: string;
  priority: TaskPriority;
  dueDate: string;
  taskStatus: TaskStatus;
  remarks: string;
  createdBy: string;
  createdByName: string;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  completedAt?: FirestoreDate;
}

export type NoteType = 'Internal Notes' | 'Student-Facing Remarks';

export interface RequestNote {
  id: string;
  requestId: string;
  requestReferenceNumber: string;
  noteContent: string;
  noteType: NoteType;
  createdBy: string;
  createdByName: string;
  createdAt: FirestoreDate;
}

export type PhysicalAvailabilityStatus =
  | 'Available'
  | 'Borrowed'
  | 'In Transit'
  | 'Under Verification'
  | 'Archived'
  | 'Missing';

export interface RepositoryDocument {
  id: string;
  studentDocId: string;
  studentId: string;
  studentName: string;
  requestId?: string;
  requestReferenceNumber?: string;
  documentTypeId: string;
  documentTypeName: string;
  documentName: string;
  documentReferenceNumber: string;
  academicYear: string;
  documentVersion: string;
  externalDocumentUrl: string;
  physicalLocationId?: string;
  physicalLocationPath?: string;
  physicalReferenceNumber?: string;
  availabilityStatus: PhysicalAvailabilityStatus;
  currentCustodian?: string;
  remarks: string;
  createdBy: string;
  createdByName: string;
  createdAt: FirestoreDate;
  updatedBy: string;
  updatedByName: string;
  updatedAt: FirestoreDate;
}

export type StorageLocationType =
  | 'Building'
  | 'Floor'
  | 'Room'
  | 'Storage Area'
  | 'Cabinet'
  | 'Drawer'
  | 'Shelf'
  | 'Folder'
  | 'Box';

export interface StorageLocation {
  id: string;
  locationName: string;
  locationType: StorageLocationType;
  parentLocationId: string | null;
  locationCode: string;
  fullPath: string;
  description: string;
  isActive: boolean;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  createdBy: string;
}

export type MovementType =
  | 'Filed'
  | 'Transferred'
  | 'Borrowed'
  | 'Returned'
  | 'Archived'
  | 'Marked Missing'
  | 'Verified';

export interface DocumentMovement {
  id: string;
  documentId: string;
  documentReferenceNumber: string;
  documentName: string;
  movementType: MovementType;
  previousLocationId: string | null;
  previousLocationPath: string;
  newLocationId: string | null;
  newLocationPath: string;
  borrowedBy: string;
  receivedBy: string;
  releasedBy: string;
  movementDate: string;
  expectedReturnDate: string;
  actualReturnDate: string;
  availabilityStatusAfter: PhysicalAvailabilityStatus;
  remarks: string;
  createdBy: string;
  createdByName: string;
  createdAt: FirestoreDate;
}

export interface PublicTrackingRecord {
  requestReferenceNumber: string;
  documentTypeName: string;
  statusId: string;
  statusName: string;
  statusColor: string;
  statusCategory: RequestStatusCategory;
  isReadyForRelease: boolean;
  studentFacingMessage: string;
  requestDate: FirestoreDate;
  expectedCompletionDate: string;
  lastUpdatedAt: FirestoreDate;
  isActive: boolean;
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel?: string;
  previousValue?: Record<string, unknown> | string | null;
  newValue?: Record<string, unknown> | string | null;
  performedByUid: string;
  performedByName: string;
  performedByEmail: string;
  timestamp: FirestoreDate;
  remarks?: string;
}

// ---------- Workflow Configuration & Execution ----------

export type WorkflowNodeType =
  | 'start'
  | 'verification'
  | 'processing'
  | 'approval'
  | 'parallel_approval'
  | 'condition'
  | 'notification'
  | 'end';

export type ApprovalRule = 'any_one' | 'all' | 'minimum';

export type WorkflowConditionOperator =
  | 'equals'
  | 'not_equals'
  | 'greater_than'
  | 'less_than'
  | 'contains'
  | 'in';

export interface WorkflowConditionRule {
  field:
    | 'copies'
    | 'studentStatusName'
    | 'academicYear'
    | 'purpose'
    | 'hasPendingRequirements';
  operator: WorkflowConditionOperator;
  value: string;
}

export type WorkflowActionType =
  | 'Approve'
  | 'Reject'
  | 'Return for Correction'
  | 'Request Additional Information'
  | 'Verify'
  | 'Complete Processing'
  | 'Skip';

export interface WorkflowNodeData extends Record<string, unknown> {
  label: string;
  description: string;
  stepType: WorkflowNodeType;
  assignedUserIds: string[];
  assignedRoleIds: string[];
  assignedDepartmentIds: string[];
  approvalRule: ApprovalRule;
  minimumApprovals: number;
  isRequired: boolean;
  remarksRequired: boolean;
  displayOrder: number;
  allowedActions: WorkflowActionType[];
  statusOnEntry: string;
  statusOnCompletion: string;
  statusOnRejection: string;
  statusOnReturn: string;
  notifyOnEntry: boolean;
  conditionLogic: 'AND' | 'OR';
  conditions: WorkflowConditionRule[];
}

export interface WorkflowNode {
  id: string;
  type: WorkflowNodeType;
  position: { x: number; y: number };
  data: WorkflowNodeData;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  label?: string;
  conditionBranch?: 'true' | 'false' | 'default';
}

export interface WorkflowStatusConfig {
  id: string;
  statusName: string;
  statusCode: string;
  description: string;
  displayOrder: number;
  color: string;
  icon?: string;
  stage: 'initial' | 'intermediate' | 'final';
  isActive: boolean;
  publicTrackingVisible: boolean;
  associatedStepId?: string;
  allowedNextStatusCodes: string[];
}

export type WorkflowDefinitionStatus = 'Draft' | 'Active' | 'Archived';

export interface WorkflowDefinition {
  id: string;
  documentTypeId: string;
  documentTypeName: string;
  workflowName: string;
  description: string;
  version: number;
  status: WorkflowDefinitionStatus;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  documentStatuses: WorkflowStatusConfig[];
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
  createdBy: string;
  activatedAt?: FirestoreDate;
  activatedBy?: string;
}

export type WorkflowStepExecutionStatus =
  | 'Pending'
  | 'Active'
  | 'Completed'
  | 'Rejected'
  | 'Returned'
  | 'Skipped';

export interface StepApprovalVote {
  uid: string;
  name: string;
  decision: WorkflowActionType;
  remarks: string;
  timestamp: string;
}

export interface RequestWorkflowInstance {
  id: string;
  requestId: string;
  requestReferenceNumber: string;
  documentTypeId: string;
  documentTypeName: string;
  workflowDefinitionId: string;
  workflowVersion: number;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  documentStatuses: WorkflowStatusConfig[];
  currentActiveNodeIds: string[];
  selectedConditionPaths: Record<string, 'true' | 'false'>;
  status: 'Active' | 'Completed' | 'Rejected' | 'Cancelled';
  startedAt: FirestoreDate;
  completedAt?: FirestoreDate;
  updatedAt: FirestoreDate;
}

export interface RequestWorkflowStep {
  id: string;
  instanceId: string;
  requestId: string;
  requestReferenceNumber: string;
  nodeId: string;
  stepName: string;
  stepDescription: string;
  stepType: WorkflowNodeType;
  stepStatus: WorkflowStepExecutionStatus;
  assignedUserIds: string[];
  assignedRoleIds: string[];
  assignedDepartmentIds: string[];
  approvalRule: ApprovalRule;
  minimumApprovals: number;
  remarksRequired: boolean;
  allowedActions: WorkflowActionType[];
  approvalsReceived: StepApprovalVote[];
  lastDecision?: WorkflowActionType;
  lastRemarks?: string;
  startedAt?: FirestoreDate;
  completedAt?: FirestoreDate;
  updatedAt: FirestoreDate;
}

export interface RequestWorkflowActionLog {
  id: string;
  instanceId: string;
  stepId: string;
  requestId: string;
  requestReferenceNumber: string;
  nodeId: string;
  stepName: string;
  action: WorkflowActionType;
  performedByUid: string;
  performedByName: string;
  remarks: string;
  timestamp: FirestoreDate;
}

export interface RequestAssignmentLog {
  id: string;
  requestId: string;
  requestReferenceNumber: string;
  previousFacilitatorUid: string;
  previousFacilitatorName: string;
  newFacilitatorUid: string;
  newFacilitatorName: string;
  assignedByUid: string;
  assignedByName: string;
  reason: string;
  assignedAt: FirestoreDate;
}

// ---------- Real-Time Communication ----------

export type ConversationType = 'direct' | 'group' | 'department' | 'request';

export interface Conversation {
  id: string;
  type: ConversationType;
  title: string;
  participantIds: string[];
  participantNames: Record<string, string>;
  ownerIds: string[];
  departmentId?: string;
  departmentName?: string;
  requestId?: string;
  requestReferenceNumber?: string;
  lastMessageText: string;
  lastMessageAt: FirestoreDate;
  lastMessageSenderId: string;
  lastMessageSenderName: string;
  unreadCounts: Record<string, number>;
  mutedBy: string[];
  archivedBy: string[];
  retentionArchived?: boolean;
  createdBy: string;
  createdAt: FirestoreDate;
  updatedAt: FirestoreDate;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderUid: string;
  senderName: string;
  senderPhotoURL?: string;
  text: string;
  gifUrl?: string;
  replyToMessageId?: string;
  replyToPreview?: string;
  readBy: string[];
  editedAt?: FirestoreDate;
  deletedAt?: FirestoreDate;
  isDeleted?: boolean;
  createdAt: FirestoreDate;
}

export interface UserCommunicationSettings {
  uid: string;
  soundEnabled: boolean;
  desktopNotifications: boolean;
  updatedAt?: FirestoreDate;
}
