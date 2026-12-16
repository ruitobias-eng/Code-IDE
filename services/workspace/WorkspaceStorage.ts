import path from 'node:path';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import type {
  FileReadResult,
  FileRenameResult,
  FileWriteOptions,
  FileWriteResult,
  WorkspaceFileStat,
  WorkspaceQuota,
  WorkspaceSnapshot,
} from './WorkspaceTypes';
import {
  WorkspaceConflictError,
  WorkspaceError,
  WorkspaceQuotaExceededError,
} from './WorkspaceTypes';

export interface StorageProviderCapabilities {
  providerType: 'local-filesystem' | 'object-storage' | 'network-filesystem';
  supportsVersioning: boolean;
  supportsAtomicRename: boolean;
  isPersistentAcrossServerlessInvocations: boolean;
  consistencyModel: 'strong-posix' | 'eventual' | 'read-after-write';
}

/**
 * Vendor-independent storage contract for Cloud Workspaces.
 *
 * Designed so CODE IDE can be backed by:
 * - Local POSIX filesystem (implemented below for single-node / persistent volumes)
 * - Object Storage (S3 / GCS / R2 — future adapter)
 * - Managed network filesystems (AWS EFS / Cloud Filestore — future adapter)
 */
export interface IWorkspaceStorageProvider {
  readonly capabilities: StorageProviderCapabilities;

  initWorkspace(workspaceId: string): Promise<void>;
  read(workspaceId: string, relativePath: string): Promise<FileReadResult>;
  write(
    workspaceId: string,
    relativePath: string,
    content: string,
    quota: WorkspaceQuota,
    options?: FileWriteOptions
  ): Promise<FileWriteResult>;
  rename(
    workspaceId: string,
    oldRelativePath: string,
    newRelativePath: string,
    options?: { overwrite?: boolean; expectedRevision?: string }
  ): Promise<FileRenameResult>;
  delete(workspaceId: string, relativePath: string): Promise<void>;
  list(workspaceId: string, directoryPath?: string): Promise<WorkspaceFileStat[]>;
  stat(workspaceId: string, relativePath: string): Promise<WorkspaceFileStat | null>;
  calculateUsage(workspaceId: string): Promise<{ totalBytes: number; fileCount: number }>;
  createSnapshot(
    workspaceId: string,
    snapshotId: string,
    meta: { label: string; description?: string; createdBy: string },
    quota?: WorkspaceQuota
  ): Promise<WorkspaceSnapshot>;
  restoreSnapshot(workspaceId: string, snapshotId: string): Promise<void>;
  listSnapshots(workspaceId: string): Promise<WorkspaceSnapshot[]>;
  purgeWorkspace(workspaceId: string): Promise<void>;
  getPhysicalRoot(workspaceId: string): string;
}

const RESERVED_DIRS = new Set(['.workspace', '.git', '.snapshots']);
const SAFE_WS_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_SNAPSHOT_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

function computeHash(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex').slice(0, 32);
}

const DEFAULT_MAX_SNAPSHOTS = 20;
const DEFAULT_MAX_SNAPSHOT_BYTES = 104_857_600; // 100 MB

/**
 * LocalFileSystemStorageProvider
 *
 * Persists files inside an isolated directory per workspace under `baseRoot`.
 *
 * CONCURRENCY & TOCTOU LIMITATIONS:
 * - Mutating operations (`write`, `rename`, `delete`, `createSnapshot`, `restoreSnapshot`,
 *   `purgeWorkspace`) are serialized per workspace inside a single Node.js process via an
 *   in-memory async mutex (`withWorkspaceLock`), ensuring `expectedRevision` checks,
 *   quota calculation, temp-file creation, and atomic `renameSync` execute in one critical section.
 * - LIMITATION: This mutex is in-process ONLY. There is no cross-process `flock` or distributed
 *   lock across multiple containers/serverless invocations. Concurrent writes across distinct
 *   OS processes remain subject to TOCTOU races unless backed by a distributed lock/object store.
 * - LIMITATION: Local disk is NOT shared across ephemeral serverless instances unless
 *   `WORKSPACES_ROOT` is mounted on shared persistent storage (e.g. EFS, Fly Volumes, PVC).
 */
