export type WorkspaceRole = 'owner' | 'editor' | 'viewer';

export type ActiveWorkspaceStatus = 'active' | 'archived';

export type WorkspaceStatus = ActiveWorkspaceStatus | 'deleted';

export type WorkspaceFramework =
  | 'react-vite'
  | 'nextjs'
  | 'typescript'
  | 'mobile-expo'
  | 'flutter'
  | 'html';

export interface WorkspaceQuota {
  maxBytes: number; // e.g. 52_428_800 (50 MB)
  maxFiles: number; // e.g. 500
  maxFileSizeBytes: number; // e.g. 5_242_880 (5 MB)
  maxSnapshots?: number; // e.g. 20 (dedicated snapshot count limit)
  maxSnapshotBytes?: number; // e.g. 104_857_600 (100 MB dedicated snapshot storage limit)
}

export interface WorkspaceCollaborator {
  userId: string;
  email?: string;
  role: WorkspaceRole;
  addedAt: number;
}

export interface WorkspaceMetadata {
  id: string;
  name: string;
  description: string;
  framework: WorkspaceFramework;
  ownerId: string;
  collaborators: Record<string, WorkspaceCollaborator>;
  status: ActiveWorkspaceStatus;
  quota: WorkspaceQuota;
  createdAt: number;
  updatedAt: number;
  lastAccessedAt: number;
  currentBranch?: string;
  tags?: string[];
  version: number;
}

/**
 * Minimal tombstone persisted after workspace deletion.
 * Deliberately excludes name (uses confirmationNameHash), description, framework,
 * quota, createdAt, lastAccessedAt, currentBranch, tags, and collaborator PII.
 */
export interface WorkspaceTombstone {
  id: string;
  ownerId: string;
  confirmationNameHash: string;
  status: 'deleted';
  deletedAt: number;
  deletedBy: string;
  version: number;
}

export type WorkspaceRecord = WorkspaceMetadata | WorkspaceTombstone;

export interface WorkspaceFileStat {
  path: string; // relative to workspace root, e.g. "src/App.tsx"
  type: 'file' | 'directory';
  size: number;
  updatedAt: number;
  revision: string; // SHA-256 digest prefix
  isReadOnly?: boolean;
}

export interface WorkspaceUsage {
  totalBytes: number;
  fileCount: number;
  quota: WorkspaceQuota;
  percentBytesUsed: number;
  percentFilesUsed: number;
  isBytesExceeded: boolean;
  isFilesExceeded: boolean;
}

export interface WorkspaceSnapshot {
  id: string;
  workspaceId: string;
  label: string;
  description?: string;
  createdAt: number;
  createdBy: string;
  fileCount: number;
  totalBytes: number;
}

export interface FileReadResult {
  content: string;
  stat: WorkspaceFileStat;
  revision: string;
}

export interface FileWriteOptions {
  expectedRevision?: string; // Optimistic Concurrency Control
  lockToken?: string; // Optional explicit file lock token
  userId?: string;
  createOnly?: boolean;
  overwrite?: boolean;
}

export interface FileWriteResult {
  stat: WorkspaceFileStat;
  revision: string;
  previousRevision?: string;
}

export interface FileRenameResult {
  oldPath: string;
  newPath: string;
  stat: WorkspaceFileStat;
}

export interface WorkspaceFileLock {
  path: string;
  lockedBy: string;
  lockToken: string;
  acquiredAt: number;
  expiresAt: number;
}

export interface WorkspaceUserPresence {
  userId: string;
  email?: string;
  activeFilePath?: string;
  lastSeenAt: number;
  role: WorkspaceRole;
}

export type WorkspaceAuditAction =
  | 'workspace.create'
  | 'workspace.open'
  | 'workspace.close'
  | 'workspace.rename'
  | 'workspace.archive'
  | 'workspace.unarchive'
  | 'workspace.delete'
  | 'workspace.recover'
  | 'collaborator.add'
  | 'collaborator.remove'
  | 'collaborator.role_change'
  | 'snapshot.create'
  | 'snapshot.restore'
  | 'file.write'
  | 'file.rename'
  | 'file.delete'
  | 'lock.acquire'
  | 'lock.release';

export interface WorkspaceAuditEntry {
  id: string;
  workspaceId: string;
  userId: string;
  action: WorkspaceAuditAction;
  target?: string;
  detail?: string;
  timestamp: number;
}

export interface WorkspaceAuditReadResult {
  entries: WorkspaceAuditEntry[];
  corruptedLines: number;
  corruptedLineNumbers: number[];
  totalLines: number;
  policy: 'skip-and-report';
}

export interface WorkspaceCreateOptions {
  name: string;
  framework?: WorkspaceFramework;
  description?: string;
  template?: 'starter' | 'minimal' | 'empty';
  quota?: Partial<WorkspaceQuota>;
}

export class WorkspaceError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'WorkspaceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class WorkspaceNotFoundError extends WorkspaceError {
  constructor(workspaceId: string) {
    super(`Workspace "${workspaceId}" not found.`, 404, 'WORKSPACE_NOT_FOUND');
  }
}

export class WorkspaceAccessDeniedError extends WorkspaceError {
  constructor(message = 'Permission denied for this workspace operation.') {
    super(message, 403, 'ACCESS_DENIED');
  }
}

export class WorkspaceQuotaExceededError extends WorkspaceError {
  constructor(detail: string) {
    super(`Storage quota exceeded: ${detail}`, 413, 'QUOTA_EXCEEDED');
  }
}

export class WorkspaceConflictError extends WorkspaceError {
  readonly currentRevision?: string;
  constructor(
    message = 'Resource modified concurrently. Conflict detected.',
    currentRevision?: string
  ) {
    super(message, 409, 'CONCURRENCY_CONFLICT');
    this.currentRevision = currentRevision;
  }
}

export class WorkspaceLockedError extends WorkspaceError {
  readonly lockedBy: string;
  readonly expiresAt: number;
  constructor(path: string, lockedBy: string, expiresAt: number) {
    super(
      `File "${path}" is currently locked by another collaborator (${lockedBy}).`,
      423,
      'FILE_LOCKED'
    );
    this.lockedBy = lockedBy;
    this.expiresAt = expiresAt;
  }
}

export class WorkspaceCorruptedError extends WorkspaceError {
  constructor(detail: string) {
    super(`Workspace integrity failure: ${detail}`, 500, 'WORKSPACE_CORRUPTED');
  }
}
