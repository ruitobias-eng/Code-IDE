import path from 'node:path';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IWorkspaceStorageProvider } from './WorkspaceStorage';
import type {
  WorkspaceAuditEntry,
  WorkspaceCreateOptions,
  WorkspaceMetadata,
  WorkspaceQuota,
  WorkspaceRecord,
  WorkspaceTombstone,
} from './WorkspaceTypes';
import { WorkspaceCorruptedError, WorkspaceError } from './WorkspaceTypes';

export const DEFAULT_WORKSPACE_QUOTA: WorkspaceQuota = {
  maxBytes: 52_428_800, // 50 MB
  maxFiles: 500,
  maxFileSizeBytes: 5_242_880, // 5 MB
  maxSnapshots: 20,
  maxSnapshotBytes: 104_857_600, // 100 MB
};

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;

export interface WorkspaceLifecycleAuditReader {
  list(workspaceId: string, limit?: number): WorkspaceAuditEntry[];
}

export interface WorkspaceLifecycleFileOps {
  writeFileSync: typeof writeFileSync;
  renameSync: typeof renameSync;
  copyFileSync: typeof copyFileSync;
  unlinkSync: typeof unlinkSync;
  readFileSync: typeof readFileSync;
  existsSync: typeof existsSync;
  mkdirSync: typeof mkdirSync;
}

export interface WorkspaceLifecycleOptions {
  auditLogger?: WorkspaceLifecycleAuditReader;
  fileOps?: Partial<WorkspaceLifecycleFileOps>;
}

interface ParsedRecordFile {
  exists: boolean;
  record: WorkspaceRecord | null;
  corrupted: boolean;
}

/**
 * Tombstone & Backup Recovery Matrix (`primary` = `<id>.json`, `backup` = `<id>.json.bak`):
 *
 * 1. primary: missing     | backup: missing            => null (workspace does not exist)
 * 2. primary: active      | backup: missing / active   => active (normal operation)
 * 3. primary: active      | backup: deleted tombstone  => tombstone (crash between step 1 & step 2 of delete; heals primary forward, NEVER returns active)
 * 4. primary: deleted     | backup: deleted tombstone  => tombstone (normal deleted state)
 * 5. primary: deleted     | backup: missing/active/bad => tombstone (heals backup to tombstone; NEVER exposes backup collaborators)
 * 6. primary: missing/bad | backup: deleted tombstone  => tombstone (heals primary via saveTombstone; NEVER calls saveMetadata)
 * 7. primary: missing/bad | backup: active (+ delete audit evidence) => throws WorkspaceCorruptedError (blocks resurrection)
 * 8. primary: missing/bad | backup: active (no delete evidence)      => restores active from backup via saveMetadata
 * 9. primary: missing/bad | backup: corrupt            => throws WorkspaceCorruptedError
 */
export class WorkspaceLifecycle {
  private readonly storage: IWorkspaceStorageProvider;
  private readonly metaDir: string;
  private readonly auditLogger?: WorkspaceLifecycleAuditReader;
  private readonly fs: WorkspaceLifecycleFileOps;

  constructor(
    storage: IWorkspaceStorageProvider,
    metaDir: string,
    options: WorkspaceLifecycleOptions = {}
  ) {
    this.storage = storage;
    this.metaDir = path.resolve(metaDir);
    this.auditLogger = options.auditLogger;
    this.fs = {
      writeFileSync,
      renameSync,
      copyFileSync,
      unlinkSync,
      readFileSync,
      existsSync,
      mkdirSync,
      ...options.fileOps,
    };
    if (!this.fs.existsSync(this.metaDir)) {
      this.fs.mkdirSync(this.metaDir, { recursive: true });
    }
  }

  private getMetaFilePath(workspaceId: string): string {
    if (!workspaceId || !SAFE_ID_REGEX.test(workspaceId)) {
      throw new WorkspaceError('Invalid workspace identifier.', 400, 'INVALID_WORKSPACE_ID');
    }
    return path.join(this.metaDir, `${workspaceId}.json`);
  }

