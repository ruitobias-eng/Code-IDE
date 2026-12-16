import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import path from 'node:path';
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { LocalFileSystemStorageProvider } from '@/services/workspace/WorkspaceStorage';
import {
  WorkspaceConflictError,
  WorkspaceError,
  WorkspaceQuotaExceededError,
} from '@/services/workspace/WorkspaceTypes';
import { probeSymlinkSupport } from './helpers/symlink-support';

const symlinkSupport = probeSymlinkSupport();
const TEST_STORAGE_DIR = path.join(process.cwd(), '.test-storage-provider');
const TEST_WS_ID = 'test-ws-storage-1';

const TEST_QUOTA = {
  maxBytes: 1_000_000,
  maxFiles: 50,
  maxFileSizeBytes: 200_000,
};

describe('LocalFileSystemStorageProvider', () => {
  let provider: LocalFileSystemStorageProvider;

  beforeEach(async () => {
    if (existsSync(TEST_STORAGE_DIR)) {
      rmSync(TEST_STORAGE_DIR, { recursive: true, force: true });
    }
    mkdirSync(TEST_STORAGE_DIR, { recursive: true });
    provider = new LocalFileSystemStorageProvider(TEST_STORAGE_DIR);
    await provider.initWorkspace(TEST_WS_ID);
  });

  afterEach(() => {
    if (existsSync(TEST_STORAGE_DIR)) {
      rmSync(TEST_STORAGE_DIR, { recursive: true, force: true });
    }
  });

  it('performs atomic writes, reads, renames, stats, and idempotent deletes', async () => {
    const content = 'export const test = 42;\n';
    const writeRes = await provider.write(TEST_WS_ID, 'src/test.ts', content, TEST_QUOTA);

    expect(writeRes.revision).toBeDefined();
    expect(writeRes.stat.path).toBe('src/test.ts');
    expect(writeRes.stat.size).toBe(Buffer.byteLength(content));

    const readRes = await provider.read(TEST_WS_ID, 'src/test.ts');
    expect(readRes.content).toBe(content);
    expect(readRes.revision).toBe(writeRes.revision);

    const renameRes = await provider.rename(TEST_WS_ID, 'src/test.ts', 'src/renamed/index.ts');
    expect(renameRes.oldPath).toBe('src/test.ts');
    expect(renameRes.newPath).toBe('src/renamed/index.ts');
    expect(await provider.stat(TEST_WS_ID, 'src/test.ts')).toBeNull();

    const renamedStat = await provider.stat(TEST_WS_ID, 'src/renamed/index.ts');
    expect(renamedStat?.revision).toBe(writeRes.revision);

    // Idempotent delete
    await provider.delete(TEST_WS_ID, 'src/renamed/index.ts');
    await provider.delete(TEST_WS_ID, 'src/renamed/index.ts');
    expect(await provider.stat(TEST_WS_ID, 'src/renamed/index.ts')).toBeNull();
  });

  it('blocks path traversal and reserved directories across all OS', async () => {
    await expect(
      provider.write(TEST_WS_ID, '../../evil.txt', 'evil', TEST_QUOTA)
    ).rejects.toThrowError(WorkspaceError);

    await expect(
      provider.write(TEST_WS_ID, 'foo\\..\\..\\evil.txt', 'evil', TEST_QUOTA)
    ).rejects.toThrowError(WorkspaceError);

    await expect(
      provider.write(TEST_WS_ID, 'bad\0file.txt', 'evil', TEST_QUOTA)
    ).rejects.toThrowError(WorkspaceError);

    await expect(
      provider.write(TEST_WS_ID, '.git/hooks/pre-commit', 'evil', TEST_QUOTA)
    ).rejects.toThrowError(WorkspaceError);
  });

  // Reason if skipped on Windows: symlinkSupport.reason
  it.skipIf(!symlinkSupport.supported)(
    `blocks symlink escapes inside workspace (${symlinkSupport.reason ?? 'supported'})`,
    async () => {
      const outsideSecret = path.join(TEST_STORAGE_DIR, 'outside-secret.txt');
      writeFileSync(outsideSecret, 'TOP_SECRET');
      const symlinkPath = path.join(provider.getPhysicalRoot(TEST_WS_ID), 'leak.txt');
      symlinkSync(outsideSecret, symlinkPath);

      await expect(provider.read(TEST_WS_ID, 'leak.txt')).rejects.toThrowError(WorkspaceError);
      await expect(
        provider.write(TEST_WS_ID, 'leak.txt', 'overwrite', TEST_QUOTA)
      ).rejects.toThrowError(WorkspaceError);
    }
  );

  it('enforces file size, workspace total size, and file count quotas', async () => {
    const tightQuota = {
      maxBytes: 500,
      maxFiles: 2,
      maxFileSizeBytes: 350,
    };

    await expect(
      provider.write(TEST_WS_ID, 'huge.txt', 'A'.repeat(400), tightQuota)
    ).rejects.toThrowError(WorkspaceQuotaExceededError);

    await provider.write(TEST_WS_ID, 'file1.txt', 'A'.repeat(300), tightQuota);
    await expect(
      provider.write(TEST_WS_ID, 'file2.txt', 'B'.repeat(300), tightQuota)
    ).rejects.toThrowError(WorkspaceQuotaExceededError);

    await provider.write(TEST_WS_ID, 'file2.txt', 'ok', tightQuota);
    await expect(
      provider.write(TEST_WS_ID, 'file3.txt', 'boom', tightQuota)
    ).rejects.toThrowError(WorkspaceQuotaExceededError);
  });

  it('detects optimistic concurrency conflict on write and rename', async () => {
    const write1 = await provider.write(TEST_WS_ID, 'shared.ts', 'v1', TEST_QUOTA);
    const write2 = await provider.write(TEST_WS_ID, 'shared.ts', 'v2', TEST_QUOTA);

    await expect(
      provider.write(TEST_WS_ID, 'shared.ts', 'v3-conflict', TEST_QUOTA, {
        expectedRevision: write1.revision,
      })
    ).rejects.toThrowError(WorkspaceConflictError);

    await expect(
      provider.rename(TEST_WS_ID, 'shared.ts', 'moved.ts', {
        expectedRevision: write1.revision,
      })
    ).rejects.toThrowError(WorkspaceConflictError);

    const write3 = await provider.write(TEST_WS_ID, 'shared.ts', 'v3-success', TEST_QUOTA, {
      expectedRevision: write2.revision,
    });
    expect(write3.previousRevision).toBe(write2.revision);
  });

  it('serializes two concurrent Promise.all writes with the same expectedRevision (1 wins, 1 gets 409 Conflict)', async () => {
    const initial = await provider.write(TEST_WS_ID, 'concurrent.ts', 'v0', TEST_QUOTA);

    const [resA, resB] = await Promise.allSettled([
      provider.write(TEST_WS_ID, 'concurrent.ts', 'writer-A', TEST_QUOTA, {
        expectedRevision: initial.revision,
      }),
      provider.write(TEST_WS_ID, 'concurrent.ts', 'writer-B', TEST_QUOTA, {
        expectedRevision: initial.revision,
      }),
    ]);

    const fulfilled = [resA, resB].filter((r) => r.status === 'fulfilled');
    const rejected = [resA, resB].filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected'
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(WorkspaceConflictError);

    const finalRead = await provider.read(TEST_WS_ID, 'concurrent.ts');
    expect(finalRead.content).toBe('writer-A');
  });

  it('prevents quota bypass under concurrent Promise.all writes', async () => {
    const tightQuota = {
      maxBytes: 150,
      maxFiles: 2,
      maxFileSizeBytes: 120,
    };

    const results = await Promise.allSettled([
      provider.write(TEST_WS_ID, 'a.txt', 'A'.repeat(100), tightQuota),
      provider.write(TEST_WS_ID, 'b.txt', 'B'.repeat(100), tightQuota),
      provider.write(TEST_WS_ID, 'c.txt', 'C'.repeat(100), tightQuota),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(2);
    for (const r of rejected) {
      expect(r.reason).toBeInstanceOf(WorkspaceQuotaExceededError);
    }

    const usage = await provider.calculateUsage(TEST_WS_ID);
    expect(usage.totalBytes).toBeLessThanOrEqual(tightQuota.maxBytes);
  });

  it('creates and restores snapshots reliably and enforces snapshot quota limits', async () => {
    await provider.write(TEST_WS_ID, 'src/main.ts', 'original version', TEST_QUOTA);
    await provider.write(TEST_WS_ID, 'package.json', '{"version":"1.0.0"}', TEST_QUOTA);

    const snapQuota = {
      ...TEST_QUOTA,
      maxSnapshots: 2,
      maxSnapshotBytes: 200,
    };

    const snap = await provider.createSnapshot(
      TEST_WS_ID,
      'snap-1',
      {
        label: 'Initial State',
        description: 'Before refactor',
        createdBy: 'user-alice',
      },
      snapQuota
    );

    expect(snap.id).toBe('snap-1');
    expect(snap.fileCount).toBe(2);

    await provider.createSnapshot(
      TEST_WS_ID,
      'snap-2',
      { label: 'Second', createdBy: 'user-alice' },
      snapQuota
    );

    await expect(
      provider.createSnapshot(
        TEST_WS_ID,
        'snap-3',
        { label: 'Exceeded', createdBy: 'user-alice' },
        snapQuota
      )
    ).rejects.toThrowError(WorkspaceQuotaExceededError);

    await provider.write(TEST_WS_ID, 'src/main.ts', 'corrupted', TEST_QUOTA);
    await provider.write(TEST_WS_ID, 'temp.log', 'temporary stuff', TEST_QUOTA);

    await provider.restoreSnapshot(TEST_WS_ID, 'snap-1');

    const restoredMain = await provider.read(TEST_WS_ID, 'src/main.ts');
    expect(restoredMain.content).toBe('original version');
    await expect(provider.read(TEST_WS_ID, 'temp.log')).rejects.toThrowError();
  });
});
