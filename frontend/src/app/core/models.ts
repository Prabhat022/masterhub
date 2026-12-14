// Shapes returned by the MasterHub API.

export type Role = 'ANALYST' | 'REVIEWER' | 'ADMIN';

export interface User {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
}

export interface LoginResult {
  accessToken: string;
  user: User;
}

export type RecordStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';
export type EntityType = 'PRODUCT' | 'VENDOR';

/** A product or vendor. Business fields (sku, name, ...) depend on the entity. */
export interface MasterRecord {
  id: number;
  status: RecordStatus;
  version: number;
  createdBy: number;
  createdByName?: string;
  updatedBy: number | null;
  createdAt: string;
  updatedAt: string;
  [field: string]: unknown;
}

export interface Page<T> {
  rows: T[];
  total: number;
  limit: number;
  offset: number;
}

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface PersonRef {
  id: number;
  name: string;
}

export interface Approval {
  id: number;
  entityType: EntityType;
  entityId: number;
  recordCode: string | null;
  recordName: string | null;
  status: ApprovalStatus;
  comment: string | null;
  submittedBy: PersonRef;
  submittedAt: string;
  decidedBy: PersonRef | null;
  decidedAt: string | null;
}

export type AuditAction = 'CREATE' | 'IMPORT' | 'UPDATE' | 'SUBMIT' | 'APPROVE' | 'REJECT';

export interface AuditEntry {
  id: number;
  action: AuditAction;
  actor: PersonRef;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: string;
}

export interface AppNotification {
  id: number;
  type: string;
  message: string;
  entityType: EntityType | null;
  entityId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationList {
  unreadCount: number;
  items: AppNotification[];
}

export type ExportStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED';

export interface ExportJob {
  id: string;
  entityType: EntityType;
  status: ExportStatus;
  /** Set once the job starts; null while queued. */
  totalRows: number | null;
  rowsWritten: number;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
  /** Only when DONE. A short-lived signed link, relative to the API base URL. */
  downloadPath?: string;
  fileName?: string;
}

export interface ImportIssue {
  /** Excel row number, as the user sees it. */
  row: number;
  field: string;
  column: string;
  value: string | number | null;
  message: string;
}

export interface ImportReport {
  totalRows: number;
  readyRows: number;
  errorRows: number;
  errors: ImportIssue[];
  /** Problems beyond the first 500, not listed. */
  moreErrors: number;
  /** Only on a real import. */
  imported?: number;
}

export interface ApiErrorBody {
  message: string;
  details?: Record<string, string>;
}