  generateWorkspaceId(): string {
    return `ws_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
  }

  computeConfirmationNameHash(workspaceId: string, name: string): string {
    return createHash('sha256').update(`${workspaceId}:${name}`, 'utf8').digest('hex');
  }

  createTombstone(metadata: WorkspaceMetadata, deletedBy: string): WorkspaceTombstone {
    return {
      id: metadata.id,
      ownerId: metadata.ownerId,
      confirmationNameHash: this.computeConfirmationNameHash(metadata.id, metadata.name),
      status: 'deleted',
      deletedAt: Date.now(),
      deletedBy,
      version: metadata.version + 1,
    };
  }

  verifyTombstoneConfirmation(
    tombstone: WorkspaceTombstone,
    confirmationName?: string
  ): boolean {
    if (typeof confirmationName !== 'string' || !SHA256_HEX_REGEX.test(tombstone.confirmationNameHash)) {
      return false;
    }
    const expected = Buffer.from(tombstone.confirmationNameHash, 'hex');
    const candidate = Buffer.from(
      this.computeConfirmationNameHash(tombstone.id, confirmationName),
      'hex'
    );
    if (expected.length !== candidate.length) {
      return false;
    }
    return timingSafeEqual(expected, candidate);
  }

  private isValidTombstone(obj: unknown): obj is WorkspaceTombstone {
    if (!obj || typeof obj !== 'object') return false;
    const rec = obj as Record<string, unknown>;
    return (
      rec.status === 'deleted' &&
      typeof rec.id === 'string' &&
      SAFE_ID_REGEX.test(rec.id) &&
      typeof rec.ownerId === 'string' &&
      SAFE_ID_REGEX.test(rec.ownerId) &&
      typeof rec.confirmationNameHash === 'string' &&
      SHA256_HEX_REGEX.test(rec.confirmationNameHash) &&
      typeof rec.deletedAt === 'number' &&
      Number.isFinite(rec.deletedAt) &&
      typeof rec.deletedBy === 'string' &&
      SAFE_ID_REGEX.test(rec.deletedBy) &&
      typeof rec.version === 'number' &&
      Number.isFinite(rec.version)
    );
  }

  private isValidActiveMetadata(obj: unknown): obj is WorkspaceMetadata {
    if (!obj || typeof obj !== 'object') return false;
    const rec = obj as Record<string, unknown>;
    return (
      (rec.status === 'active' || rec.status === 'archived') &&
      typeof rec.id === 'string' &&
      SAFE_ID_REGEX.test(rec.id) &&
      typeof rec.ownerId === 'string' &&
      SAFE_ID_REGEX.test(rec.ownerId) &&
      typeof rec.name === 'string' &&
      typeof rec.collaborators === 'object' &&
      rec.collaborators !== null
    );
  }

  private parseRecordFile(filePath: string): ParsedRecordFile {
    if (!this.fs.existsSync(filePath)) {
      return { exists: false, record: null, corrupted: false };
    }
    try {
      const content = this.fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(content) as unknown;
      if (this.isValidTombstone(parsed)) {
        return { exists: true, record: parsed, corrupted: false };
      }
      if (this.isValidActiveMetadata(parsed)) {
        return { exists: true, record: parsed, corrupted: false };
      }
      return { exists: true, record: null, corrupted: true };
    } catch {
      return { exists: true, record: null, corrupted: true };
    }
  }

  private hasAuditDeletionEvidence(workspaceId: string): boolean {
    if (!this.auditLogger) {
      return false;
    }
    try {
      const entries = this.auditLogger.list(workspaceId, 200);
      let maxLifecycleTs = -1;
      let latestAction: 'workspace.create' | 'workspace.delete' | null = null;
      for (const entry of entries) {
        if (entry.action !== 'workspace.create' && entry.action !== 'workspace.delete') {
          continue;
        }
        if (entry.timestamp > maxLifecycleTs) {
          maxLifecycleTs = entry.timestamp;
          latestAction = entry.action;
        } else if (entry.timestamp === maxLifecycleTs) {
          // Within equal millisecond timestamps, stable descending sort keeps chronological order
          latestAction = entry.action;
        }
      }
      return latestAction === 'workspace.delete';
    } catch {
      return false;
    }
  }

  async provisionWorkspace(
    ownerId: string,
    options: WorkspaceCreateOptions,
    customId?: string
  ): Promise<WorkspaceMetadata> {
    const workspaceId = customId || this.generateWorkspaceId();
    if (!SAFE_ID_REGEX.test(workspaceId)) {
      throw new WorkspaceError('Invalid custom workspaceId format.', 400, 'INVALID_WORKSPACE_ID');
    }

    const existing = this.loadMetadata(workspaceId);
    if (existing && existing.status !== 'deleted') {
      throw new WorkspaceError(`Workspace "${workspaceId}" already exists.`, 409, 'WORKSPACE_EXISTS');
    }

    await this.storage.initWorkspace(workspaceId);

    // Clear prior deleted tombstone & backup before saving the new lifecycle metadata
    // so saveMetadata() never rotates the previous lifecycle's tombstone into .bak.
    if (existing?.status === 'deleted') {
      this.deleteMetadata(workspaceId);
    }

    const now = Date.now();
    const quota: WorkspaceQuota = {
      maxBytes: options.quota?.maxBytes ?? DEFAULT_WORKSPACE_QUOTA.maxBytes,
      maxFiles: options.quota?.maxFiles ?? DEFAULT_WORKSPACE_QUOTA.maxFiles,
      maxFileSizeBytes:
        options.quota?.maxFileSizeBytes ?? DEFAULT_WORKSPACE_QUOTA.maxFileSizeBytes,
      maxSnapshots: options.quota?.maxSnapshots ?? DEFAULT_WORKSPACE_QUOTA.maxSnapshots,
      maxSnapshotBytes:
        options.quota?.maxSnapshotBytes ?? DEFAULT_WORKSPACE_QUOTA.maxSnapshotBytes,
    };

    const metadata: WorkspaceMetadata = {
      id: workspaceId,
      name: options.name.trim(),
      description: options.description?.trim() ?? '',
      framework: options.framework ?? 'react-vite',
      ownerId,
      collaborators: {},
      status: 'active',
      quota,
      createdAt: now,
      updatedAt: now,
      lastAccessedAt: now,
      currentBranch: 'main',
      version: 1,
    };

    this.saveMetadata(metadata);

    try {
      if (options.template !== 'empty') {
        await this.populateStarterFiles(workspaceId, metadata.framework, quota);
      }
    } catch (err) {
      // Fail-safe cleanup: avoid orphan half-provisioned workspaces
      await this.storage.purgeWorkspace(workspaceId).catch(() => undefined);
      this.deleteMetadata(workspaceId);
      throw err;
    }

    return metadata;
  }

  saveMetadata(metadata: WorkspaceMetadata): void {
    if ((metadata as { status?: string }).status === 'deleted') {
      throw new WorkspaceError(
        'saveMetadata() cannot persist tombstones; use saveTombstone() instead.',
        500,
        'INVALID_METADATA_OPERATION'
      );
    }

    const metaFile = this.getMetaFilePath(metadata.id);
    const backupFile = `${metaFile}.bak`;
    const tempFile = `${metaFile}.tmp-${Date.now()}-${randomBytes(4).toString('hex')}`;

    const json = JSON.stringify(metadata, null, 2);
    try {
      if (this.fs.existsSync(metaFile)) {
        this.fs.copyFileSync(metaFile, backupFile);
      }
      this.fs.writeFileSync(tempFile, json, 'utf8');
      this.fs.renameSync(tempFile, metaFile);
    } catch (err) {
      if (this.fs.existsSync(tempFile)) {
        try {
          this.fs.unlinkSync(tempFile);
        } catch {
          // ignore
        }
      }
      throw new WorkspaceError(
        `Failed to persist workspace metadata: ${err instanceof Error ? err.message : String(err)}`,
        500,
        'METADATA_PERSISTENCE_FAILED'
      );
    }
  }

  /**
   * Atomically persists a minimal tombstone using backup-first ordering:
   * 1. Replace `<id>.json.bak` via temp file + atomic renameSync (eliminates old active backup).
   * 2. Replace `<id>.json` via temp file + atomic renameSync.
   *
   * Because backup is replaced first, even a process crash between step 1 and step 2 leaves
   * a tombstone in `.bak`, which `loadMetadata()` treats as authoritative over `active` primary.
   */
  saveTombstone(tombstone: WorkspaceTombstone): void {
    if (!this.isValidTombstone(tombstone)) {
      throw new WorkspaceError('Invalid workspace tombstone payload.', 400, 'INVALID_TOMBSTONE');
    }

    const metaFile = this.getMetaFilePath(tombstone.id);
    const backupFile = `${metaFile}.bak`;
    const minimalTombstone: WorkspaceTombstone = {
      id: tombstone.id,
      ownerId: tombstone.ownerId,
      confirmationNameHash: tombstone.confirmationNameHash,
      status: 'deleted',
      deletedAt: tombstone.deletedAt,
      deletedBy: tombstone.deletedBy,
      version: tombstone.version,
    };

    const json = JSON.stringify(minimalTombstone, null, 2);
    const suffix = `${Date.now()}-${randomBytes(4).toString('hex')}`;
    const tmpBackup = `${backupFile}.tmp-${suffix}`;
    const tmpPrimary = `${metaFile}.tmp-${suffix}`;

    try {
      // Step 1: Atomically replace old backup with tombstone first
      this.fs.writeFileSync(tmpBackup, json, 'utf8');
      this.fs.renameSync(tmpBackup, backupFile);

      // Step 2: Atomically replace primary metadata with tombstone second
      this.fs.writeFileSync(tmpPrimary, json, 'utf8');
      this.fs.renameSync(tmpPrimary, metaFile);
    } catch (err) {
      for (const tmp of [tmpBackup, tmpPrimary]) {
        if (this.fs.existsSync(tmp)) {
          try {
            this.fs.unlinkSync(tmp);
          } catch {
            // ignore temp cleanup failure
          }
        }
      }
      throw new WorkspaceError(
        `Failed to persist workspace tombstone safely: ${err instanceof Error ? err.message : String(err)}`,
        500,
        'TOMBSTONE_PERSISTENCE_FAILED'
      );
    }
  }

  loadMetadata(workspaceId: string): WorkspaceRecord | null {
    const metaFile = this.getMetaFilePath(workspaceId);
    const backupFile = `${metaFile}.bak`;

    const primary = this.parseRecordFile(metaFile);
    const backup = this.parseRecordFile(backupFile);

    // Row 4 & 5: Primary is deleted tombstone -> never resurrect, heal stale/active/corrupt backup
    if (primary.record && primary.record.status === 'deleted') {
      if (!backup.record || backup.record.status !== 'deleted') {
        try {
          this.saveTombstone(primary.record);
        } catch {
          // Even if backup repair fails (e.g. read-only FS), never expose backup or return active
        }
      }
      return primary.record;
    }

    // Row 2 & 3: Primary is active/archived
    if (primary.record) {
      // Row 3: Crash occurred between step 1 (.bak tombstone) and step 2 (.json tombstone)
      if (backup.record && backup.record.status === 'deleted') {
        try {
          this.saveTombstone(backup.record);
        } catch {
          // Never return active state once tombstone exists in backup
        }
        return backup.record;
      }
      return primary.record;
    }

    // Primary is missing or corrupted -> inspect backup under anti-resurrection guards
    if (backup.record) {
      // Row 6: Backup is tombstone -> restore tombstone cleanly without calling saveMetadata()
      if (backup.record.status === 'deleted') {
        try {
          this.saveTombstone(backup.record);
        } catch {
          // Even if repair write fails, return deleted tombstone and never active
        }
        return backup.record;
      }

      // Row 7: Backup is active, but audit log proves this workspace was deleted
      if (this.hasAuditDeletionEvidence(workspaceId)) {
        throw new WorkspaceCorruptedError(
          `Workspace "${workspaceId}" metadata integrity conflict: active backup cannot override deletion audit evidence.`
        );
      }

      // Row 8: Legitimate active backup recovery
      this.saveMetadata(backup.record);
      return backup.record;
    }

    // Row 9: Primary corrupted or backup corrupted
    if (primary.corrupted || backup.corrupted) {
      throw new WorkspaceCorruptedError(`Workspace metadata for "${workspaceId}" is unreadable.`);
    }

    // Row 1: Both missing
    return null;
  }

  async recoverWorkspace(
    workspaceId: string
  ): Promise<{ recovered: boolean; source: 'backup' | 'storage-rebuild' | 'healthy' }> {
    const metaFile = this.getMetaFilePath(workspaceId);
    const backupFile = `${metaFile}.bak`;

    const primary = this.parseRecordFile(metaFile);
    const backup = this.parseRecordFile(backupFile);

    if (primary.record && primary.record.status === 'deleted') {
      if (!backup.record || backup.record.status !== 'deleted') {
        this.saveTombstone(primary.record);
        return { recovered: true, source: 'backup' };
      }
      return { recovered: false, source: 'healthy' };
    }

    if (primary.record && backup.record?.status === 'deleted') {
      this.saveTombstone(backup.record);
      return { recovered: true, source: 'backup' };
    }

    if (primary.record) {
      return { recovered: false, source: 'healthy' };
    }

    if (backup.record) {
      if (backup.record.status === 'deleted') {
        this.saveTombstone(backup.record);
        return { recovered: true, source: 'backup' };
      }
      if (this.hasAuditDeletionEvidence(workspaceId)) {
        throw new WorkspaceCorruptedError(
          `Cannot recover workspace "${workspaceId}": deletion audit evidence blocks active backup restoration.`
        );
      }
      this.saveMetadata(backup.record);
      return { recovered: true, source: 'backup' };
    }

    throw new WorkspaceCorruptedError(`Cannot recover workspace "${workspaceId}": no valid backup found.`);
  }

  deleteMetadata(workspaceId: string): void {
    const metaFile = this.getMetaFilePath(workspaceId);
    const backupFile = `${metaFile}.bak`;
    if (this.fs.existsSync(metaFile)) {
      try {
        this.fs.unlinkSync(metaFile);
      } catch {
        // ignore
      }
    }
    if (this.fs.existsSync(backupFile)) {
      try {
        this.fs.unlinkSync(backupFile);
      } catch {
        // ignore
      }
    }
  }

  private async populateStarterFiles(
    workspaceId: string,
    framework: WorkspaceMetadata['framework'],
    quota: WorkspaceQuota
  ): Promise<void> {
    switch (framework) {
      case 'react-vite':
        await this.storage.write(
          workspaceId,
          'package.json',
          JSON.stringify(
            {
              name: 'vite-react-app',
              private: true,
              version: '0.0.0',
              type: 'module',
              scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
              dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' },
              devDependencies: { '@vitejs/plugin-react': '^4.3.0', vite: '^6.0.0' },
            },
            null,
            2
          ),
          quota
        );
        await this.storage.write(
          workspaceId,
          'src/App.tsx',
          `import React, { useState } from 'react';\n\nexport default function App() {\n  const [count, setCount] = useState(0);\n  return (\n    <main style={{ padding: '2rem', fontFamily: 'sans-serif' }}>\n      <h1>CODE IDE Cloud Workspace</h1>\n      <p>Edit <code>src/App.tsx</code> to start building.</p>\n      <button onClick={() => setCount((c) => c + 1)}>Count: {count}</button>\n    </main>\n  );\n}\n`,
          quota
        );
        await this.storage.write(
          workspaceId,
          'index.html',
          `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <title>CODE IDE App</title>\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/src/main.tsx"></script>\n  </body>\n</html>\n`,
          quota
        );
        await this.storage.write(
          workspaceId,
          'README.md',
          `# Cloud Workspace\n\nCreated with CODE IDE Cloud Workspace Engine.\n`,
          quota
        );
        break;

      case 'nextjs':
        await this.storage.write(
          workspaceId,
          'package.json',
          JSON.stringify(
            {
              name: 'nextjs-app',
              private: true,
              scripts: { dev: 'next dev', build: 'next build', start: 'next start' },
              dependencies: { next: '^15.0.0', react: '^19.0.0', 'react-dom': '^19.0.0' },
            },
            null,
            2
          ),
          quota
        );
        await this.storage.write(
          workspaceId,
          'app/page.tsx',
          `export default function Page() {\n  return (\n    <main className="p-8">\n      <h1 className="text-2xl font-bold">Hello from Next.js Cloud Workspace</h1>\n    </main>\n  );\n}\n`,
          quota
        );
        await this.storage.write(
          workspaceId,
          'README.md',
          `# Next.js Cloud Workspace\n\nPowered by CODE IDE.\n`,
          quota
        );
        break;

      default:
        await this.storage.write(
          workspaceId,
          'index.js',
          `console.log("Hello from CODE IDE Cloud Workspace!");\n`,
          quota
        );
        await this.storage.write(
          workspaceId,
          'README.md',
          `# Cloud Workspace\n\nReady for development.\n`,
          quota
        );
        break;
    }
  }
}
