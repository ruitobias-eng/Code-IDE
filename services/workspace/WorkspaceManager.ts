import path from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import type { IWorkspaceStorageProvider } from './WorkspaceStorage';
import { LocalFileSystemStorageProvider } from './WorkspaceStorage';
import { WorkspaceLifecycle } from './WorkspaceLifecycle';
import { WorkspaceAuditLogger } from './WorkspaceAudit';
import type {
  FileReadResult,
  FileRenameResult,
  FileWriteOptions,
  FileWriteResult,
  WorkspaceAuditEntry,
  WorkspaceAuditReadResult,
  WorkspaceCollaborator,
  WorkspaceCreateOptions,
  WorkspaceFileLock,
  WorkspaceFileStat,
  WorkspaceMetadata,
  WorkspaceRole,
  WorkspaceSnapshot,
  WorkspaceUsage,
  WorkspaceUserPresence,
} from './WorkspaceTypes';
import {
  WorkspaceAccessDeniedError,
  WorkspaceError,
  WorkspaceLockedError,
  WorkspaceNotFoundError,
} from './WorkspaceTypes';

const PRESENCE_TTL_MS = 45_000;
const DEFAULT_LOCK_TTL_MS = 30_000;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export class WorkspaceManager {
  readonly storage: IWorkspaceStorageProvider;
  readonly lifecycle: WorkspaceLifecycle;
  readonly audit: WorkspaceAuditLogger;
  readonly rootDir: string;
  readonly metaDir: string;
  /**
   * LIMITATION: `presence` and `locks` are stored strictly in-memory for a single
   * Node.js process instance. Server restarts clear active locks/presence, and
   * separate serverless/container instances do not observe each other's locks.
   */
  private readonly presence = new Map<string, Map<string, WorkspaceUserPresence>>();
  private readonly locks = new Map<string, Map<string, WorkspaceFileLock>>();

  constructor(
    rootDir: string,
    storage?: IWorkspaceStorageProvider,
    options?: { lifecycleFileOps?: import('./WorkspaceLifecycle').WorkspaceLifecycleFileOps | Partial<import('./WorkspaceLifecycle').WorkspaceLifecycleFileOps> }
  ) {
    this.rootDir = path.resolve(rootDir);
    this.metaDir = path.join(this.rootDir, 'metadata');
    this.storage =
      storage ?? new LocalFileSystemStorageProvider(path.join(this.rootDir, 'workspaces'));
    this.audit = new WorkspaceAuditLogger(path.join(this.rootDir, 'audit'));
    this.lifecycle = new WorkspaceLifecycle(this.storage, this.metaDir, {
      auditLogger: this.audit,
      fileOps: options?.lifecycleFileOps,
    });
  }

  // ---------------------------------------------------------------------------
  // Authorization & Multi-Tenant Isolation
  // ---------------------------------------------------------------------------

  private assertValidId(id: string, label: string): void {
    if (!id || !SAFE_ID_REGEX.test(id)) {
      throw new WorkspaceError(`Invalid ${label}.`, 400, 'INVALID_ID');
    }
  }

  private checkRole(role: WorkspaceRole, requiredRole: WorkspaceRole): boolean {
    const weights: Record<WorkspaceRole, number> = {
      viewer: 1,
      editor: 2,
      owner: 3,
    };
    return weights[role] >= weights[requiredRole];
  }

  authorize(
    userId: string,
    workspaceId: string,
    requiredRole: WorkspaceRole = 'viewer'
  ): { metadata: WorkspaceMetadata; userRole: WorkspaceRole } {
    this.assertValidId(userId, 'userId');
    this.assertValidId(workspaceId, 'workspaceId');

    const metadata = this.lifecycle.loadMetadata(workspaceId);
    if (!metadata || metadata.status === 'deleted') {
      throw new WorkspaceNotFoundError(workspaceId);
    }

    let userRole: WorkspaceRole | null = null;
    if (metadata.ownerId === userId) {
      userRole = 'owner';
    } else if (metadata.collaborators[userId]) {
      userRole = metadata.collaborators[userId].role;
    }

    if (!userRole || !this.checkRole(userRole, requiredRole)) {
      // Never leak workspace name or internal details to unauthorized callers
      throw new WorkspaceAccessDeniedError('Access denied for this workspace.');
    }

    return { metadata, userRole };
  }

  // ---------------------------------------------------------------------------
  // Workspace Lifecycle Operations
  // ---------------------------------------------------------------------------

  async createWorkspace(
    userId: string,
    options: WorkspaceCreateOptions,
    customId?: string
  ): Promise<WorkspaceMetadata> {
    this.assertValidId(userId, 'userId');
    if (!options.name || !options.name.trim()) {
      throw new WorkspaceError('Workspace name cannot be empty.', 400, 'INVALID_NAME');
    }
    const ws = await this.lifecycle.provisionWorkspace(userId, options, customId);
    this.audit.log({
      workspaceId: ws.id,
      userId,
      action: 'workspace.create',
      target: ws.name,
      detail: `framework=${ws.framework}`,
    });
    return ws;
  }

  async listWorkspaces(
    userId: string,
    options: { includeArchived?: boolean } = {}
  ): Promise<Array<WorkspaceMetadata & { userRole: WorkspaceRole }>> {
    this.assertValidId(userId, 'userId');
    if (!existsSync(this.metaDir)) {
      return [];
    }

    const files = readdirSync(this.metaDir);
    const list: Array<WorkspaceMetadata & { userRole: WorkspaceRole }> = [];

    for (const file of files) {
      if (!file.endsWith('.json') || file.endsWith('.bak') || file.includes('.tmp-')) continue;
      const wsId = file.replace(/\.json$/, '');
      try {
        const meta = this.lifecycle.loadMetadata(wsId);
        if (!meta || meta.status === 'deleted') continue;
        if (!options.includeArchived && meta.status === 'archived') continue;

        let userRole: WorkspaceRole | null = null;
        if (meta.ownerId === userId) {
          userRole = 'owner';
        } else if (meta.collaborators[userId]) {
          userRole = meta.collaborators[userId].role;
        }

        if (userRole) {
          list.push({ ...meta, userRole });
        }
      } catch {
        // Ignore corrupted descriptor in list scan
      }
    }

    return list.sort((a, b) => b.lastAccessedAt - a.lastAccessedAt);
  }

  async getWorkspace(
    userId: string,
    workspaceId: string
  ): Promise<WorkspaceMetadata & { userRole: WorkspaceRole }> {
    const { metadata, userRole } = this.authorize(userId, workspaceId, 'viewer');
    return { ...metadata, userRole };
  }

  async openWorkspace(
    userId: string,
    workspaceId: string
  ): Promise<WorkspaceMetadata & { userRole: WorkspaceRole }> {
    const { metadata, userRole } = this.authorize(userId, workspaceId, 'viewer');
    metadata.lastAccessedAt = Date.now();
    this.lifecycle.saveMetadata(metadata);
    this.audit.log({
      workspaceId,
      userId,
      action: 'workspace.open',
    });
    return { ...metadata, userRole };
  }

  async closeWorkspace(userId: string, workspaceId: string): Promise<void> {
    this.authorize(userId, workspaceId, 'viewer');
    // Release presence and locks owned by this user on clean close
    const wsPresence = this.presence.get(workspaceId);
    if (wsPresence) {
      wsPresence.delete(userId);
    }
    const wsLocks = this.locks.get(workspaceId);
    if (wsLocks) {
      for (const [pathKey, lock] of wsLocks.entries()) {
        if (lock.lockedBy === userId) {
          wsLocks.delete(pathKey);
        }
      }
    }
    this.audit.log({
      workspaceId,
      userId,
      action: 'workspace.close',
    });
  }

  async renameWorkspace(
    userId: string,
    workspaceId: string,
    newName: string
  ): Promise<WorkspaceMetadata> {
    // Owner-only: prevents editors from mutating the workspace name required for owner delete confirmation.
    const { metadata } = this.authorize(userId, workspaceId, 'owner');
    if (!newName || !newName.trim()) {
      throw new WorkspaceError('New workspace name cannot be empty.', 400, 'INVALID_NAME');
    }
    const oldName = metadata.name;
    metadata.name = newName.trim();
    metadata.updatedAt = Date.now();
    metadata.version += 1;
    this.lifecycle.saveMetadata(metadata);

    this.audit.log({
      workspaceId,
      userId,
      action: 'workspace.rename',
      target: metadata.name,
      detail: `from "${oldName}" to "${metadata.name}"`,
    });
    return metadata;
  }

  async archiveWorkspace(userId: string, workspaceId: string): Promise<WorkspaceMetadata> {
    const { metadata } = this.authorize(userId, workspaceId, 'owner');
    if (metadata.status === 'archived') {
      return metadata; // Idempotent
    }
    metadata.status = 'archived';
    metadata.updatedAt = Date.now();
    metadata.version += 1;
    this.lifecycle.saveMetadata(metadata);

    this.audit.log({
      workspaceId,
      userId,
      action: 'workspace.archive',
      target: metadata.name,
    });
    return metadata;
  }

  async unarchiveWorkspace(userId: string, workspaceId: string): Promise<WorkspaceMetadata> {
    const { metadata } = this.authorize(userId, workspaceId, 'owner');
    if (metadata.status === 'active') {
      return metadata; // Idempotent
    }
    metadata.status = 'active';
    metadata.updatedAt = Date.now();
    metadata.version += 1;
    this.lifecycle.saveMetadata(metadata);

    this.audit.log({
      workspaceId,
      userId,
      action: 'workspace.unarchive',
      target: metadata.name,
    });
    return metadata;
  }

  async deleteWorkspace(
    userId: string,
    workspaceId: string,
    confirmationName?: string
  ): Promise<void> {
    this.assertValidId(userId, 'userId');
    this.assertValidId(workspaceId, 'workspaceId');

    const record = this.lifecycle.loadMetadata(workspaceId);
    if (!record) {
      throw new WorkspaceNotFoundError(workspaceId);
    }

    if (record.ownerId !== userId) {
      // Never leak workspace name or deletion state to non-owners
      throw new WorkspaceAccessDeniedError('Access denied for this workspace.');
    }

    if (record.status === 'deleted') {
      if (!this.lifecycle.verifyTombstoneConfirmation(record, confirmationName)) {
        throw new WorkspaceError(
          'Workspace deletion requires exact name confirmation.',
          400,
          'CONFIRMATION_MISMATCH'
        );
      }
      // Idempotent delete: ensure storage and in-memory state remain purged
      await this.storage.purgeWorkspace(workspaceId);
      this.presence.delete(workspaceId);
      this.locks.delete(workspaceId);
      return;
    }

    if (confirmationName !== record.name) {
      throw new WorkspaceError(
        `Workspace deletion requires exact name confirmation. Expected "${record.name}".`,
        400,
        'CONFIRMATION_MISMATCH'
      );
    }

    // Build a brand-new minimal tombstone (no description/quota/tags/collaborators PII)
    const tombstone = this.lifecycle.createTombstone(record, userId);

    // Persist tombstone atomically (backup-first, then primary) BEFORE purging files
    // and BEFORE logging workspace.delete so filesystem failure never creates a false delete state.
    this.lifecycle.saveTombstone(tombstone);

    this.audit.log({
      workspaceId,
      userId,
      action: 'workspace.delete',
      target: record.id,
    });

    await this.storage.purgeWorkspace(workspaceId);
    this.presence.delete(workspaceId);
    this.locks.delete(workspaceId);
  }

  // ---------------------------------------------------------------------------
  // Explicit File Locking (Collaboration Conflict Prevention)
  // ---------------------------------------------------------------------------

  private pruneExpiredLocks(workspaceId: string): Map<string, WorkspaceFileLock> {
    let wsLocks = this.locks.get(workspaceId);
    if (!wsLocks) {
      wsLocks = new Map();
      this.locks.set(workspaceId, wsLocks);
    }
    const now = Date.now();
    for (const [k, lock] of wsLocks.entries()) {
      if (lock.expiresAt <= now) {
        wsLocks.delete(k);
      }
    }
    return wsLocks;
  }

  private assertNotLockedByAnother(
    userId: string,
    workspaceId: string,
    relativePath: string,
    providedLockToken?: string
  ): void {
    const wsLocks = this.pruneExpiredLocks(workspaceId);
    const active = wsLocks.get(relativePath);
    if (!active) return;

    if (active.lockedBy !== userId) {
      throw new WorkspaceLockedError(relativePath, active.lockedBy, active.expiresAt);
    }
    if (providedLockToken && providedLockToken !== active.lockToken) {
      throw new WorkspaceLockedError(relativePath, active.lockedBy, active.expiresAt);
    }
  }

  acquireFileLock(
    userId: string,
    workspaceId: string,
    relativePath: string,
    ttlMs = DEFAULT_LOCK_TTL_MS
  ): WorkspaceFileLock {
    this.authorize(userId, workspaceId, 'editor');
    const wsLocks = this.pruneExpiredLocks(workspaceId);
    const existing = wsLocks.get(relativePath);
    const now = Date.now();

    if (existing && existing.lockedBy !== userId && existing.expiresAt > now) {
      throw new WorkspaceLockedError(relativePath, existing.lockedBy, existing.expiresAt);
    }

    const boundedTtl = Math.min(Math.max(5_000, ttlMs), 120_000);
    const lock: WorkspaceFileLock = {
      path: relativePath,
      lockedBy: userId,
      lockToken:
        existing && existing.lockedBy === userId
          ? existing.lockToken
          : `lock_${randomBytes(8).toString('hex')}`,
      acquiredAt: existing && existing.lockedBy === userId ? existing.acquiredAt : now,
      expiresAt: now + boundedTtl,
    };
    wsLocks.set(relativePath, lock);

    this.audit.log({
      workspaceId,
      userId,
      action: 'lock.acquire',
      target: relativePath,
    });
    return lock;
  }

  releaseFileLock(
    userId: string,
    workspaceId: string,
    relativePath: string,
    lockToken?: string
  ): void {
    const { userRole } = this.authorize(userId, workspaceId, 'editor');
    const wsLocks = this.pruneExpiredLocks(workspaceId);
    const existing = wsLocks.get(relativePath);
    if (!existing) return;

    // Owners can break stale locks; editors must own the lock or hold its token
    if (existing.lockedBy !== userId && userRole !== 'owner') {
      throw new WorkspaceAccessDeniedError('Cannot release a lock owned by another user.');
    }
    if (lockToken && existing.lockToken !== lockToken && userRole !== 'owner') {
      throw new WorkspaceAccessDeniedError('Invalid lock token.');
    }

    wsLocks.delete(relativePath);
    this.audit.log({
      workspaceId,
      userId,
      action: 'lock.release',
      target: relativePath,
    });
  }

  getFileLock(userId: string, workspaceId: string, relativePath: string): WorkspaceFileLock | null {
    this.authorize(userId, workspaceId, 'viewer');
    const wsLocks = this.pruneExpiredLocks(workspaceId);
    return wsLocks.get(relativePath) ?? null;
  }

  // ---------------------------------------------------------------------------
  // File Operations (Scoped to Workspace, Locks, OCC and Quota)
  // ---------------------------------------------------------------------------

  async readFile(
    userId: string,
    workspaceId: string,
    relativePath: string
  ): Promise<FileReadResult> {
    this.authorize(userId, workspaceId, 'viewer');
    return this.storage.read(workspaceId, relativePath);
  }

  async writeFile(
    userId: string,
    workspaceId: string,
    relativePath: string,
    content: string,
    options?: FileWriteOptions
  ): Promise<FileWriteResult> {
    const { metadata } = this.authorize(userId, workspaceId, 'editor');
    if (metadata.status === 'archived') {
      throw new WorkspaceError(
        'Workspace is archived. Unarchive it to edit files.',
        400,
        'WORKSPACE_ARCHIVED'
      );
    }

    this.assertNotLockedByAnother(userId, workspaceId, relativePath, options?.lockToken);

    const result = await this.storage.write(
      workspaceId,
      relativePath,
      content,
      metadata.quota,
      options
    );

    metadata.updatedAt = Date.now();
    this.lifecycle.saveMetadata(metadata);

    return result;
  }

  async renameFile(
    userId: string,
    workspaceId: string,
    oldRelativePath: string,
    newRelativePath: string,
    options?: { overwrite?: boolean; expectedRevision?: string; lockToken?: string }
  ): Promise<FileRenameResult> {
    const { metadata } = this.authorize(userId, workspaceId, 'editor');
    if (metadata.status === 'archived') {
      throw new WorkspaceError(
        'Workspace is archived. Unarchive it to rename files.',
        400,
        'WORKSPACE_ARCHIVED'
      );
    }

    this.assertNotLockedByAnother(userId, workspaceId, oldRelativePath, options?.lockToken);
    this.assertNotLockedByAnother(userId, workspaceId, newRelativePath, options?.lockToken);

    const res = await this.storage.rename(workspaceId, oldRelativePath, newRelativePath, options);
    metadata.updatedAt = Date.now();
    this.lifecycle.saveMetadata(metadata);

    this.audit.log({
      workspaceId,
      userId,
      action: 'file.rename',
      target: `${res.oldPath} -> ${res.newPath}`,
    });
    return res;
  }

  async deleteFile(
    userId: string,
    workspaceId: string,
    relativePath: string,
    lockToken?: string
  ): Promise<void> {
    const { metadata } = this.authorize(userId, workspaceId, 'editor');
    if (metadata.status === 'archived') {
      throw new WorkspaceError(
        'Workspace is archived. Unarchive it to delete files.',
        400,
        'WORKSPACE_ARCHIVED'
      );
    }

    this.assertNotLockedByAnother(userId, workspaceId, relativePath, lockToken);

    await this.storage.delete(workspaceId, relativePath);
    metadata.updatedAt = Date.now();
    this.lifecycle.saveMetadata(metadata);

    this.audit.log({
      workspaceId,
      userId,
      action: 'file.delete',
      target: relativePath,
    });
  }

  async listFiles(
    userId: string,
    workspaceId: string,
    directoryPath = ''
  ): Promise<WorkspaceFileStat[]> {
    this.authorize(userId, workspaceId, 'viewer');
    return this.storage.list(workspaceId, directoryPath);
  }

  async statFile(
    userId: string,
    workspaceId: string,
    relativePath: string
  ): Promise<WorkspaceFileStat | null> {
    this.authorize(userId, workspaceId, 'viewer');
    return this.storage.stat(workspaceId, relativePath);
  }

  async getWorkspaceUsage(userId: string, workspaceId: string): Promise<WorkspaceUsage> {
    const { metadata } = this.authorize(userId, workspaceId, 'viewer');
    const usage = await this.storage.calculateUsage(workspaceId);

    const percentBytes =
      metadata.quota.maxBytes > 0
        ? Math.min(100, (usage.totalBytes / metadata.quota.maxBytes) * 100)
        : 0;
    const percentFiles =
      metadata.quota.maxFiles > 0
        ? Math.min(100, (usage.fileCount / metadata.quota.maxFiles) * 100)
        : 0;

    return {
      totalBytes: usage.totalBytes,
      fileCount: usage.fileCount,
      quota: metadata.quota,
      percentBytesUsed: Number(percentBytes.toFixed(2)),
      percentFilesUsed: Number(percentFiles.toFixed(2)),
      isBytesExceeded: usage.totalBytes > metadata.quota.maxBytes,
      isFilesExceeded: usage.fileCount > metadata.quota.maxFiles,
    };
  }

  // ---------------------------------------------------------------------------
  // Snapshots & Versioning
  // ---------------------------------------------------------------------------

  async createSnapshot(
    userId: string,
    workspaceId: string,
    label: string,
    description?: string
  ): Promise<WorkspaceSnapshot> {
    const { metadata } = this.authorize(userId, workspaceId, 'editor');
    const snapshotId = `snap_${Date.now().toString(36)}_${randomBytes(3).toString('hex')}`;
    const snap = await this.storage.createSnapshot(
      workspaceId,
      snapshotId,
      {
        label: label.trim() || 'Untitled Snapshot',
        description,
        createdBy: userId,
      },
      metadata.quota
    );
    this.audit.log({
      workspaceId,
      userId,
      action: 'snapshot.create',
      target: snap.id,
      detail: snap.label,
    });
    return snap;
  }

  async restoreSnapshot(userId: string, workspaceId: string, snapshotId: string): Promise<void> {
    const { metadata } = this.authorize(userId, workspaceId, 'owner');
    if (metadata.status === 'archived') {
      throw new WorkspaceError(
        'Cannot restore snapshot to an archived workspace.',
        400,
        'WORKSPACE_ARCHIVED'
      );
    }
    await this.storage.restoreSnapshot(workspaceId, snapshotId);
    metadata.updatedAt = Date.now();
    metadata.version += 1;
    this.lifecycle.saveMetadata(metadata);

    this.audit.log({
      workspaceId,
      userId,
      action: 'snapshot.restore',
      target: snapshotId,
    });
  }

  async listSnapshots(userId: string, workspaceId: string): Promise<WorkspaceSnapshot[]> {
    this.authorize(userId, workspaceId, 'viewer');
    return this.storage.listSnapshots(workspaceId);
  }

  // ---------------------------------------------------------------------------
  // Collaborators & RBAC
  // ---------------------------------------------------------------------------

  async addCollaborator(
    userId: string,
    workspaceId: string,
    collaboratorUserId: string,
    role: WorkspaceRole,
    email?: string
  ): Promise<WorkspaceCollaborator> {
    this.assertValidId(collaboratorUserId, 'collaboratorUserId');
    const { metadata } = this.authorize(userId, workspaceId, 'owner');
    if (collaboratorUserId === metadata.ownerId) {
      throw new WorkspaceError('Owner cannot be added as collaborator.', 400, 'INVALID_COLLABORATOR');
    }
    if (role !== 'editor' && role !== 'viewer') {
      throw new WorkspaceError('Collaborator role must be "editor" or "viewer".', 400, 'INVALID_ROLE');
    }

    const collab: WorkspaceCollaborator = {
      userId: collaboratorUserId,
      email,
      role,
      addedAt: Date.now(),
    };

    metadata.collaborators[collaboratorUserId] = collab;
    metadata.updatedAt = Date.now();
    metadata.version += 1;
    this.lifecycle.saveMetadata(metadata);

    this.audit.log({
      workspaceId,
      userId,
      action: 'collaborator.add',
      target: collaboratorUserId,
      detail: `role=${role}`,
    });

    return collab;
  }

  async removeCollaborator(
    userId: string,
    workspaceId: string,
    collaboratorUserId: string
  ): Promise<void> {
    this.assertValidId(collaboratorUserId, 'collaboratorUserId');
    const { metadata } = this.authorize(userId, workspaceId, 'owner');
    if (!metadata.collaborators[collaboratorUserId]) {
      return; // Idempotent
    }
    delete metadata.collaborators[collaboratorUserId];
    metadata.updatedAt = Date.now();
    metadata.version += 1;
    this.lifecycle.saveMetadata(metadata);

    this.audit.log({
      workspaceId,
      userId,
      action: 'collaborator.remove',
      target: collaboratorUserId,
    });
  }

  async updateCollaboratorRole(
    userId: string,
    workspaceId: string,
    collaboratorUserId: string,
    newRole: WorkspaceRole
  ): Promise<WorkspaceCollaborator> {
    this.assertValidId(collaboratorUserId, 'collaboratorUserId');
    const { metadata } = this.authorize(userId, workspaceId, 'owner');
    const existing = metadata.collaborators[collaboratorUserId];
    if (!existing) {
      throw new WorkspaceError(
        `Collaborator "${collaboratorUserId}" not found in workspace.`,
        404,
        'COLLABORATOR_NOT_FOUND'
      );
    }
    if (newRole !== 'editor' && newRole !== 'viewer') {
      throw new WorkspaceError('Collaborator role must be "editor" or "viewer".', 400, 'INVALID_ROLE');
    }

    const prevRole = existing.role;
    existing.role = newRole;
    metadata.updatedAt = Date.now();
    metadata.version += 1;
    this.lifecycle.saveMetadata(metadata);

    this.audit.log({
      workspaceId,
      userId,
      action: 'collaborator.role_change',
      target: collaboratorUserId,
      detail: `${prevRole} -> ${newRole}`,
    });

    return existing;
  }

  // ---------------------------------------------------------------------------
  // Audit Log Inspection (Owner-Only, Preserved Across Workspace Deletion)
  // ---------------------------------------------------------------------------

  private authorizeAuditOwner(userId: string, workspaceId: string): void {
    this.assertValidId(userId, 'userId');
    this.assertValidId(workspaceId, 'workspaceId');

    const metadata = this.lifecycle.loadMetadata(workspaceId);
    if (!metadata) {
      throw new WorkspaceNotFoundError(workspaceId);
    }
    if (metadata.ownerId !== userId) {
      throw new WorkspaceAccessDeniedError('Access denied for this workspace.');
    }
  }

  getAuditLogs(userId: string, workspaceId: string, limit = 50): WorkspaceAuditEntry[] {
    this.authorizeAuditOwner(userId, workspaceId);
    return this.audit.list(workspaceId, limit);
  }

  getAuditReport(userId: string, workspaceId: string, limit = 50): WorkspaceAuditReadResult {
    this.authorizeAuditOwner(userId, workspaceId);
    return this.audit.listDetailed(workspaceId, limit);
  }

  // ---------------------------------------------------------------------------
  // Collaboration Presence & Heartbeats
  // ---------------------------------------------------------------------------

  recordHeartbeat(
    userId: string,
    workspaceId: string,
    activeFilePath?: string,
    email?: string
  ): WorkspaceUserPresence[] {
    const { userRole } = this.authorize(userId, workspaceId, 'viewer');
    let wsPresence = this.presence.get(workspaceId);
    if (!wsPresence) {
      wsPresence = new Map();
      this.presence.set(workspaceId, wsPresence);
    }

    const now = Date.now();
    wsPresence.set(userId, {
      userId,
      email,
      activeFilePath,
      lastSeenAt: now,
      role: userRole,
    });

    for (const [uid, p] of wsPresence.entries()) {
      if (now - p.lastSeenAt > PRESENCE_TTL_MS) {
        wsPresence.delete(uid);
      }
    }

    return Array.from(wsPresence.values());
  }

  getPresence(userId: string, workspaceId: string): WorkspaceUserPresence[] {
    this.authorize(userId, workspaceId, 'viewer');
    const wsPresence = this.presence.get(workspaceId);
    if (!wsPresence) return [];

    const now = Date.now();
    const active: WorkspaceUserPresence[] = [];
    for (const [uid, p] of wsPresence.entries()) {
      if (now - p.lastSeenAt <= PRESENCE_TTL_MS) {
        active.push(p);
      } else {
        wsPresence.delete(uid);
      }
    }
    return active;
  }

  // ---------------------------------------------------------------------------
  // Physical Path Resolution for Git & Runtime (Server-Side Only)
  // ---------------------------------------------------------------------------

  getPhysicalRoot(
    userId: string,
    workspaceId: string,
    requiredRole: WorkspaceRole = 'viewer'
  ): string {
    this.authorize(userId, workspaceId, requiredRole);
    return this.storage.getPhysicalRoot(workspaceId);
  }
}
