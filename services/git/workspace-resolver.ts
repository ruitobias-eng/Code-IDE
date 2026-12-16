import path from 'node:path';
import { existsSync, lstatSync, realpathSync } from 'node:fs';
import { verifyJwt } from '@/lib/auth-utils';
import { isSafeRepoPath, sanitizeGitRemoteUrl } from '@/services/git/GitManager';
import { getWorkspaceManager } from '@/services/workspace/WorkspaceProvider';
import {
  WorkspaceCorruptedError,
  WorkspaceError,
  WorkspaceNotFoundError,
} from '@/services/workspace/WorkspaceTypes';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export class WorkspaceAuthError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'WorkspaceAuthError';
    this.statusCode = statusCode;
  }
}

export function getWorkspacesRoot(): string {
  return path.resolve(process.env.WORKSPACES_ROOT || path.join(process.cwd(), '.workspaces'));
}

function isStrictlyInside(parentDir: string, childPath: string): boolean {
  const normalizedParent = parentDir.endsWith(path.sep) ? parentDir : `${parentDir}${path.sep}`;
  return childPath.startsWith(normalizedParent);
}

export function authenticateRequest(authHeader: string | null): { userId: string } {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new WorkspaceAuthError('Authentication required.', 401);
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new WorkspaceAuthError('Authentication required.', 401);
  }
  const payload = verifyJwt(token);
  if (!payload || typeof payload.sub !== 'string' || !SAFE_ID_REGEX.test(payload.sub)) {
    throw new WorkspaceAuthError('Invalid or expired authentication token.', 401);
  }
  return { userId: payload.sub };
}

export function resolveAuthorizedWorkspacePath(
  userId: string,
  workspaceId: string | null,
  requiredRole: 'viewer' | 'editor' = 'editor'
): string {
  if (!userId || !SAFE_ID_REGEX.test(userId)) {
    throw new WorkspaceAuthError('Invalid user identity.', 401);
  }
  if (!workspaceId || !SAFE_ID_REGEX.test(workspaceId)) {
    throw new WorkspaceAuthError('Invalid workspaceId.', 400);
  }

  // 1. Check Cloud Workspace Manager (FASE 1.6 multi-tenant RBAC)
  let cloudNotFound = false;
  try {
    const manager = getWorkspaceManager();
    const physicalRoot = manager.getPhysicalRoot(userId, workspaceId, requiredRole);

    // Verify no symlink exists along storage container or leaf directory under manager.rootDir
    const realManagerRoot = realpathSync(manager.rootDir);
    const relativeToManager = path.relative(path.resolve(manager.rootDir), physicalRoot);
    const segments = relativeToManager.split(path.sep).filter(Boolean);
    let walk = realManagerRoot;
    for (const seg of segments) {
      walk = path.join(walk, seg);
      if (!existsSync(walk)) {
        throw new WorkspaceAuthError('Workspace storage directory not found.', 404);
      }
      const st = lstatSync(walk);
      if (st.isSymbolicLink() || !st.isDirectory()) {
        throw new WorkspaceAuthError('Forbidden workspace path.', 403);
      }
    }

    const realPhysicalRoot = realpathSync(walk);
    if (!isStrictlyInside(realManagerRoot, realPhysicalRoot)) {
      throw new WorkspaceAuthError('Forbidden workspace path.', 403);
    }
    return realPhysicalRoot;
  } catch (err) {
    if (err instanceof WorkspaceAuthError) {
      throw err;
    }
    if (err instanceof WorkspaceNotFoundError) {
      cloudNotFound = true;
    } else if (err instanceof WorkspaceCorruptedError) {
      // Never leak workspaceId or internal paths when workspace metadata is corrupted
      throw new WorkspaceAuthError('Workspace metadata integrity error.', 500);
    } else if (err instanceof WorkspaceError) {
      throw new WorkspaceAuthError(err.message, err.statusCode);
    } else {
      // Never fall back to legacy path on unexpected infrastructure / FS / runtime errors
      throw new WorkspaceAuthError('Internal error while resolving workspace.', 500);
    }
  }

  if (!cloudNotFound) {
    throw new WorkspaceAuthError('Workspace not found.', 404);
  }

  // 2. Fallback to tenant directory layout (FASE 1.5 compatibility)
  const root = getWorkspacesRoot();
  if (!existsSync(root)) {
    throw new WorkspaceAuthError('Workspace not found.', 404);
  }
  const realRoot = realpathSync(root);

  const userRoot = path.resolve(realRoot, userId);
  if (!isStrictlyInside(realRoot, userRoot)) {
    throw new WorkspaceAuthError('Forbidden workspace path.', 403);
  }
  if (!existsSync(userRoot)) {
    throw new WorkspaceAuthError('Workspace not found.', 404);
  }
  const userStat = lstatSync(userRoot);
  if (userStat.isSymbolicLink() || !userStat.isDirectory()) {
    throw new WorkspaceAuthError('Forbidden workspace path.', 403);
  }
  const realUserRoot = realpathSync(userRoot);
  if (!isStrictlyInside(realRoot, realUserRoot)) {
    throw new WorkspaceAuthError('Forbidden workspace path.', 403);
  }

  const workspacePath = path.resolve(realUserRoot, workspaceId);
  if (!isStrictlyInside(realUserRoot, workspacePath)) {
    throw new WorkspaceAuthError('Forbidden workspace path.', 403);
  }
  let wsStat;
  try {
    wsStat = lstatSync(workspacePath);
  } catch {
    throw new WorkspaceAuthError('Workspace not found.', 404);
  }
  if (wsStat.isSymbolicLink() || !wsStat.isDirectory()) {
    throw new WorkspaceAuthError('Forbidden workspace path.', 403);
  }
  const realWorkspacePath = realpathSync(workspacePath);
  if (!isStrictlyInside(realUserRoot, realWorkspacePath)) {
    throw new WorkspaceAuthError('Forbidden workspace path.', 403);
  }

  return realWorkspacePath;
}

