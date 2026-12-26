import type { Timestamp } from 'firebase/firestore';

export type FirestoreDate = Timestamp | Date | string | null;
export type UserRole = 'Admin' | 'User';
export type AccountStatus = 'Pending Approval' | 'Active' | 'Inactive' | 'Suspended';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'print'
  | 'export'
  | 'import'
  | 'assign'
  | 'approve'
  | 'verify'
  | 'release'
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
  | 'settings'
  | 'auditLogs';

export type UserPermissions = Partial<
  Record<PermissionModule, Partial<Record<PermissionAction, boolean>>>
>;

export interface UserProfile {
  uid: string;
  email: string;
  normalizedEmail: string;
  firstName: string;
  lastName: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  departmentId: string;
  departmentName: string;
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
  firstName: string;
  lastName: string;
  role: UserRole;
  departmentId: string;
  departmentName: string;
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
  description: string;
  processingDays: number;
  processingInstructions: string;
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