export class LocalFileSystemStorageProvider implements IWorkspaceStorageProvider {
  readonly baseRoot: string;
  private readonly workspaceQueues = new Map<string, Promise<void>>();
  readonly capabilities: StorageProviderCapabilities = {
    providerType: 'local-filesystem',
    supportsVersioning: true,
    supportsAtomicRename: true,
    isPersistentAcrossServerlessInvocations: false,
    consistencyModel: 'strong-posix',
  };

  constructor(baseRoot: string) {
    this.baseRoot = path.resolve(baseRoot);
    if (!existsSync(this.baseRoot)) {
      mkdirSync(this.baseRoot, { recursive: true });
    }
  }

  private async withWorkspaceLock<T>(workspaceId: string, task: () => Promise<T>): Promise<T> {
    const prev = this.workspaceQueues.get(workspaceId) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const next = prev.then(() => gate);
    this.workspaceQueues.set(workspaceId, next);

    await prev;
    try {
      return await task();
    } finally {
      release();
      if (this.workspaceQueues.get(workspaceId) === next) {
        this.workspaceQueues.delete(workspaceId);
      }
    }
  }

  getPhysicalRoot(workspaceId: string): string {
    if (!workspaceId || !SAFE_WS_ID_REGEX.test(workspaceId)) {
      throw new WorkspaceError('Invalid workspace identifier.', 400, 'INVALID_WORKSPACE_ID');
    }
    const realBase = realpathSync(this.baseRoot);
    const wsPath = path.resolve(realBase, workspaceId);
    const expectedPrefix = realBase.endsWith(path.sep) ? realBase : `${realBase}${path.sep}`;
    if (!wsPath.startsWith(expectedPrefix)) {
      throw new WorkspaceError('Forbidden workspace path.', 403, 'PATH_ESCAPED');
    }
    if (existsSync(wsPath)) {
      const st = lstatSync(wsPath);
      if (st.isSymbolicLink() || !st.isDirectory()) {
        throw new WorkspaceError('Forbidden symlink workspace root.', 403, 'SYMLINK_ESCAPED');
      }
      const realWs = realpathSync(wsPath);
      if (!realWs.startsWith(expectedPrefix)) {
        throw new WorkspaceError('Forbidden workspace path.', 403, 'PATH_ESCAPED');
      }
      return realWs;
    }
    return wsPath;
  }

  private normalizeAndValidateRelativePath(relativePath: string): string {
    if (typeof relativePath !== 'string') {
      throw new WorkspaceError('Path must be a string.', 400, 'INVALID_PATH');
    }
    const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
    if (!normalized) {
      throw new WorkspaceError('Path cannot be empty.', 400, 'INVALID_PATH');
    }
    if (normalized.includes('\0') || /^[a-zA-Z]:/.test(normalized)) {
      throw new WorkspaceError('Forbidden path characters.', 400, 'INVALID_PATH');
    }
    const segments = normalized.split('/');
    for (const seg of segments) {
      if (!seg || seg === '.' || seg === '..') {
        throw new WorkspaceError('Forbidden path traversal attempt.', 400, 'PATH_TRAVERSAL');
      }
      if (RESERVED_DIRS.has(seg)) {
        throw new WorkspaceError(`Access to reserved path "${seg}" is forbidden.`, 403, 'RESERVED_PATH');
      }
    }
    return segments.join('/');
  }

  private resolveContainedPath(
    workspaceId: string,
    relativePath: string,
    options: { allowEmpty?: boolean } = {}
  ): { fullPath: string; cleanPath: string } {
    const wsRoot = this.getPhysicalRoot(workspaceId);
    if (!existsSync(wsRoot)) {
      mkdirSync(wsRoot, { recursive: true });
    }
    const wsLstat = lstatSync(wsRoot);
    if (wsLstat.isSymbolicLink() || !wsLstat.isDirectory()) {
      throw new WorkspaceError('Forbidden symlink workspace root.', 403, 'SYMLINK_ESCAPED');
    }
    const realWsRoot = realpathSync(wsRoot);

    const rawTrimmed = typeof relativePath === 'string' ? relativePath.trim() : '';
    if (options.allowEmpty && (!rawTrimmed || rawTrimmed === '/')) {
      return { fullPath: realWsRoot, cleanPath: '' };
    }

    const cleanPath = this.normalizeAndValidateRelativePath(relativePath);
    const resolved = path.resolve(realWsRoot, cleanPath);
    const expectedPrefix = realWsRoot.endsWith(path.sep) ? realWsRoot : `${realWsRoot}${path.sep}`;

    if (resolved !== realWsRoot && !resolved.startsWith(expectedPrefix)) {
      throw new WorkspaceError('Forbidden path outside workspace.', 403, 'PATH_ESCAPED');
    }

    const segments = cleanPath.split('/').filter(Boolean);
    let current = realWsRoot;
    for (let i = 0; i < segments.length; i += 1) {
      current = path.join(current, segments[i]);
      let lstat;
      try {
        lstat = lstatSync(current);
      } catch {
        break;
      }
      if (lstat.isSymbolicLink()) {
        throw new WorkspaceError('Symbolic links are forbidden inside workspaces.', 403, 'SYMLINK_FORBIDDEN');
      }
    }

    return { fullPath: resolved, cleanPath };
  }

