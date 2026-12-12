import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { signJwt } from '@/lib/auth-utils';
import {
  WorkspaceAuthError,
  authenticateRequest,
  resolveAuthorizedWorkspacePath,
} from '@/services/git/workspace-resolver';

describe('Git Workspace Isolation & Security', () => {
  const tempRoots: string[] = [];

  afterEach(() => {
    delete process.env.WORKSPACES_ROOT;
    for (const dir of tempRoots.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rejects missing or invalid authentication tokens with 401', () => {
    expect(() => authenticateRequest(null)).toThrow(WorkspaceAuthError);
    expect(() => authenticateRequest('Bearer invalid.token.here')).toThrow(/Invalid or expired/);
  });

  it('accepts valid JWT and extracts userId', () => {
    const token = signJwt({ sub: 'user-123' }, 3600);
    expect(authenticateRequest(`Bearer ${token}`)).toEqual({ userId: 'user-123' });
  });

  it('blocks path traversal and missing workspaces', () => {
    const root = mkdtempSync(join(tmpdir(), 'code-ide-ws-'));
    tempRoots.push(root);
    process.env.WORKSPACES_ROOT = root;

    expect(() => resolveAuthorizedWorkspacePath('user-a', '../user-b/secret')).toThrow(/Invalid workspaceId/);
    expect(() => resolveAuthorizedWorkspacePath('user-a', 'non-existent')).toThrow(/not found/);
  });

  it('resolves authorized workspace strictly under user root', () => {
    const root = mkdtempSync(join(tmpdir(), 'code-ide-ws-'));
    tempRoots.push(root);
    process.env.WORKSPACES_ROOT = root;

    const wsDir = join(root, 'user-a', 'my-app');
    mkdirSync(wsDir, { recursive: true });

    expect(resolveAuthorizedWorkspacePath('user-a', 'my-app')).toBe(wsDir);
    expect(() => resolveAuthorizedWorkspacePath('user-b', 'my-app')).toThrow(/not found/);
  });
});
