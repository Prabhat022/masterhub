import { ApprovalStatus, RecordStatus, Role } from '../core/models';

export const RECORD_STATUSES: readonly RecordStatus[] = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'];

export const STATUS_LABELS: Record<RecordStatus | ApprovalStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

export const ROLE_LABELS: Record<Role, string> = {
  ANALYST: 'Analyst',
  REVIEWER: 'Reviewer',
  ADMIN: 'Admin',
};
