import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/git/route';
import { signJwt } from '@/lib/auth-utils';
import { GitManager } from '@/services/git/GitManager';
import { MAX_DIFF_CHARS, NodeGitAdapter } from '@/services/git/NodeGitAdapter';
import { useGitStore } from '@/stores/git.store';

function resetGitStore() {
  useGitStore.setState({
    connection: null,
    isLoading: false,
    isSubmitting: false,
    error: null,
    isRepository: false,
    branch: null,
    branches: [],
    files: [],
    log: [],
    remotes: [],
    selectedFile: null,
    selectedDiff: null,
    lastCommit: null,
  });
}

function wireFetchToRouteHandlers() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const url = rawUrl.startsWith('http') ? rawUrl : `http://localhost:3000${rawUrl}`;
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);
    const req = new NextRequest(url, {
      method,
      headers,
      body: typeof init?.body === 'string' ? init.body : undefined,
    });
    return method === 'GET' ? GET(req) : POST(req);
  });
}

describe('NodeGitAdapter & Full Git Flow Integration (Real Git)', () => {
  const tempDirs: string[] = [];

  beforeEach(() => {
    resetGitStore();
  });

  afterEach(() => {
    delete process.env.WORKSPACES_ROOT;
    vi.restoreAllMocks();
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('initializes, stages, unstages on unborn HEAD, commits, diffs, and switches branches in a real repo', async () => {
    const repoDir = mkdtempSync(join(tmpdir(), 'code-ide-git-'));
    tempDirs.push(repoDir);

    const git = new GitManager(new NodeGitAdapter(repoDir));
    expect(await git.isRepository()).toBe(false);

    await git.init();
    expect(await git.isRepository()).toBe(true);
    expect(await git.getCurrentBranch()).toBeTruthy();

    execFileSync('git', ['config', 'user.email', 'test@code-ide.local'], { cwd: repoDir });
    execFileSync('git', ['config', 'user.name', 'CODE IDE Test'], { cwd: repoDir });

    writeFileSync(join(repoDir, 'hello.txt'), 'v1\n', 'utf8');
    const untracked = await git.refreshStatus();
    expect(untracked).toContainEqual({ path: 'hello.txt', state: 'untracked', staged: false });

    await git.stage('hello.txt');
    expect(await git.refreshStatus()).toContainEqual({
      path: 'hello.txt',
      state: 'added',
      staged: true,
    });

    // Unstage before first commit (unborn HEAD)
    await git.unstage('hello.txt');
    expect(await git.refreshStatus()).toContainEqual({
      path: 'hello.txt',
      state: 'untracked',
      staged: false,
    });

    await git.stage('hello.txt');
    const commit = await git.commit('chore: initial commit');
    expect(commit.message).toBe('chore: initial commit');
    expect(commit.hash.length).toBeGreaterThanOrEqual(7);

    const log = await git.getLog(5);
    expect(log).toHaveLength(1);

    await git.createBranch('feat/demo');
    await git.checkout('feat/demo');
    expect(await git.getCurrentBranch()).toBe('feat/demo');
    expect(await git.listBranches()).toContain('feat/demo');
  });

  // Spawns ~25 sequential real git CLI processes; 15s bound prevents Windows CI process-spawn slowness flakes
  it(
    'executes the complete end-to-end flow: useGitStore -> git-client -> /api/git -> workspace-resolver -> GitManager -> NodeGitAdapter -> real Git',
    async () => {
      const workspacesRoot = mkdtempSync(join(tmpdir(), 'code-ide-e2e-ws-'));
      tempDirs.push(workspacesRoot);
      process.env.WORKSPACES_ROOT = workspacesRoot;

      const userId = 'audit-user';
      const workspaceId = 'demo-repo';
      const repoDir = join(workspacesRoot, userId, workspaceId);
      mkdirSync(repoDir, { recursive: true });

      // 1. Initialize real Git repo and local committer identity
      execFileSync('git', ['init'], { cwd: repoDir });
      execFileSync('git', ['config', 'user.email', 'audit@code-ide.local'], { cwd: repoDir });
      execFileSync('git', ['config', 'user.name', 'Audit Engineer'], { cwd: repoDir });
      execFileSync('git', ['remote', 'add', 'origin', 'https://token:secret123@github.com/org/demo.git'], {
        cwd: repoDir,
      });

      const token = signJwt({ sub: userId }, 3600);
      const opts = { workspaceId, token };
      wireFetchToRouteHandlers();

      useGitStore.getState().setConnection(opts);

      // 2. Create files (including nested untracked file)
      mkdirSync(join(repoDir, 'src'), { recursive: true });
      writeFileSync(join(repoDir, 'src', 'app.ts'), 'export const version = 1;\n', 'utf8');
      writeFileSync(join(repoDir, 'notes.md'), 'initial note\n', 'utf8');

      // 3. Detect untracked files through store -> API
      expect(await useGitStore.getState().refresh(opts)).toBe(true);
      expect(useGitStore.getState().isRepository).toBe(true);
      expect(useGitStore.getState().remotes).toEqual([
        { name: 'origin', url: 'https://github.com/org/demo.git' },
      ]);
      expect(useGitStore.getState().files).toEqual(
        expect.arrayContaining([
          { path: 'src/app.ts', state: 'untracked', staged: false },
          { path: 'notes.md', state: 'untracked', staged: false },
        ])
      );

      // Inspect untracked file diff content for Monaco Diff Editor
      const untrackedDiff = await useGitStore.getState().fetchDiff(opts, 'src/app.ts', false);
      expect(untrackedDiff?.originalContent).toBe('');
      expect(untrackedDiff?.modifiedContent).toBe('export const version = 1;\n');
      expect(untrackedDiff?.isBinary).toBe(false);

      // 4. Stage single file & Stage All & Unstage All
      expect(await useGitStore.getState().stage(opts, 'src/app.ts')).toBe(true);
      expect(useGitStore.getState().files).toContainEqual({
        path: 'src/app.ts',
        state: 'added',
        staged: true,
      });

      // 5. Query staged diff
      const stagedDiff = await useGitStore.getState().fetchDiff(opts, 'src/app.ts', true);
      expect(stagedDiff?.staged).toBe(true);
      expect(stagedDiff?.originalContent).toBe('');
      expect(stagedDiff?.modifiedContent).toBe('export const version = 1;\n');
      expect(stagedDiff?.diff).toContain('+export const version = 1;');

      // Verify Stage All and Unstage All
      expect(await useGitStore.getState().stageAll(opts)).toBe(true);
      expect(useGitStore.getState().files.every((f) => f.staged)).toBe(true);
      expect(await useGitStore.getState().unstageAll(opts)).toBe(true);
      expect(useGitStore.getState().files.every((f) => !f.staged)).toBe(true);

      // 6. Stage all and create initial commit
      expect(await useGitStore.getState().stageAll(opts)).toBe(true);
      const createdCommit = await useGitStore.getState().commit(opts, 'feat: initial workspace files');
      expect(createdCommit?.message).toBe('feat: initial workspace files');
      expect(useGitStore.getState().files).toHaveLength(0);
      expect(useGitStore.getState().log).toHaveLength(1);
      expect(useGitStore.getState().log[0].message).toBe('feat: initial workspace files');

      // 7. Modify tracked file
      writeFileSync(join(repoDir, 'src', 'app.ts'), 'export const version = 2;\n', 'utf8');
      await useGitStore.getState().refresh(opts);
      expect(useGitStore.getState().files).toContainEqual({
        path: 'src/app.ts',
        state: 'modified',
        staged: false,
      });

      // 8. Query unstaged diff with real original and modified content
      const unstagedDiff = await useGitStore.getState().fetchDiff(opts, 'src/app.ts', false);
      expect(unstagedDiff?.staged).toBe(false);
      expect(unstagedDiff?.originalContent).toBe('export const version = 1;\n');
      expect(unstagedDiff?.modifiedContent).toBe('export const version = 2;\n');
      expect(unstagedDiff?.diff).toContain('-export const version = 1;');
      expect(unstagedDiff?.diff).toContain('+export const version = 2;');

      // Stage modified file and modify again to verify staged vs unstaged separation
      await useGitStore.getState().stage(opts, 'src/app.ts');
      writeFileSync(join(repoDir, 'src', 'app.ts'), 'export const version = 3;\n', 'utf8');
      const stagedV2 = await useGitStore.getState().fetchDiff(opts, 'src/app.ts', true);
      const unstagedV3 = await useGitStore.getState().fetchDiff(opts, 'src/app.ts', false);
      expect(stagedV2?.originalContent).toBe('export const version = 1;\n');
      expect(stagedV2?.modifiedContent).toBe('export const version = 2;\n');
      expect(unstagedV3?.originalContent).toBe('export const version = 2;\n');
      expect(unstagedV3?.modifiedContent).toBe('export const version = 3;\n');

      // Binary file diff detection (real bytes containing NUL)
      writeFileSync(join(repoDir, 'pixel.bin'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02]));
      const binaryDiff = await useGitStore.getState().fetchDiff(opts, 'pixel.bin', false);
      expect(binaryDiff?.isBinary).toBe(true);
      expect(binaryDiff?.originalContent).toBe('');
      expect(binaryDiff?.modifiedContent).toBe('');

      // Deleted tracked file diff
      unlinkSync(join(repoDir, 'notes.md'));
      const deletedDiff = await useGitStore.getState().fetchDiff(opts, 'notes.md', false);
      expect(deletedDiff?.originalContent).toBe('initial note\n');
      expect(deletedDiff?.modifiedContent).toBe('');

      // Non-existent file diff returns error & clears selectedDiff
      const missingDiff = await useGitStore.getState().fetchDiff(opts, 'does-not-exist.ts', false);
      expect(missingDiff).toBeNull();
      expect(useGitStore.getState().error).toMatch(/not found/i);

      // Oversized diff truncation guard
      writeFileSync(join(repoDir, 'large.txt'), `${'a'.repeat(100)}\n`.repeat(800), 'utf8');
      const largeDiff = await useGitStore.getState().fetchDiff(opts, 'large.txt', false);
      expect(largeDiff?.truncated).toBe(true);
      expect((largeDiff?.diff.length ?? 0)).toBeLessThanOrEqual(MAX_DIFF_CHARS);

      // Commit pending changes cleanly before branching check
      await useGitStore.getState().stageAll(opts);
      await useGitStore.getState().commit(opts, 'chore: update app and fixtures');

      // 9. Create branch
      expect(await useGitStore.getState().createBranch(opts, 'feat/e2e-audit')).toBe(true);
      expect(useGitStore.getState().branches).toContain('feat/e2e-audit');

      // 10. Checkout branch
      expect(await useGitStore.getState().checkout(opts, 'feat/e2e-audit')).toBe(true);
      expect(useGitStore.getState().branch).toBe('feat/e2e-audit');

      // Checkout missing branch reports error cleanly
      expect(await useGitStore.getState().checkout(opts, 'feat/missing-branch')).toBe(false);
      expect(useGitStore.getState().error).toMatch(/does not exist/i);

      // 11. Verify commit history through store
      expect(await useGitStore.getState().refresh(opts)).toBe(true);
      expect(useGitStore.getState().log.map((c) => c.message)).toEqual([
        'chore: update app and fixtures',
        'feat: initial workspace files',
      ]);
    },
    15_000
  );

  // Spawns ~15 sequential real git CLI processes; 15s bound prevents Windows CI process-spawn slowness flakes
  it(
    'strictly validates the 15-step user audit sequence against real Git and verifies disk state',
    async () => {
      const workspacesRoot = mkdtempSync(join(tmpdir(), 'code-ide-15-steps-'));
      tempDirs.push(workspacesRoot);
      process.env.WORKSPACES_ROOT = workspacesRoot;

      const userId = 'auditor-15';
      const workspaceId = 'checklist-repo';
      const repoDir = join(workspacesRoot, userId, workspaceId);
      mkdirSync(repoDir, { recursive: true });

      execFileSync('git', ['init', '-b', 'main'], { cwd: repoDir });
      execFileSync('git', ['config', 'user.email', 'auditor@code-ide.local'], { cwd: repoDir });
      execFileSync('git', ['config', 'user.name', 'Auditor 15'], { cwd: repoDir });

      const token = signJwt({ sub: userId }, 3600);
      const opts = { workspaceId, token };
      wireFetchToRouteHandlers();

      // 1. Abrir workspace
      useGitStore.getState().setConnection(opts);
      expect(useGitStore.getState().connection).toEqual(opts);

      // 2. Detectar repositório
      expect(await useGitStore.getState().refresh(opts)).toBe(true);
      expect(useGitStore.getState().isRepository).toBe(true);

      // 3. Consultar branch atual
      expect(useGitStore.getState().branch).toBe('main');

      // 4. Criar arquivo pelo filesystem
      writeFileSync(join(repoDir, 'hello.txt'), 'line 1\n', 'utf8');

      // 5. Detectar arquivo untracked
      await useGitStore.getState().refresh(opts);
      expect(useGitStore.getState().files).toContainEqual({
        path: 'hello.txt',
        state: 'untracked',
        staged: false,
      });

      // 6. Executar Stage
      expect(await useGitStore.getState().stage(opts, 'hello.txt')).toBe(true);

      // 7. Confirmar arquivo staged
      expect(useGitStore.getState().files).toContainEqual({
        path: 'hello.txt',
        state: 'added',
        staged: true,
      });

      // 8. Consultar diff
      const stagedDiff = await useGitStore.getState().fetchDiff(opts, 'hello.txt', true);
      expect(stagedDiff?.staged).toBe(true);
      expect(stagedDiff?.diff).toContain('+line 1');
      expect(stagedDiff?.originalContent).toBe('');
      expect(stagedDiff?.modifiedContent).toBe('line 1\n');

      // 9. Criar commit
      const commit = await useGitStore.getState().commit(opts, 'feat: add hello.txt');
      expect(commit).not.toBeNull();
      expect(commit?.hash).toMatch(/^[0-9a-f]{7,40}$/);

      // 10. Consultar histórico
      expect(useGitStore.getState().log.length).toBeGreaterThanOrEqual(1);
      expect(useGitStore.getState().log[0].message).toBe('feat: add hello.txt');

      // 11. Criar branch
      expect(await useGitStore.getState().createBranch(opts, 'feat/fase-1.5-validation')).toBe(true);
      expect(useGitStore.getState().branches).toContain('feat/fase-1.5-validation');

      // 12. Alternar branch
      expect(await useGitStore.getState().checkout(opts, 'feat/fase-1.5-validation')).toBe(true);
      expect(useGitStore.getState().branch).toBe('feat/fase-1.5-validation');
      const realGitBranch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
        cwd: repoDir,
      }).toString().trim();
      expect(realGitBranch).toBe('feat/fase-1.5-validation');

      // 13. Criar nova alteração
      writeFileSync(join(repoDir, 'hello.txt'), 'line 1\nline 2 (modified)\n', 'utf8');
      await useGitStore.getState().refresh(opts);
      expect(useGitStore.getState().files).toContainEqual({
        path: 'hello.txt',
        state: 'modified',
        staged: false,
      });

      // Stage it first, then unstage
      expect(await useGitStore.getState().stage(opts, 'hello.txt')).toBe(true);
      expect(useGitStore.getState().files).toContainEqual({
        path: 'hello.txt',
        state: 'modified',
        staged: true,
      });

      // 14. Executar Unstage
      expect(await useGitStore.getState().unstage(opts, 'hello.txt')).toBe(true);

      // 15. Confirmar status final
      await useGitStore.getState().refresh(opts);
      expect(useGitStore.getState().files).toContainEqual({
        path: 'hello.txt',
        state: 'modified',
        staged: false,
      });

      // Verify real git CLI matches
      const porcelain = execFileSync('git', ['status', '--porcelain'], { cwd: repoDir }).toString();
      expect(porcelain.trim()).toBe('M hello.txt');
    },
    15_000
  );
});
