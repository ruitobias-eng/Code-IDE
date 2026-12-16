import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import path from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { signJwt } from '@/lib/auth-utils';
import { GET as listWorkspaces, POST as createWorkspace } from '@/app/api/workspaces/route';
import {
  DELETE as deleteWorkspace,
  GET as getWorkspace,
  PATCH as patchWorkspace,
} from '@/app/api/workspaces/[id]/route';
import {
  DELETE as deleteFile,
  GET as getFiles,
  PATCH as patchFile,
  POST as postFile,
} from '@/app/api/workspaces/[id]/files/route';
import { POST as postSnapshot } from '@/app/api/workspaces/[id]/snapshots/route';
import { POST as restoreSnapshot } from '@/app/api/workspaces/[id]/snapshots/[snapshotId]/restore/route';
import { POST as postCollaborator } from '@/app/api/workspaces/[id]/collaborators/route';
import { POST as postPresence } from '@/app/api/workspaces/[id]/presence/route';
import {
  DELETE as deleteLock,
  POST as postLock,
} from '@/app/api/workspaces/[id]/locks/route';
import { GET as getAuditLogs } from '@/app/api/workspaces/[id]/audit/route';
import { GET as gitGet, POST as gitPost } from '@/app/api/git/route';
import { resetDefaultWorkspaceManager } from '@/services/workspace/WorkspaceProvider';

const TEST_ROOT = path.join(process.cwd(), '.test-workspace-api');

