import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import path from 'node:path';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { WorkspaceManager } from '@/services/workspace/WorkspaceManager';
import { resetDefaultWorkspaceManager } from '@/services/workspace/WorkspaceProvider';
import { GitManager } from '@/services/git/GitManager';
import { NodeGitAdapter } from '@/services/git/NodeGitAdapter';
import { resolveAuthorizedWorkspacePath } from '@/services/git/workspace-resolver';

const TEST_ROOT = path.join(process.cwd(), '.test-workspace-git');

describe('Cloud Workspace & Git Engine Integration', () => {
  let manager: WorkspaceManager;

  beforeEach(() => {
    process.env.WORKSPACES_ROOT = TEST_ROOT;
    resetDefaultWorkspaceManager();
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true, force: true });
    }
    mkdirSync(TEST_ROOT, { recursive: true });
    manager = new WorkspaceManager(TEST_ROOT);
  });

  afterEach(() => {
    delete process.env.WORKSPACES_ROOT;
    resetDefaultWorkspaceManager();
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true, force: true });
    }
  });

  it('executes full real Git workflow inside a Cloud Workspace and reflects WorkspaceManager edits', async () => {
    const ws = await manager.createWorkspace('alice', {
      name: 'Git Cloud App',
      framework: 'react-vite',
    });

    const physicalPath = manager.getPhysicalRoot('alice', ws.id, 'editor');
    const git = new GitManager(new NodeGitAdapter(physicalPath));

    await git.init();
    expect(await git.isRepository()).toBe(true);
    execFileSync('git', ['config', 'user.name', 'Vitest Tester'], { cwd: physicalPath });
    execFileSync('git', ['config', 'user.email', 'vitest@example.com'], { cwd: physicalPath });

    const initialFiles = await git.refreshStatus();
    expect(initialFiles.length).toBeGreaterThan(0);

    await git.stageAll();
    const commit = await git.commit('feat: initialize cloud workspace');
    expect(commit.hash).toBeDefined();

    // Create & rename via WorkspaceManager and confirm Git status stays accurate
    await manager.writeFile('alice', ws.id, 'src/CloudFeature.ts', 'export const cloud = true;\n');
    let postWriteFiles = await git.refreshStatus();
    expect(postWriteFiles.find((f) => f.path === 'src/CloudFeature.ts')?.state).toBe('untracked');

    await manager.renameFile('alice', ws.id, 'src/CloudFeature.ts', 'src/CloudSync.ts');
    postWriteFiles = await git.refreshStatus();
    expect(postWriteFiles.find((f) => f.path === 'src/CloudSync.ts')?.state).toBe('untracked');
    expect(postWriteFiles.find((f) => f.path === 'src/CloudFeature.ts')).toBeUndefined();

    await git.createBranch('feature/cloud-sync');
    await git.checkout('feature/cloud-sync');
    expect(await git.getCurrentBranch()).toBe('feature/cloud-sync');

    await git.stage('src/CloudSync.ts');
    await git.commit('feat(cloud): add CloudSync module');

    const log = await git.getLog(10);
    expect(log.length).toBe(2);
    expect(log[0].message).toBe('feat(cloud): add CloudSync module');
  });

  it('enforces RBAC roles through resolveAuthorizedWorkspacePath for Git access', async () => {
    const ws = await manager.createWorkspace('alice', { name: 'Shared Repo' });
    await manager.addCollaborator('alice', ws.id, 'bob', 'editor');
    await manager.addCollaborator('alice', ws.id, 'charlie', 'viewer');

    const alicePath = resolveAuthorizedWorkspacePath('alice', ws.id, 'editor');
    const bobPath = resolveAuthorizedWorkspacePath('bob', ws.id, 'editor');
    const charlieReadPath = resolveAuthorizedWorkspacePath('charlie', ws.id, 'viewer');

    expect(bobPath).toBe(alicePath);
    expect(charlieReadPath).toBe(alicePath);

    // Viewer cannot resolve for editor/mutating Git operations
    expect(() => resolveAuthorizedWorkspacePath('charlie', ws.id, 'editor')).toThrowError();
    // Outsider cannot resolve at all
    expect(() => resolveAuthorizedWorkspacePath('mallory', ws.id, 'viewer')).toThrowError();
  });
});
