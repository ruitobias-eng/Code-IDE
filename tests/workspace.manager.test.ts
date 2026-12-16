import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import path from 'node:path';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { WorkspaceManager } from '@/services/workspace/WorkspaceManager';
import {
  WorkspaceAccessDeniedError,
  WorkspaceCorruptedError,
  WorkspaceError,
  WorkspaceLockedError,
  WorkspaceNotFoundError,
} from '@/services/workspace/WorkspaceTypes';

const TEST_ROOT = path.join(process.cwd(), '.test-workspace-manager');

describe('WorkspaceManager, Lifecycle, Locking & Audit', () => {
  let manager: WorkspaceManager;

  beforeEach(() => {
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true, force: true });
    }
    mkdirSync(TEST_ROOT, { recursive: true });
    manager = new WorkspaceManager(TEST_ROOT);
  });

  afterEach(() => {
    vi.useRealTimers();
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true, force: true });
    }
  });

  it('provisions a workspace, logs audit events, and survives manager restarts', async () => {
    const ws = await manager.createWorkspace('alice', {
      name: 'Persistent App',
      framework: 'nextjs',
      description: 'Next-gen IDE',
    });

    await manager.writeFile('alice', ws.id, 'app/api/hello.ts', 'export const msg = "ok";\n');

    // Simulate process restart with new WorkspaceManager instance
    const freshManager = new WorkspaceManager(TEST_ROOT);
    const restored = await freshManager.getWorkspace('alice', ws.id);

    expect(restored.name).toBe('Persistent App');
    expect(restored.ownerId).toBe('alice');

    const file = await freshManager.readFile('alice', ws.id, 'app/api/hello.ts');
    expect(file.content).toBe('export const msg = "ok";\n');

    const logs = freshManager.getAuditLogs('alice', ws.id);
    expect(logs.some((l) => l.action === 'workspace.create')).toBe(true);
  });

  it('recovers automatically from corrupted primary metadata using .bak backup', async () => {
    const ws = await manager.createWorkspace('alice', { name: 'Resilient App', template: 'empty' });
    // Rename updates primary .json; subsequent openWorkspace rotates 'Resilient App v2' into .bak
    await manager.renameWorkspace('alice', ws.id, 'Resilient App v2');
    await manager.openWorkspace('alice', ws.id);

    // Corrupt primary metadata file
    const primaryMeta = path.join(manager.metaDir, `${ws.id}.json`);
    writeFileSync(primaryMeta, '{CORRUPT_JSON!!!', 'utf8');

    const freshManager = new WorkspaceManager(TEST_ROOT);
    const recovered = await freshManager.getWorkspace('alice', ws.id);
    expect(recovered.name).toBe('Resilient App v2');

    // If both primary and backup are corrupted, throws WorkspaceCorruptedError
    writeFileSync(primaryMeta, '{CORRUPT', 'utf8');
    writeFileSync(`${primaryMeta}.bak`, '{ALSO_CORRUPT', 'utf8');
    await expect(freshManager.getWorkspace('alice', ws.id)).rejects.toThrowError(
      WorkspaceCorruptedError
    );
  });

  it('handles rename, idempotent archive/unarchive, and clean close', async () => {
    const ws = await manager.createWorkspace('alice', { name: 'Old Name', template: 'empty' });

    const renamed = await manager.renameWorkspace('alice', ws.id, 'New Name');
    expect(renamed.name).toBe('New Name');

    const archived = await manager.archiveWorkspace('alice', ws.id);
    expect(archived.status).toBe('archived');
    // Idempotent archive
    const archivedAgain = await manager.archiveWorkspace('alice', ws.id);
    expect(archivedAgain.status).toBe('archived');

    await expect(
      manager.writeFile('alice', ws.id, 'test.txt', 'blocked')
    ).rejects.toThrowError(WorkspaceError);

    const unarchived = await manager.unarchiveWorkspace('alice', ws.id);
    expect(unarchived.status).toBe('active');

    await manager.writeFile('alice', ws.id, 'test.txt', 'allowed');
    await manager.renameFile('alice', ws.id, 'test.txt', 'renamed.txt');
    const read = await manager.readFile('alice', ws.id, 'renamed.txt');
    expect(read.content).toBe('allowed');
  });

  it('requires exact name confirmation for deletion, is idempotent on repeat delete, and preserves owner audit trail', async () => {
    const ws = await manager.createWorkspace('alice', { name: 'Mission Critical' });
    await manager.addCollaborator('alice', ws.id, 'bob', 'editor');

    await expect(
      manager.deleteWorkspace('alice', ws.id, 'wrong-name')
    ).rejects.toThrowError(WorkspaceError);

    await manager.deleteWorkspace('alice', ws.id, 'Mission Critical');

    // Idempotent second call by owner succeeds cleanly
    await expect(
      manager.deleteWorkspace('alice', ws.id, 'Mission Critical')
    ).resolves.toBeUndefined();

    // Non-owner gets 403 without leaking workspace name
    await expect(
      manager.deleteWorkspace('bob', ws.id, 'Mission Critical')
    ).rejects.toThrowError(WorkspaceAccessDeniedError);

    // Normal workspace operations treat deleted workspace as not found
    await expect(manager.getWorkspace('alice', ws.id)).rejects.toThrowError(WorkspaceNotFoundError);
    expect(existsSync(manager.storage.getPhysicalRoot(ws.id))).toBe(false);

    // Owner retains audit log inspection (including workspace.delete event) after deletion
    const postDeleteAudit = manager.getAuditLogs('alice', ws.id);
    expect(postDeleteAudit.some((e) => e.action === 'workspace.delete')).toBe(true);
    expect(() => manager.getAuditLogs('bob', ws.id)).toThrowError(WorkspaceAccessDeniedError);
  });

  it('enforces explicit file locks with conflict prevention and clean release on close', async () => {
    const ws = await manager.createWorkspace('alice', { name: 'Locked Repo', template: 'empty' });
    await manager.addCollaborator('alice', ws.id, 'bob', 'editor');
    await manager.writeFile('alice', ws.id, 'shared.ts', 'initial');

    // Alice acquires exclusive lock on shared.ts
    const lock = manager.acquireFileLock('alice', ws.id, 'shared.ts', 30_000);
    expect(lock.lockedBy).toBe('alice');

    // Bob cannot write or delete shared.ts while Alice holds the lock
    await expect(
      manager.writeFile('bob', ws.id, 'shared.ts', 'bob overwrite')
    ).rejects.toThrowError(WorkspaceLockedError);

    await expect(
      manager.deleteFile('bob', ws.id, 'shared.ts')
    ).rejects.toThrowError(WorkspaceLockedError);

    // Alice closes workspace -> locks automatically released
    await manager.closeWorkspace('alice', ws.id);

    // Bob can now edit safely
    const res = await manager.writeFile('bob', ws.id, 'shared.ts', 'bob clean write');
    expect(res.revision).toBeDefined();
  });

  it('automatically releases expired locks by TTL when browser crashes without calling closeWorkspace', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T12:00:00Z'));

    const ws = await manager.createWorkspace('alice', { name: 'Crash Sim Repo', template: 'empty' });
    await manager.addCollaborator('alice', ws.id, 'bob', 'editor');
    await manager.writeFile('alice', ws.id, 'app.ts', 'v1');

    // Alice acquires a 10s lock and simulates browser disconnect (never calls closeWorkspace)
    const lock = manager.acquireFileLock('alice', ws.id, 'app.ts', 10_000);
    expect(lock.expiresAt).toBe(Date.now() + 10_000);

    // At +5s, lock is still valid and blocks Bob
    vi.advanceTimersByTime(5_000);
    expect(manager.getFileLock('bob', ws.id, 'app.ts')?.lockedBy).toBe('alice');
    await expect(
      manager.writeFile('bob', ws.id, 'app.ts', 'v2-blocked')
    ).rejects.toThrowError(WorkspaceLockedError);

    // Advance past 10s TTL (+6s more => +11s total) -> lock expires automatically
    vi.advanceTimersByTime(6_000);
    expect(manager.getFileLock('bob', ws.id, 'app.ts')).toBeNull();

    const writeAfterExpiry = await manager.writeFile('bob', ws.id, 'app.ts', 'v2-unlocked');
    expect(writeAfterExpiry.revision).toBeDefined();
  });

  it('enforces RBAC roles (owner-only rename/audit/delete, editor file writes, viewer read-only) and presence', async () => {
    const ws = await manager.createWorkspace('alice', { name: 'Collab Project' });
    await manager.addCollaborator('alice', ws.id, 'bob', 'editor', 'bob@example.com');
    await manager.addCollaborator('alice', ws.id, 'charlie', 'viewer', 'charlie@example.com');

    await manager.writeFile('bob', ws.id, 'docs/notes.md', '# Bob notes');
    const readByCharlie = await manager.readFile('charlie', ws.id, 'docs/notes.md');
    expect(readByCharlie.content).toBe('# Bob notes');

    // Viewer cannot write
    await expect(
      manager.writeFile('charlie', ws.id, 'docs/hack.md', 'forbidden')
    ).rejects.toThrowError(WorkspaceAccessDeniedError);

    // Editor cannot rename workspace (prevents tampering with owner delete confirmation name)
    await expect(
      manager.renameWorkspace('bob', ws.id, 'Hijacked Name')
    ).rejects.toThrowError(WorkspaceAccessDeniedError);

    // Editor and Viewer cannot inspect full audit log (owner-only policy)
    expect(() => manager.getAuditLogs('bob', ws.id)).toThrowError(WorkspaceAccessDeniedError);
    expect(() => manager.getAuditLogs('charlie', ws.id)).toThrowError(WorkspaceAccessDeniedError);
    expect(manager.getAuditLogs('alice', ws.id).length).toBeGreaterThan(0);

    // Editor cannot delete workspace
    await expect(
      manager.deleteWorkspace('bob', ws.id, 'Collab Project')
    ).rejects.toThrowError(WorkspaceAccessDeniedError);

    manager.recordHeartbeat('alice', ws.id, 'src/App.tsx');
    manager.recordHeartbeat('bob', ws.id, 'docs/notes.md');
    const presence = manager.getPresence('charlie', ws.id);
    expect(presence.length).toBe(2);
  });
});