/**
 * Resolves a repository-relative path and guarantees neither the lexical path
 * nor any symlink along its chain escapes the canonical repository root.
 */
export function resolveContainedRepoPath(
  repoRoot: string,
  repoRelativePath: string,
  options: { rejectLeafSymlink?: boolean } = {}
): string {
  if (!isSafeRepoPath(repoRelativePath)) {
    throw new WorkspaceAuthError(`Invalid repository path: "${repoRelativePath}"`, 400);
  }

  const realRoot = realpathSync(repoRoot);
  const candidate = path.resolve(realRoot, repoRelativePath);
  if (!isStrictlyInside(realRoot, candidate)) {
    throw new WorkspaceAuthError('Forbidden path outside workspace.', 403);
  }

  const segments = repoRelativePath.split('/').filter(Boolean);
  let current = realRoot;
  for (let i = 0; i < segments.length; i += 1) {
    current = path.join(current, segments[i]);
    const isLeaf = i === segments.length - 1;
    let stat;
    try {
      stat = lstatSync(current);
    } catch {
      // Remaining segments do not exist on disk (e.g. deleted tracked file)
      break;
    }

    if (stat.isSymbolicLink()) {
      if (!isLeaf || options.rejectLeafSymlink) {
        throw new WorkspaceAuthError('Symlinks pointing outside or through directories are forbidden.', 403);
      }
      let resolvedTarget: string;
      try {
        resolvedTarget = realpathSync(current);
      } catch {
        // Broken symlink: do not allow reading or staging arbitrary dangling targets
        throw new WorkspaceAuthError('Broken or unresolved symlink is forbidden.', 403);
      }
      if (!isStrictlyInside(realRoot, resolvedTarget)) {
        throw new WorkspaceAuthError('Forbidden path outside workspace.', 403);
      }
    }
  }

  return candidate;
}

export function sanitizeGitErrorMessage(rawMessage: string, workspacePath?: string): string {
  let clean = rawMessage || 'Git operation failed';
  clean = clean.replace(/https?:\/\/[^\s'"]+/g, (url) => sanitizeGitRemoteUrl(url));
  clean = clean.replace(/ssh:\/\/[^\s'"]+/g, (url) => sanitizeGitRemoteUrl(url));
  if (workspacePath) {
    clean = clean.split(workspacePath).join('<workspace>');
  }
  const root = getWorkspacesRoot();
  clean = clean.split(root).join('<workspaces>');
  clean = clean.replace(/Command failed: git[^\n]*\n?/g, '').trim();
  return clean || 'Git operation failed';
}
