import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import path from 'node:path';
import { appendFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { WorkspaceAuditLogger } from '@/services/workspace/WorkspaceAudit';
import { WorkspaceManager } from '@/services/workspace/WorkspaceManager';
import {
  WorkspaceAccessDeniedError,
  WorkspaceError,
  WorkspaceQuotaExceededError,
} from '@/services/workspace/WorkspaceTypes';

const TEST_ROOT = path.join(process.cwd(), '.test-workspace-security');

describe('Workspace Security & Multi-Tenancy Isolation', () => {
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

  it('prevents cross-tenant access without leaking workspace name or existence details', async () => {
    const wsAlice = await manager.createWorkspace('tenant-alice', {
      name: 'Alice Secret Vault XYZ',
    });
    const wsBob = await manager.createWorkspace('tenant-bob', {
      name: 'Bob Secret Repo 123',
    });

    const aliceList = await manager.listWorkspaces('tenant-alice');
    expect(aliceList.length).toBe(1);
    expect(aliceList[0].id).toBe(wsAlice.id);

    try {
      await manager.getWorkspace('tenant-alice', wsBob.id);
      expect.unreachable('Should have thrown WorkspaceAccessDeniedError');
    } catch (err) {
      expect(err).toBeInstanceOf(WorkspaceAccessDeniedError);
      const message = (err as Error).message;
      expect(message).not.toContain('Bob Secret Repo 123');
      expect(message).not.toContain(TEST_ROOT);
    }

    await expect(
      manager.readFile('tenant-alice', wsBob.id, 'package.json')
    ).rejects.toThrowError(WorkspaceAccessDeniedError);

    await expect(
      manager.writeFile('tenant-alice', wsBob.id, 'trojan.js', 'evil')
    ).rejects.toThrowError(WorkspaceAccessDeniedError);

    await expect(
      manager.deleteWorkspace('tenant-alice', wsBob.id, 'Bob Secret Repo 123')
    ).rejects.toThrowError(WorkspaceAccessDeniedError);

    expect(() => manager.getAuditLogs('tenant-alice', wsBob.id)).toThrowError(
      WorkspaceAccessDeniedError
    );
  });

  it('blocks null bytes, traversal, and malformed IDs', async () => {
    const ws = await manager.createWorkspace('tenant-alice', { name: 'Path Security' });

    await expect(
      manager.writeFile('tenant-alice', ws.id, '../../../etc/passwd', 'malicious')
    ).rejects.toThrowError(WorkspaceError);

    await expect(
      manager.writeFile('tenant-alice', ws.id, 'test\0file.txt', 'malicious')
    ).rejects.toThrowError(WorkspaceError);

    await expect(
      manager.getWorkspace('tenant-alice', '../etc')
    ).rejects.toThrowError(WorkspaceError);
  });

  it('strictly enforces storage quota boundaries', async () => {
    const ws = await manager.createWorkspace('tenant-alice', {
      name: 'Quota Vault',
      template: 'empty',
      quota: {
        maxBytes: 1000,
        maxFiles: 3,
        maxFileSizeBytes: 500,
      },
    });

    await manager.writeFile('tenant-alice', ws.id, 'f1.txt', 'X'.repeat(400));

    await expect(
      manager.writeFile('tenant-alice', ws.id, 'f2.txt', 'X'.repeat(600))
    ).rejects.toThrowError(WorkspaceQuotaExceededError);

    await expect(
      manager.writeFile('tenant-alice', ws.id, 'f2.txt', 'X'.repeat(700))
    ).rejects.toThrowError(WorkspaceQuotaExceededError);
  });

  it('handles concurrent audit writes without truncation and persists multiple events across restarts', async () => {
    const ws = await manager.createWorkspace('tenant-alice', { name: 'Audit Vault', template: 'empty' });
    await manager.openWorkspace('tenant-alice', ws.id);
    await manager.writeFile('tenant-alice', ws.id, 'a.txt', 'hello');
    await manager.renameFile('tenant-alice', ws.id, 'a.txt', 'b.txt');
    await manager.createSnapshot('tenant-alice', ws.id, 'snap-audit');

    // Concurrent parallel audit events
    const concurrentWrites = Array.from({ length: 20 }, (_, i) =>
      Promise.resolve().then(() =>
        manager.audit.log({
          workspaceId: ws.id,
          userId: 'tenant-alice',
          action: 'file.write',
          target: `file-${i}.ts`,
        })
      )
    );
    await Promise.all(concurrentWrites);

    // Simulate server restart with a fresh WorkspaceManager instance
    const restarted = new WorkspaceManager(TEST_ROOT);
    const report = restarted.getAuditReport('tenant-alice', ws.id, 100);
    expect(report.corruptedLines).toBe(0);
    expect(report.entries.some((e) => e.action === 'workspace.create')).toBe(true);
    expect(report.entries.some((e) => e.action === 'workspace.open')).toBe(true);
    expect(report.entries.some((e) => e.action === 'file.rename')).toBe(true);
    expect(report.entries.some((e) => e.action === 'snapshot.create')).toBe(true);
    expect(report.entries.filter((e) => e.action === 'file.write')).toHaveLength(20);
  });

  it('skips and explicitly reports corrupted/truncated JSONL audit lines and throws on audit I/O failure', async () => {
    const ws = await manager.createWorkspace('tenant-alice', { name: 'Corrupt Audit Test', template: 'empty' });
    const logPath = path.join(TEST_ROOT, 'audit', `${ws.id}.jsonl`);

    // Inject truncated/corrupted JSONL line and invalid-schema JSONL line
    appendFileSync(logPath, '{"id":"partial_trunc\n', 'utf8');
    appendFileSync(logPath, '{"unexpected":"schema"}\n', 'utf8');

    const report = manager.getAuditReport('tenant-alice', ws.id, 50);
    expect(report.policy).toBe('skip-and-report');
    expect(report.corruptedLines).toBe(2);
    expect(report.corruptedLineNumbers).toEqual([2, 3]);
    expect(report.entries.length).toBe(1);
    expect(report.entries[0].action).toBe('workspace.create');

    // Verify audit I/O failure is NEVER hidden silently
    const blockerFile = path.join(TEST_ROOT, 'not-a-directory');
    writeFileSync(blockerFile, 'file-blocking-mkdir', 'utf8');
    expect(() => new WorkspaceAuditLogger(path.join(blockerFile, 'sub'))).toThrowError();

    const failingLogger = new WorkspaceAuditLogger(path.join(TEST_ROOT, 'audit-fail'));
    // Replace target log file path with a directory so appendFileSync fails with EISDIR
    mkdirSync(path.join(TEST_ROOT, 'audit-fail', `${ws.id}.jsonl`), { recursive: true });
    expect(() =>
      failingLogger.log({
        workspaceId: ws.id,
        userId: 'tenant-alice',
        action: 'workspace.rename',
        target: 'x',
      })
    ).toThrowError(WorkspaceError);
  });
});
