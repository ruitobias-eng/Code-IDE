import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import path from 'node:path';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { WorkspaceManager } from '@/services/workspace/WorkspaceManager';
import {
  WorkspaceAccessDeniedError,
  WorkspaceCorruptedError,
  WorkspaceError,
  WorkspaceNotFoundError,
} from '@/services/workspace/WorkspaceTypes';

const TEST_ROOT = path.join(process.cwd(), '.test-workspace-tombstone');

const ALLOWED_TOMBSTONE_KEYS = [
  'confirmationNameHash',
  'deletedAt',
  'deletedBy',
  'id',
  'ownerId',
  'status',
  'version',
];

const FORBIDDEN_FIELDS = [
  'name',
  'description',
  'framework',
  'quota',
  'createdAt',
  'updatedAt',
  'lastAccessedAt',
  'currentBranch',
  'tags',
  'collaborators',
];

describe('Phase 1.6.4.1 — Safe Tombstone & Anti-Resurrection Recovery', () => {
  let manager: WorkspaceManager;

  beforeEach(() => {
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true, force: true });
    }
    mkdirSync(TEST_ROOT, { recursive: true });
    manager = new WorkspaceManager(TEST_ROOT);
  });

  afterEach(() => {
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true, force: true });
    }
  });

  async function seedRichWorkspace(customId?: string) {
    const ws = await manager.createWorkspace(
      'alice',
      {
        name: 'Top Secret Vault',
        description: 'Confidential roadmap and customer secrets',
        framework: 'nextjs',
        template: 'empty',
        quota: { maxBytes: 123_456, maxFiles: 42, maxFileSizeBytes: 10_000 },
      },
      customId
    );
    await manager.addCollaborator('alice', ws.id, 'bob', 'editor', 'bob.secret@example.com');
    await manager.addCollaborator('alice', ws.id, 'carol', 'viewer', 'carol.pii@example.com');
    await manager.writeFile('alice', ws.id, 'src/secret.ts', 'export const API_SECRET = "hidden";\n');
    // Trigger another saveMetadata so .bak exists with active state + collaborators
    await manager.openWorkspace('alice', ws.id);
    return ws;
  }

  it('1 & 2 & 3. writes a minimal tombstone to both .json and .bak with zero workspace metadata or collaborator PII', async () => {
    const ws = await seedRichWorkspace();
    const primaryPath = path.join(manager.metaDir, `${ws.id}.json`);
    const backupPath = `${primaryPath}.bak`;

    // Pre-delete: confirm .json and .bak both contain active status + collaborator PII
    expect(readFileSync(primaryPath, 'utf8')).toContain('bob.secret@example.com');
    expect(readFileSync(backupPath, 'utf8')).toContain('carol.pii@example.com');

    await manager.deleteWorkspace('alice', ws.id, 'Top Secret Vault');

    expect(existsSync(primaryPath)).toBe(true);
    expect(existsSync(backupPath)).toBe(true);

    const primaryRaw = readFileSync(primaryPath, 'utf8');
    const backupRaw = readFileSync(backupPath, 'utf8');
    const primaryParsed = JSON.parse(primaryRaw) as Record<string, unknown>;
    const backupParsed = JSON.parse(backupRaw) as Record<string, unknown>;

    // 1. Only exact allowed tombstone fields exist
    expect(Object.keys(primaryParsed).sort()).toEqual(ALLOWED_TOMBSTONE_KEYS);
    expect(Object.keys(backupParsed).sort()).toEqual(ALLOWED_TOMBSTONE_KEYS);

    for (const forbidden of FORBIDDEN_FIELDS) {
      expect(primaryParsed).not.toHaveProperty(forbidden);
      expect(backupParsed).not.toHaveProperty(forbidden);
    }

    expect(primaryParsed.id).toBe(ws.id);
    expect(primaryParsed.ownerId).toBe('alice');
    expect(primaryParsed.status).toBe('deleted');
    expect(primaryParsed.deletedBy).toBe('alice');
    expect(typeof primaryParsed.deletedAt).toBe('number');
    expect(typeof primaryParsed.confirmationNameHash).toBe('string');
    expect((primaryParsed.confirmationNameHash as string).length).toBe(64);

    // 2 & 3. Zero collaborator emails, description, or active status remain on disk
    for (const raw of [primaryRaw, backupRaw]) {
      expect(raw).not.toContain('bob.secret@example.com');
      expect(raw).not.toContain('carol.pii@example.com');
      expect(raw).not.toContain('Top Secret Vault');
      expect(raw).not.toContain('Confidential roadmap');
      expect(raw).not.toContain('"active"');
      expect(raw).not.toContain('"collaborators"');
    }
  });

  it('4 & 5. does not resurrect active workspace when primary .json is corrupted or deleted after deletion, and persists deleted state across restarts', async () => {
    const ws = await seedRichWorkspace();
    const primaryPath = path.join(manager.metaDir, `${ws.id}.json`);

    await manager.deleteWorkspace('alice', ws.id, 'Top Secret Vault');

    // Scenario A: Corrupt primary metadata file on disk
    writeFileSync(primaryPath, '{CORRUPT_TOMBSTONE!!!', 'utf8');
    const restartedAfterCorrupt = new WorkspaceManager(TEST_ROOT);
    const loadedAfterCorrupt = restartedAfterCorrupt.lifecycle.loadMetadata(ws.id);
    expect(loadedAfterCorrupt?.status).toBe('deleted');
    expect(await restartedAfterCorrupt.listWorkspaces('alice', { includeArchived: true })).toEqual([]);
    await expect(restartedAfterCorrupt.getWorkspace('alice', ws.id)).rejects.toThrowError(
      WorkspaceNotFoundError
    );

    // Scenario B: Delete primary metadata file completely
    unlinkSync(primaryPath);
    const restartedAfterMissing = new WorkspaceManager(TEST_ROOT);
    const loadedAfterMissing = restartedAfterMissing.lifecycle.loadMetadata(ws.id);
    expect(loadedAfterMissing?.status).toBe('deleted');
    expect(existsSync(primaryPath)).toBe(true);
    expect(readFileSync(primaryPath, 'utf8')).not.toContain('bob.secret@example.com');

    // Scenario C: External tampering plants an old active .bak while audit log records deletion
    unlinkSync(primaryPath);
    writeFileSync(
      `${primaryPath}.bak`,
      JSON.stringify({
        id: ws.id,
        name: 'Top Secret Vault',
        ownerId: 'alice',
        collaborators: { bob: { userId: 'bob', role: 'editor', addedAt: 1 } },
        status: 'active',
        createdAt: 1,
        updatedAt: 1,
        lastAccessedAt: 1,
        version: 1,
      }),
      'utf8'
    );
    const restartedTampered = new WorkspaceManager(TEST_ROOT);
    expect(() => restartedTampered.lifecycle.loadMetadata(ws.id)).toThrowError(
      WorkspaceCorruptedError
    );
    await expect(restartedTampered.getWorkspace('alice', ws.id)).rejects.toThrowError(
      WorkspaceCorruptedError
    );
  });

  it('6 & 7. keeps second owner delete idempotent via confirmation hash and blocks unauthorized access to tombstone and audit', async () => {
    const ws = await seedRichWorkspace();
    await manager.deleteWorkspace('alice', ws.id, 'Top Secret Vault');

    // Wrong confirmation on repeat delete throws CONFIRMATION_MISMATCH without leaking workspace name
    try {
      await manager.deleteWorkspace('alice', ws.id, 'Wrong Vault Name');
      expect.unreachable('Should have rejected wrong confirmation name');
    } catch (err) {
      expect(err).toBeInstanceOf(WorkspaceError);
      expect((err as WorkspaceError).code).toBe('CONFIRMATION_MISMATCH');
      expect((err as Error).message).not.toContain('Top Secret Vault');
    }

    // Matching confirmation stays idempotent cleanly
    await expect(
      manager.deleteWorkspace('alice', ws.id, 'Top Secret Vault')
    ).resolves.toBeUndefined();

    // Former collaborators & outsiders cannot access tombstone or audit logs
    await expect(
      manager.deleteWorkspace('bob', ws.id, 'Top Secret Vault')
    ).rejects.toThrowError(WorkspaceAccessDeniedError);
    await expect(
      manager.deleteWorkspace('carol', ws.id, 'Top Secret Vault')
    ).rejects.toThrowError(WorkspaceAccessDeniedError);
    await expect(
      manager.deleteWorkspace('outsider', ws.id, 'Top Secret Vault')
    ).rejects.toThrowError(WorkspaceAccessDeniedError);

    expect(() => manager.getAuditLogs('bob', ws.id)).toThrowError(WorkspaceAccessDeniedError);
    expect(() => manager.getAuditLogs('carol', ws.id)).toThrowError(WorkspaceAccessDeniedError);
    expect(() => manager.getAuditLogs('outsider', ws.id)).toThrowError(WorkspaceAccessDeniedError);

    // Owner still retains audit log access post-deletion
    const ownerAudit = manager.getAuditLogs('alice', ws.id);
    expect(ownerAudit.some((e) => e.action === 'workspace.delete')).toBe(true);
  });

  it('8. prevents resurrection if a crash occurs after updating .bak tombstone and before updating primary .json', async () => {
    const ws = await seedRichWorkspace();
    const primaryPath = path.join(manager.metaDir, `${ws.id}.json`);
    const backupPath = `${primaryPath}.bak`;

    // Inject a deterministic failure ONLY on step 2 (renaming tmp -> primary .json),
    // after step 1 (renaming tmp -> .bak) has succeeded on the real filesystem.
    const crashManager = new WorkspaceManager(TEST_ROOT, undefined, {
      lifecycleFileOps: {
        renameSync: (oldPath, newPath) => {
          if (String(newPath) === primaryPath) {
            throw new Error('Simulated SIGKILL between backup tombstone and primary rename');
          }
          return renameSync(oldPath, newPath);
        },
      },
    });

    await expect(
      crashManager.deleteWorkspace('alice', ws.id, 'Top Secret Vault')
    ).rejects.toThrowError(WorkspaceError);

    // Physical state right after crash: .bak is tombstone, .json is still old active
    expect(JSON.parse(readFileSync(backupPath, 'utf8')).status).toBe('deleted');
    expect(JSON.parse(readFileSync(primaryPath, 'utf8')).status).toBe('active');

    // Fresh WorkspaceManager MUST treat workspace as deleted and heal primary forward — NEVER active
    const recoveredManager = new WorkspaceManager(TEST_ROOT);
    const loaded = recoveredManager.lifecycle.loadMetadata(ws.id);
    expect(loaded?.status).toBe('deleted');
    expect(await recoveredManager.listWorkspaces('alice', { includeArchived: true })).toEqual([]);
    await expect(recoveredManager.getWorkspace('alice', ws.id)).rejects.toThrowError(
      WorkspaceNotFoundError
    );

    // Primary .json is now healed to minimal tombstone too
    const healedPrimary = JSON.parse(readFileSync(primaryPath, 'utf8')) as Record<string, unknown>;
    expect(healedPrimary.status).toBe('deleted');
    expect(Object.keys(healedPrimary).sort()).toEqual(ALLOWED_TOMBSTONE_KEYS);
  });

  it('9. fails explicitly on tombstone filesystem write failure and never reports false deletion', async () => {
    const ws = await seedRichWorkspace();

    const failingManager = new WorkspaceManager(TEST_ROOT, undefined, {
      lifecycleFileOps: {
        writeFileSync: (filePath, data, opts) => {
          if (String(filePath).includes('.bak.tmp-')) {
            throw new Error('ENOSPC: simulated disk full during tombstone write');
          }
          return writeFileSync(filePath, data, opts);
        },
      },
    });

    await expect(
      failingManager.deleteWorkspace('alice', ws.id, 'Top Secret Vault')
    ).rejects.toThrowError(/Failed to persist workspace tombstone safely/);

    // Workspace MUST remain active and readable; no false workspace.delete audit event recorded
    const stillAlive = await manager.getWorkspace('alice', ws.id);
    expect(stillAlive.status).toBe('active');
    const file = await manager.readFile('alice', ws.id, 'src/secret.ts');
    expect(file.content).toContain('API_SECRET');
    expect(manager.getAuditLogs('alice', ws.id).some((e) => e.action === 'workspace.delete')).toBe(
      false
    );
  });

  it('10. blocks all file/physical root access after delete and prevents old file recovery when re-provisioning the same ID', async () => {
    const ws = await seedRichWorkspace('ws_reusable_id');
    await manager.createSnapshot('alice', ws.id, 'snap-before-delete');

    await manager.deleteWorkspace('alice', ws.id, 'Top Secret Vault');

    expect(() => manager.getPhysicalRoot('alice', ws.id)).toThrowError(WorkspaceNotFoundError);
    await expect(manager.readFile('alice', ws.id, 'src/secret.ts')).rejects.toThrowError(
      WorkspaceNotFoundError
    );
    await expect(
      manager.writeFile('alice', ws.id, 'new.ts', 'blocked')
    ).rejects.toThrowError(WorkspaceNotFoundError);
    await expect(manager.listFiles('alice', ws.id)).rejects.toThrowError(WorkspaceNotFoundError);

    // Re-provisioning with the same custom ID creates a clean workspace with NO old files or snapshots
    const recreated = await manager.createWorkspace(
      'alice',
      { name: 'Brand New Vault', template: 'empty' },
      'ws_reusable_id'
    );
    expect(recreated.id).toBe('ws_reusable_id');
    expect(recreated.status).toBe('active');

    const files = await manager.listFiles('alice', recreated.id);
    expect(files).toEqual([]);
    await expect(manager.readFile('alice', recreated.id, 'src/secret.ts')).rejects.toThrowError(
      WorkspaceError
    );
    const snapshots = await manager.listSnapshots('alice', recreated.id);
    expect(snapshots).toEqual([]);
  });
});