  async initWorkspace(workspaceId: string): Promise<void> {
    const wsRoot = this.getPhysicalRoot(workspaceId);
    if (!existsSync(wsRoot)) {
      mkdirSync(wsRoot, { recursive: true });
    }
    const internalDir = path.join(wsRoot, '.workspace');
    if (!existsSync(internalDir)) {
      mkdirSync(internalDir, { recursive: true });
    }
    const snapshotsDir = path.join(wsRoot, '.snapshots');
    if (!existsSync(snapshotsDir)) {
      mkdirSync(snapshotsDir, { recursive: true });
    }
  }

  async read(workspaceId: string, relativePath: string): Promise<FileReadResult> {
    const { fullPath, cleanPath } = this.resolveContainedPath(workspaceId, relativePath);
    if (!existsSync(fullPath)) {
      throw new WorkspaceError(`File "${cleanPath}" does not exist.`, 404, 'FILE_NOT_FOUND');
    }
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      throw new WorkspaceError(`Path "${cleanPath}" is a directory.`, 400, 'PATH_IS_DIRECTORY');
    }

    const buffer = readFileSync(fullPath);
    const content = buffer.toString('utf8');
    const revision = computeHash(buffer);

    return {
      content,
      revision,
      stat: {
        path: cleanPath,
        type: 'file',
        size: stat.size,
        updatedAt: stat.mtimeMs,
        revision,
      },
    };
  }

  async write(
    workspaceId: string,
    relativePath: string,
    content: string,
    quota: WorkspaceQuota,
    options?: FileWriteOptions
  ): Promise<FileWriteResult> {
    return this.withWorkspaceLock(workspaceId, async () => {
      const { fullPath, cleanPath } = this.resolveContainedPath(workspaceId, relativePath);
      const buffer = Buffer.from(content, 'utf8');

    if (buffer.length > quota.maxFileSizeBytes) {
      throw new WorkspaceQuotaExceededError(
        `File size (${(buffer.length / 1024 / 1024).toFixed(2)} MB) exceeds maximum allowed (${(
          quota.maxFileSizeBytes /
          1024 /
          1024
        ).toFixed(2)} MB).`
      );
    }

    const fileExists = existsSync(fullPath);
    let previousRevision: string | undefined;
    if (fileExists) {
      const existingStat = statSync(fullPath);
      if (existingStat.isDirectory()) {
        throw new WorkspaceError(`Path "${cleanPath}" is a directory.`, 400, 'PATH_IS_DIRECTORY');
      }
      const existingBuf = readFileSync(fullPath);
      previousRevision = computeHash(existingBuf);

      if (options?.createOnly) {
        throw new WorkspaceConflictError(`File "${cleanPath}" already exists.`, previousRevision);
      }

      if (options?.expectedRevision && options.expectedRevision !== previousRevision) {
        throw new WorkspaceConflictError(
          `Conflict writing "${cleanPath}". Expected revision ${options.expectedRevision}, found ${previousRevision}.`,
          previousRevision
        );
      }
    }

    const currentUsage = await this.calculateUsage(workspaceId);
    const oldSize = fileExists ? statSync(fullPath).size : 0;
    const newTotalBytes = currentUsage.totalBytes - oldSize + buffer.length;
    const newFileCount = fileExists ? currentUsage.fileCount : currentUsage.fileCount + 1;

    if (newTotalBytes > quota.maxBytes) {
      throw new WorkspaceQuotaExceededError(
        `Workspace storage limit exceeded: ${(newTotalBytes / 1024 / 1024).toFixed(2)} MB / ${(
          quota.maxBytes /
          1024 /
          1024
        ).toFixed(2)} MB.`
      );
    }

    if (newFileCount > quota.maxFiles) {
      throw new WorkspaceQuotaExceededError(
        `Maximum file count exceeded: ${newFileCount} / ${quota.maxFiles} files.`
      );
    }

    const parentDir = path.dirname(fullPath);
    if (!existsSync(parentDir)) {
      mkdirSync(parentDir, { recursive: true });
    }

    const tmpFile = `${fullPath}.tmp-${Date.now()}-${randomBytes(4).toString('hex')}`;
    try {
      writeFileSync(tmpFile, buffer);
      renameSync(tmpFile, fullPath);
    } catch (err) {
      if (existsSync(tmpFile)) {
        try {
          unlinkSync(tmpFile);
        } catch {
          // ignore cleanup failure
        }
      }
      throw err;
    }

    const newStat = statSync(fullPath);
    const revision = computeHash(buffer);

      return {
        revision,
        previousRevision,
        stat: {
          path: cleanPath,
          type: 'file',
          size: newStat.size,
          updatedAt: newStat.mtimeMs,
          revision,
        },
      };
    });
  }

  async rename(
    workspaceId: string,
    oldRelativePath: string,
    newRelativePath: string,
    options?: { overwrite?: boolean; expectedRevision?: string }
  ): Promise<FileRenameResult> {
    return this.withWorkspaceLock(workspaceId, async () => {
      const src = this.resolveContainedPath(workspaceId, oldRelativePath);
      const dest = this.resolveContainedPath(workspaceId, newRelativePath);

    if (!existsSync(src.fullPath)) {
      throw new WorkspaceError(`Source path "${src.cleanPath}" does not exist.`, 404, 'FILE_NOT_FOUND');
    }

    const srcStat = statSync(src.fullPath);
    if (srcStat.isFile() && options?.expectedRevision) {
      const currentRev = computeHash(readFileSync(src.fullPath));
      if (currentRev !== options.expectedRevision) {
        throw new WorkspaceConflictError(
          `Conflict renaming "${src.cleanPath}". Expected revision ${options.expectedRevision}, found ${currentRev}.`,
          currentRev
        );
      }
    }

    if (existsSync(dest.fullPath) && !options?.overwrite) {
      throw new WorkspaceConflictError(`Destination "${dest.cleanPath}" already exists.`);
    }

    const destParent = path.dirname(dest.fullPath);
    if (!existsSync(destParent)) {
      mkdirSync(destParent, { recursive: true });
    }

    renameSync(src.fullPath, dest.fullPath);
    const newStat = statSync(dest.fullPath);
    const isDir = newStat.isDirectory();
    const revision = isDir ? 'dir' : computeHash(readFileSync(dest.fullPath));

      return {
        oldPath: src.cleanPath,
        newPath: dest.cleanPath,
        stat: {
          path: dest.cleanPath,
          type: isDir ? 'directory' : 'file',
          size: newStat.size,
          updatedAt: newStat.mtimeMs,
          revision,
        },
      };
    });
  }

  async delete(workspaceId: string, relativePath: string): Promise<void> {
    return this.withWorkspaceLock(workspaceId, async () => {
      const { fullPath } = this.resolveContainedPath(workspaceId, relativePath);
      if (!existsSync(fullPath)) {
        return; // Idempotent delete
      }
      const stat = lstatSync(fullPath);
      if (stat.isDirectory()) {
        rmSync(fullPath, { recursive: true, force: true });
      } else {
        unlinkSync(fullPath);
      }
    });
  }

  async stat(workspaceId: string, relativePath: string): Promise<WorkspaceFileStat | null> {
    const { fullPath, cleanPath } = this.resolveContainedPath(workspaceId, relativePath);
    if (!existsSync(fullPath)) {
      return null;
    }
    const stat = statSync(fullPath);
    const isDir = stat.isDirectory();
    const revision = isDir ? 'dir' : computeHash(readFileSync(fullPath));

    return {
      path: cleanPath,
      type: isDir ? 'directory' : 'file',
      size: stat.size,
      updatedAt: stat.mtimeMs,
      revision,
    };
  }

  async list(workspaceId: string, directoryPath = ''): Promise<WorkspaceFileStat[]> {
    const wsRoot = this.getPhysicalRoot(workspaceId);
    if (!existsSync(wsRoot)) {
      return [];
    }
    const { fullPath: targetDir } = this.resolveContainedPath(workspaceId, directoryPath, {
      allowEmpty: true,
    });
    if (!existsSync(targetDir)) {
      return [];
    }

    const results: WorkspaceFileStat[] = [];
    const realWsRoot = realpathSync(wsRoot);

    const crawl = (dir: string) => {
      const entries = readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (RESERVED_DIRS.has(entry.name) || entry.isSymbolicLink()) {
          continue;
        }
        const full = path.join(dir, entry.name);
        const rel = path.relative(realWsRoot, full).replace(/\\/g, '/');

        if (entry.isDirectory()) {
          results.push({
            path: rel,
            type: 'directory',
            size: 0,
            updatedAt: statSync(full).mtimeMs,
            revision: 'dir',
          });
          crawl(full);
        } else if (entry.isFile()) {
          const st = statSync(full);
          const buf = readFileSync(full);
          results.push({
            path: rel,
            type: 'file',
            size: st.size,
            updatedAt: st.mtimeMs,
            revision: computeHash(buf),
          });
        }
      }
    };

    crawl(targetDir);
    return results.sort((a, b) => a.path.localeCompare(b.path));
  }

  async calculateUsage(workspaceId: string): Promise<{ totalBytes: number; fileCount: number }> {
    const wsRoot = this.getPhysicalRoot(workspaceId);
    if (!existsSync(wsRoot)) {
      return { totalBytes: 0, fileCount: 0 };
    }

    let totalBytes = 0;
    let fileCount = 0;

    const crawl = (dir: string) => {
      let entries;
      try {
        entries = readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (RESERVED_DIRS.has(entry.name) || entry.isSymbolicLink()) {
          continue;
        }
        const full = path.join(dir, entry.name);
        try {
          if (entry.isDirectory()) {
            crawl(full);
          } else if (entry.isFile()) {
            totalBytes += statSync(full).size;
            fileCount += 1;
          }
        } catch {
          // ignore transient files
        }
      }
    };

    crawl(wsRoot);
    return { totalBytes, fileCount };
  }

  /**
   * Snapshot Quota Policy:
   * Snapshots have a dedicated limit (`maxSnapshots` and `maxSnapshotBytes`, defaulting to
   * 20 snapshots / 100 MB) enforced inside the workspace lock. This prevents unbounded disk
   * growth from repeated snapshots while keeping working-tree edits isolated from snapshot history.
   */
  async createSnapshot(
    workspaceId: string,
    snapshotId: string,
    meta: { label: string; description?: string; createdBy: string },
    quota?: WorkspaceQuota
  ): Promise<WorkspaceSnapshot> {
    return this.withWorkspaceLock(workspaceId, async () => {
      if (!SAFE_SNAPSHOT_ID_REGEX.test(snapshotId)) {
        throw new WorkspaceError('Invalid snapshot identifier.', 400, 'INVALID_SNAPSHOT_ID');
      }
      const wsRoot = this.getPhysicalRoot(workspaceId);
      const snapshotsDir = path.join(wsRoot, '.snapshots');
      if (!existsSync(snapshotsDir)) {
        mkdirSync(snapshotsDir, { recursive: true });
      }

      const existingSnapshots = await this.listSnapshots(workspaceId);
      const maxSnapshots = quota?.maxSnapshots ?? DEFAULT_MAX_SNAPSHOTS;
      const maxSnapshotBytes = quota?.maxSnapshotBytes ?? DEFAULT_MAX_SNAPSHOT_BYTES;

      if (existingSnapshots.length >= maxSnapshots) {
        throw new WorkspaceQuotaExceededError(
          `Snapshot count limit exceeded: ${existingSnapshots.length} / ${maxSnapshots} snapshots.`
        );
      }

      const currentUsage = await this.calculateUsage(workspaceId);
      const existingSnapBytes = existingSnapshots.reduce((acc, s) => acc + s.totalBytes, 0);
      if (existingSnapBytes + currentUsage.totalBytes > maxSnapshotBytes) {
        throw new WorkspaceQuotaExceededError(
          `Snapshot storage limit exceeded: ${(
            (existingSnapBytes + currentUsage.totalBytes) /
            1024 /
            1024
          ).toFixed(2)} MB / ${(maxSnapshotBytes / 1024 / 1024).toFixed(2)} MB.`
        );
      }

      const snapshotDest = path.join(snapshotsDir, snapshotId);
      if (existsSync(snapshotDest)) {
        throw new WorkspaceError(`Snapshot "${snapshotId}" already exists.`, 409, 'SNAPSHOT_EXISTS');
      }
      mkdirSync(snapshotDest, { recursive: true });

      let fileCount = 0;
      let totalBytes = 0;

      const copyDir = (src: string, dest: string) => {
        const entries = readdirSync(src, { withFileTypes: true });
        for (const entry of entries) {
          if (RESERVED_DIRS.has(entry.name) || entry.isSymbolicLink()) continue;
          const srcPath = path.join(src, entry.name);
          const destPath = path.join(dest, entry.name);

          if (entry.isDirectory()) {
            mkdirSync(destPath, { recursive: true });
            copyDir(srcPath, destPath);
          } else if (entry.isFile()) {
            copyFileSync(srcPath, destPath);
            const st = statSync(destPath);
            totalBytes += st.size;
            fileCount += 1;
          }
        }
      };

      copyDir(wsRoot, snapshotDest);

      const snapshotData: WorkspaceSnapshot = {
        id: snapshotId,
        workspaceId,
        label: meta.label,
        description: meta.description,
        createdAt: Date.now(),
        createdBy: meta.createdBy,
        fileCount,
        totalBytes,
      };

      writeFileSync(
        path.join(snapshotDest, '.snapshot-meta.json'),
        JSON.stringify(snapshotData, null, 2),
        'utf8'
      );

      return snapshotData;
    });
  }

  async restoreSnapshot(workspaceId: string, snapshotId: string): Promise<void> {
    return this.withWorkspaceLock(workspaceId, async () => {
      if (!SAFE_SNAPSHOT_ID_REGEX.test(snapshotId)) {
        throw new WorkspaceError('Invalid snapshot identifier.', 400, 'INVALID_SNAPSHOT_ID');
      }
      const wsRoot = this.getPhysicalRoot(workspaceId);
      const snapshotSrc = path.join(wsRoot, '.snapshots', snapshotId);
      if (!existsSync(snapshotSrc)) {
        throw new WorkspaceError(`Snapshot "${snapshotId}" not found.`, 404, 'SNAPSHOT_NOT_FOUND');
      }

      const entries = readdirSync(wsRoot, { withFileTypes: true });
      for (const entry of entries) {
        if (RESERVED_DIRS.has(entry.name)) continue;
        rmSync(path.join(wsRoot, entry.name), { recursive: true, force: true });
      }

      const copyDir = (src: string, dest: string) => {
        const items = readdirSync(src, { withFileTypes: true });
        for (const item of items) {
          if (item.name === '.snapshot-meta.json' || item.isSymbolicLink()) continue;
          const srcPath = path.join(src, item.name);
          const destPath = path.join(dest, item.name);

          if (item.isDirectory()) {
            mkdirSync(destPath, { recursive: true });
            copyDir(srcPath, destPath);
          } else if (item.isFile()) {
            copyFileSync(srcPath, destPath);
          }
        }
      };

      copyDir(snapshotSrc, wsRoot);
    });
  }

  async listSnapshots(workspaceId: string): Promise<WorkspaceSnapshot[]> {
    const wsRoot = this.getPhysicalRoot(workspaceId);
    const snapshotsDir = path.join(wsRoot, '.snapshots');
    if (!existsSync(snapshotsDir)) {
      return [];
    }

    const results: WorkspaceSnapshot[] = [];
    const entries = readdirSync(snapshotsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const metaFile = path.join(snapshotsDir, entry.name, '.snapshot-meta.json');
      if (existsSync(metaFile)) {
        try {
          const raw = readFileSync(metaFile, 'utf8');
          results.push(JSON.parse(raw));
        } catch {
          // ignore corrupted snapshot metadata
        }
      }
    }

    return results.sort((a, b) => b.createdAt - a.createdAt);
  }

  async purgeWorkspace(workspaceId: string): Promise<void> {
    return this.withWorkspaceLock(workspaceId, async () => {
      const wsRoot = this.getPhysicalRoot(workspaceId);
      if (existsSync(wsRoot)) {
        rmSync(wsRoot, { recursive: true, force: true });
      }
    });
  }
}
