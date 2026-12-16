import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/git/route';
import { signJwt, verifyJwt } from '@/lib/auth-utils';
import {
  WorkspaceAuthError,
  authenticateRequest,
  resolveAuthorizedWorkspacePath,
  resolveContainedRepoPath,
  sanitizeGitErrorMessage,
} from '@/services/git/workspace-resolver';
import { getWorkspaceManager, resetDefaultWorkspaceManager } from '@/services/workspace/WorkspaceProvider';
import { probeSymlinkSupport } from './helpers/symlink-support';

const symlinkSupport = probeSymlinkSupport();

function forgeToken(header: Record<string, unknown>, payload: Record<string, unknown>, secret: string): string {
  const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const h = b64(header);
  const p = b64(payload);
  const sig = createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${sig}`;
}

describe('Git Workspace Isolation & Security', () => {
  const tempRoots: string[] = [];
  const originalJwtSecret = process.env.JWT_SECRET;

  afterEach(() => {
    delete process.env.WORKSPACES_ROOT;
    resetDefaultWorkspaceManager();
    vi.restoreAllMocks();
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
    for (const dir of tempRoots.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('requires real symlink support on Linux/Ubuntu CI runners', () => {
    if (process.platform !== 'win32') {
      expect(symlinkSupport.supported).toBe(true);
    }
  });

  it('rejects missing, malformed, expired, alg:none, and legacy hardcoded-secret JWTs', () => {
    delete process.env.JWT_SECRET;

    expect(() => authenticateRequest(null)).toThrow(WorkspaceAuthError);
    expect(() => authenticateRequest('Bearer ')).toThrow(WorkspaceAuthError);
    expect(() => authenticateRequest('Bearer invalid.token.here')).toThrow(/Invalid or expired/);

    const expired = signJwt({ sub: 'user-123' }, -10);
    expect(verifyJwt(expired)).toBeNull();

    const legacyForged = forgeToken(
      { alg: 'HS256', typ: 'JWT' },
      { sub: 'victim', exp: Math.floor(Date.now() / 1000) + 3600 },
      'dev-only-jwt-secret-change-in-production'
    );
    expect(verifyJwt(legacyForged)).toBeNull();

    const algNone = forgeToken(
      { alg: 'none', typ: 'JWT' },
      { sub: 'victim', exp: Math.floor(Date.now() / 1000) + 3600 },
      ''
    );
    expect(verifyJwt(algNone)).toBeNull();
  });

  it('accepts valid JWT and rejects unsafe subject claims', () => {
    const token = signJwt({ sub: 'user-123' }, 3600);
    expect(authenticateRequest(`Bearer ${token}`)).toEqual({ userId: 'user-123' });

    const traversalSub = signJwt({ sub: '../admin' }, 3600);
    expect(() => authenticateRequest(`Bearer ${traversalSub}`)).toThrow(/Invalid or expired/);
  });

  it('blocks path traversal and cross-user access without symlinks across all OS', () => {
    const root = mkdtempSync(join(tmpdir(), 'code-ide-ws-'));
    tempRoots.push(root);
    process.env.WORKSPACES_ROOT = root;

    const userADir = join(root, 'user-a');
    const userBWs = join(root, 'user-b', 'secret-repo');
    mkdirSync(userADir, { recursive: true });
    mkdirSync(userBWs, { recursive: true });

    expect(() => resolveAuthorizedWorkspacePath('user-a', '../user-b/secret-repo')).toThrow(/Invalid workspaceId/);
    expect(() => resolveAuthorizedWorkspacePath('user-a', 'non-existent')).toThrow(/not found/);
    expect(() => resolveAuthorizedWorkspacePath('user-a', 'secret-repo')).toThrow(/not found/);
  });

  // Reason if skipped on Windows: symlinkSupport.reason (requires Developer Mode or Administrator privileges)
  it.skipIf(!symlinkSupport.supported)(
    `blocks workspace, user, and ancestor symlinks (${symlinkSupport.reason ?? 'supported'})`,
    () => {
      const root = mkdtempSync(join(tmpdir(), 'code-ide-ws-'));
      const outside = mkdtempSync(join(tmpdir(), 'code-ide-outside-'));
      tempRoots.push(root, outside);
      process.env.WORKSPACES_ROOT = root;

      const userADir = join(root, 'user-a');
      const userBWs = join(root, 'user-b', 'secret-repo');
      mkdirSync(userADir, { recursive: true });
      mkdirSync(userBWs, { recursive: true });
      writeFileSync(join(outside, 'secret.txt'), 'TOP_SECRET\n', 'utf8');

      // Workspace symlink pointing outside root
      symlinkSync(outside, join(userADir, 'escape-outside'));
      // Workspace symlink pointing to another user's workspace
      symlinkSync(userBWs, join(userADir, 'escape-user-b'));
      // User directory symlink pointing outside root
      symlinkSync(outside, join(root, 'symlink-user'));

      expect(() => resolveAuthorizedWorkspacePath('user-a', 'escape-outside')).toThrow(/Forbidden/);
      expect(() => resolveAuthorizedWorkspacePath('user-a', 'escape-user-b')).toThrow(/Forbidden/);
      expect(() => resolveAuthorizedWorkspacePath('symlink-user', 'anything')).toThrow(/Forbidden/);
    }
  );

  it('resolves canonical authorized workspace strictly under user root', () => {
    const root = mkdtempSync(join(tmpdir(), 'code-ide-ws-'));
    tempRoots.push(root);
    process.env.WORKSPACES_ROOT = root;

    const wsDir = join(root, 'user-a', 'my-app');
    mkdirSync(wsDir, { recursive: true });

    expect(resolveAuthorizedWorkspacePath('user-a', 'my-app')).toBe(realpathSync(wsDir));
    expect(() => resolveAuthorizedWorkspacePath('user-b', 'my-app')).toThrow(/not found/);
  });

  // Reason if skipped on Windows: symlinkSupport.reason
  it.skipIf(!symlinkSupport.supported)(
    `blocks directory symlinks, escaping leaf symlinks, and dangling symlinks inside a repository (${symlinkSupport.reason ?? 'supported'})`,
    () => {
      const repoDir = mkdtempSync(join(tmpdir(), 'code-ide-repo-'));
      const outside = mkdtempSync(join(tmpdir(), 'code-ide-outside-'));
      tempRoots.push(repoDir, outside);

      writeFileSync(join(outside, 'passwd.txt'), 'root:x:0:0\n', 'utf8');
      symlinkSync(join(outside, 'passwd.txt'), join(repoDir, 'leak.txt'));
      symlinkSync(outside, join(repoDir, 'linked-dir'));
      symlinkSync(join(outside, 'missing.txt'), join(repoDir, 'dangling.txt'));

      expect(() => resolveContainedRepoPath(repoDir, 'leak.txt')).toThrow(/Forbidden/);
      expect(() => resolveContainedRepoPath(repoDir, 'linked-dir/passwd.txt')).toThrow(/forbidden/i);
      expect(() => resolveContainedRepoPath(repoDir, 'dangling.txt')).toThrow(/forbidden/i);
    }
  );

  it('prevents inheriting a parent Git repository outside the authorized workspace', async () => {
    const root = mkdtempSync(join(tmpdir(), 'code-ide-parent-git-'));
    tempRoots.push(root);
    process.env.WORKSPACES_ROOT = root;

    // Initialize a git repository at the parent root, NOT inside user-a/plain-folder
    execFileSync('git', ['init'], { cwd: root });
    const plainWs = join(root, 'user-a', 'plain-folder');
    mkdirSync(plainWs, { recursive: true });

    const token = signJwt({ sub: 'user-a' }, 3600);
    const req = new NextRequest('http://localhost:3000/api/git?workspaceId=plain-folder', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { isRepository: boolean };
    expect(body.isRepository).toBe(false);
  });

  it('blocks arbitrary actions, flag injection, and .git internal paths via /api/git across all OS', async () => {
    const root = mkdtempSync(join(tmpdir(), 'code-ide-api-sec-'));
    tempRoots.push(root);
    process.env.WORKSPACES_ROOT = root;

    const wsA = join(root, 'user-a', 'repo-a');
    mkdirSync(wsA, { recursive: true });
    execFileSync('git', ['init'], { cwd: wsA });
    execFileSync('git', ['config', 'user.email', 'a@example.com'], { cwd: wsA });
    execFileSync('git', ['config', 'user.name', 'User A'], { cwd: wsA });
    writeFileSync(join(wsA, 'index.ts'), 'export const ok = true;\n', 'utf8');

    const tokenA = signJwt({ sub: 'user-a' }, 3600);
    const tokenB = signJwt({ sub: 'user-b' }, 3600);

    const post = (token: string, payload: Record<string, unknown>) =>
      POST(
        new NextRequest('http://localhost:3000/api/git', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        })
      );

    // Cross-user isolation
    const crossUser = await post(tokenB, { workspaceId: 'repo-a', action: 'stage', path: 'index.ts' });
    expect(crossUser.status).toBe(404);

    // Arbitrary / unsupported command action
    const arbitrary = await post(tokenA, { workspaceId: 'repo-a', action: 'exec', command: 'id' });
    expect(arbitrary.status).toBe(400);

    // Branch flag injection
    const flagBranch = await post(tokenA, { workspaceId: 'repo-a', action: 'createBranch', branch: '-M' });
    expect(flagBranch.status).toBe(400);
    const flagCheckout = await post(tokenA, { workspaceId: 'repo-a', action: 'checkout', branch: '--detach' });
    expect(flagCheckout.status).toBe(400);

    // .git internal file protection
    const dotGitDiff = await post(tokenA, { workspaceId: 'repo-a', action: 'diff', path: '.git/config', staged: false });
    expect(dotGitDiff.status).toBe(400);

    // Cache-Control: no-store header set on authenticated responses
    expect(dotGitDiff.headers.get('cache-control')).toBe('no-store');
  });

  // Reason if skipped on Windows: symlinkSupport.reason
  it.skipIf(!symlinkSupport.supported)(
    `blocks symlink diff leakage via /api/git (${symlinkSupport.reason ?? 'supported'})`,
    async () => {
      const root = mkdtempSync(join(tmpdir(), 'code-ide-api-sec-'));
      const outside = mkdtempSync(join(tmpdir(), 'code-ide-api-outside-'));
      tempRoots.push(root, outside);
      process.env.WORKSPACES_ROOT = root;

      const wsA = join(root, 'user-a', 'repo-a');
      mkdirSync(wsA, { recursive: true });
      execFileSync('git', ['init'], { cwd: wsA });
      writeFileSync(join(outside, 'secret.env'), 'SECRET_KEY=super_secret\n', 'utf8');
      symlinkSync(join(outside, 'secret.env'), join(wsA, 'leak.env'));

      const tokenA = signJwt({ sub: 'user-a' }, 3600);
      const symlinkDiff = await POST(
        new NextRequest('http://localhost:3000/api/git', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokenA}`,
          },
          body: JSON.stringify({ workspaceId: 'repo-a', action: 'diff', path: 'leak.env', staged: false }),
        })
      );
      expect(symlinkDiff.status).toBe(403);
      expect(await symlinkDiff.text()).not.toContain('SUPER_SECRET');
    }
  );

  it('never falls back to legacy layout on 401, 403, or unexpected internal errors (500)', async () => {
    const root = mkdtempSync(join(tmpdir(), 'code-ide-no-fallback-'));
    tempRoots.push(root);
    process.env.WORKSPACES_ROOT = root;
    resetDefaultWorkspaceManager();

    const manager = getWorkspaceManager();
    const ws = await manager.createWorkspace('owner-user', { name: 'Protected Cloud WS', template: 'empty' });
    // Create an identical legacy folder under another user to verify 403 NEVER falls through to legacy!
    const sneakyLegacyDir = join(root, 'attacker-user', ws.id);
    mkdirSync(sneakyLegacyDir, { recursive: true });
    execFileSync('git', ['init'], { cwd: sneakyLegacyDir });

    // 403 unauthorized user on Cloud Workspace MUST NOT fall back to legacy directory
    const attackerToken = signJwt({ sub: 'attacker-user' }, 3600);
    const forbiddenRes = await GET(
      new NextRequest(`http://localhost:3000/api/git?workspaceId=${ws.id}`, {
        headers: { Authorization: `Bearer ${attackerToken}` },
      })
    );
    expect(forbiddenRes.status).toBe(403);

    // 401 unauthenticated MUST return 401 without touching legacy
    const unauthRes = await GET(new NextRequest(`http://localhost:3000/api/git?workspaceId=${ws.id}`));
    expect(unauthRes.status).toBe(401);

    // Corrupted metadata (500) MUST NOT fall back to legacy and MUST NOT leak workspaceId or root path
    const ownerLegacyFallbackTrap = join(root, 'owner-user', ws.id);
    mkdirSync(ownerLegacyFallbackTrap, { recursive: true });
    execFileSync('git', ['init'], { cwd: ownerLegacyFallbackTrap });

    const metaFile = join(manager.metaDir, `${ws.id}.json`);
    const bakFile = `${metaFile}.bak`;
    writeFileSync(metaFile, '{CORRUPT_PRIMARY', 'utf8');
    writeFileSync(bakFile, '{CORRUPT_BACKUP', 'utf8');

    const ownerToken = signJwt({ sub: 'owner-user' }, 3600);
    const corruptedRes = await GET(
      new NextRequest(`http://localhost:3000/api/git?workspaceId=${ws.id}`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      })
    );
    expect(corruptedRes.status).toBe(500);
    const corruptedText = await corruptedRes.text();
    expect(corruptedText).not.toContain(ws.id);
    expect(corruptedText).not.toContain(root);

    // Unexpected non-WorkspaceError (e.g. FS EACCES) MUST return 500 without falling back to legacy
    vi.spyOn(manager, 'getPhysicalRoot').mockImplementation(() => {
      throw new Error('EACCES: permission denied');
    });
    const unexpectedErrRes = await GET(
      new NextRequest(`http://localhost:3000/api/git?workspaceId=${ws.id}`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      })
    );
    expect(unexpectedErrRes.status).toBe(500);
  });

  // Reason if skipped on Windows: symlinkSupport.reason
  it.skipIf(!symlinkSupport.supported)(
    `blocks symlink in Cloud Workspace ancestor container directory (${symlinkSupport.reason ?? 'supported'})`,
    async () => {
      const root = mkdtempSync(join(tmpdir(), 'code-ide-ancestor-sym-'));
      const outside = mkdtempSync(join(tmpdir(), 'code-ide-ancestor-out-'));
      tempRoots.push(root, outside);
      process.env.WORKSPACES_ROOT = root;
      resetDefaultWorkspaceManager();

      const manager = getWorkspaceManager();
      const ws = await manager.createWorkspace('alice', { name: 'Ancestor Check', template: 'empty' });
      const realWorkspacesDir = join(root, 'workspaces');
      // Replace <root>/workspaces with a symlink pointing outside WORKSPACES_ROOT
      rmSync(realWorkspacesDir, { recursive: true, force: true });
      mkdirSync(join(outside, ws.id), { recursive: true });
      symlinkSync(outside, realWorkspacesDir);

      expect(() => resolveAuthorizedWorkspacePath('alice', ws.id, 'viewer')).toThrow(/Forbidden/);
    }
  );

  it('redacts absolute paths and embedded remote credentials from Git error messages', () => {
    const raw =
      'Command failed: git fetch\nfatal: unable to access https://user:ghp_secret@github.com/org/repo.git in /tmp/ws/user-a/repo';
    const sanitized = sanitizeGitErrorMessage(raw, '/tmp/ws/user-a/repo');
    expect(sanitized).not.toContain('ghp_secret');
    expect(sanitized).not.toContain('/tmp/ws/user-a/repo');
    expect(sanitized).toContain('https://github.com/org/repo.git');
    expect(sanitized).toContain('<workspace>');
  });
});