describe('Workspaces REST API & Security Status Codes', () => {
  const aliceToken = signJwt({ sub: 'user_alice' });
  const bobToken = signJwt({ sub: 'user_bob' });
  const malloryToken = signJwt({ sub: 'user_mallory' });

  beforeEach(() => {
    process.env.WORKSPACES_ROOT = TEST_ROOT;
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true, force: true });
    }
    mkdirSync(TEST_ROOT, { recursive: true });
    resetDefaultWorkspaceManager();
  });

  afterEach(() => {
    delete process.env.WORKSPACES_ROOT;
    resetDefaultWorkspaceManager();
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true, force: true });
    }
  });

  it('rejects unauthenticated requests with HTTP 401 (never 500)', async () => {
    const res = await listWorkspaces(new NextRequest('http://localhost:3000/api/workspaces'));
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.code).toBe('UNAUTHORIZED');
  });

  it('executes complete CRUD, OCC, file locks, snapshots, RBAC, audit, and Git API over HTTP', async () => {
    // 1. Create workspace
    const createRes = await createWorkspace(
      new NextRequest('http://localhost:3000/api/workspaces', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${aliceToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          name: 'API Test Workspace',
          framework: 'react-vite',
          description: 'End-to-end REST test',
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const { workspace } = await createRes.json();
    const wsId = workspace.id;

    // 2. Unauthorized cross-user access returns 403 without leaking workspace name or path
    const malloryRes = await getWorkspace(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}`, {
        headers: { authorization: `Bearer ${malloryToken}` },
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(malloryRes.status).toBe(403);
    const malloryBody = await malloryRes.json();
    expect(malloryBody.error).not.toContain('API Test Workspace');
    expect(malloryBody.error).not.toContain(TEST_ROOT);

    // 3. Write & rename file via REST API
    const writeRes = await postFile(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}/files`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${aliceToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          path: 'src/config.json',
          content: JSON.stringify({ apiVersion: 'v1.6' }),
        }),
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(writeRes.status).toBe(200);
    const { file: written } = await writeRes.json();
    const initialRev = written.revision;

    // 4. Stale revision triggers 409 Conflict
    const staleRes = await postFile(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}/files`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${aliceToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          path: 'src/config.json',
          content: 'stale',
          expectedRevision: 'outdated-rev-hash',
        }),
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(staleRes.status).toBe(409);

    // 5. Rename file via PATCH /files
    const renameFileRes = await patchFile(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}/files`, {
        method: 'PATCH',
        headers: {
          authorization: `Bearer ${aliceToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          oldPath: 'src/config.json',
          newPath: 'src/settings.json',
          expectedRevision: initialRev,
        }),
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(renameFileRes.status).toBe(200);

    // 6. Initialize Git repository in Cloud Workspace via /api/git
    const gitInitRes = await gitPost(
      new NextRequest('http://localhost:3000/api/git', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${aliceToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ workspaceId: wsId, action: 'init' }),
      })
    );
    expect(gitInitRes.status).toBe(200);

    const gitStatusRes = await gitGet(
      new NextRequest(`http://localhost:3000/api/git?workspaceId=${wsId}`, {
        headers: { authorization: `Bearer ${aliceToken}` },
      })
    );
    expect(gitStatusRes.status).toBe(200);
    const gitStatus = await gitStatusRes.json();
    expect(gitStatus.isRepository).toBe(true);
    expect(gitStatus.files.some((f: { path: string }) => f.path === 'src/settings.json')).toBe(true);

    // 7. Snapshot & Collaborator & Explicit Lock
    const snapRes = await postSnapshot(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}/snapshots`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${aliceToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ label: 'v1.6' }),
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(snapRes.status).toBe(201);
    const { snapshot } = await snapRes.json();

    const collabRes = await postCollaborator(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}/collaborators`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${aliceToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          collaboratorUserId: 'user_bob',
          role: 'editor',
          email: 'bob@example.com',
        }),
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(collabRes.status).toBe(201);

    // Alice locks src/settings.json -> Bob gets 423 Locked
    const lockRes = await postLock(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}/locks`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${aliceToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ path: 'src/settings.json' }),
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(lockRes.status).toBe(200);
    const { lock } = await lockRes.json();

    const bobBlockedRes = await postFile(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}/files`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${bobToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ path: 'src/settings.json', content: 'bob blocked' }),
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(bobBlockedRes.status).toBe(423);

    // Release lock
    const unlockRes = await deleteLock(
      new NextRequest(
        `http://localhost:3000/api/workspaces/${wsId}/locks?path=src/settings.json&lockToken=${lock.lockToken}`,
        {
          method: 'DELETE',
          headers: { authorization: `Bearer ${aliceToken}` },
        }
      ),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(unlockRes.status).toBe(200);

    // 8. Presence & Audit trail
    const presRes = await postPresence(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}/presence`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${bobToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ activeFilePath: 'src/settings.json' }),
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(presRes.status).toBe(200);

    const auditRes = await getAuditLogs(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}/audit`, {
        headers: { authorization: `Bearer ${aliceToken}` },
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(auditRes.status).toBe(200);
    const auditBody = await auditRes.json();
    expect(auditBody.logs.length).toBeGreaterThan(0);

    // 9. Delete file + Restore Snapshot
    await deleteFile(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}/files?path=src/settings.json`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${aliceToken}` },
      }),
      { params: Promise.resolve({ id: wsId }) }
    );

    const restoreRes = await restoreSnapshot(
      new NextRequest(
        `http://localhost:3000/api/workspaces/${wsId}/snapshots/${snapshot.id}/restore`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${aliceToken}` },
        }
      ),
      { params: Promise.resolve({ id: wsId, snapshotId: snapshot.id }) }
    );
    expect(restoreRes.status).toBe(200);

    const verifyReadRes = await getFiles(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}/files?path=src/settings.json`, {
        headers: { authorization: `Bearer ${aliceToken}` },
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(verifyReadRes.status).toBe(200);

    // 10. Close & Rename & Two-step Delete workspace
    const closeRes = await patchWorkspace(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}`, {
        method: 'PATCH',
        headers: {
          authorization: `Bearer ${aliceToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ action: 'close' }),
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(closeRes.status).toBe(200);

    const delRes = await deleteWorkspace(
      new NextRequest(`http://localhost:3000/api/workspaces/${wsId}`, {
        method: 'DELETE',
        headers: {
          authorization: `Bearer ${aliceToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ confirmName: 'API Test Workspace' }),
      }),
      { params: Promise.resolve({ id: wsId }) }
    );
    expect(delRes.status).toBe(200);
  });
});
