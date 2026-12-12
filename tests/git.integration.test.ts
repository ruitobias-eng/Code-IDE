import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GitManager } from '@/services/git/GitManager';
import { NodeGitAdapter } from '@/services/git/NodeGitAdapter';

describe('NodeGitAdapter (Real Git Repository Integration)', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('initializes, stages, commits, diffs, and switches branches in a real repo', async () => {
    const repoDir = mkdtempSync(join(tmpdir(), 'code-ide-git-'));
    tempDirs.push(repoDir);

    const git = new GitManager(new NodeGitAdapter(repoDir));
    expect(await git.isRepository()).toBe(false);

    await git.init();
    expect(await git.isRepository()).toBe(true);

    // Configure local git identity for the temporary repo
    execFileSync('git', ['config', 'user.email', 'test@code-ide.local'], { cwd: repoDir });
    execFileSync('git', ['config', 'user.name', 'CODE IDE Test'], { cwd: repoDir });

    writeFileSync(join(repoDir, 'hello.txt'), 'v1\n', 'utf8');
    const untracked = await git.refreshStatus();
    expect(untracked.some((f) => f.path === 'hello.txt' && !f.staged)).toBe(true);

    await git.stage('hello.txt');
    const staged = await git.refreshStatus();
    expect(staged.some((f) => f.path === 'hello.txt' && f.staged)).toBe(true);

    const commit = await git.commit('chore: initial commit');
    expect(commit.message).toBe('chore: initial commit');
    expect(commit.hash.length).toBeGreaterThanOrEqual(7);

    const log = await git.getLog(5);
    expect(log.length).toBe(1);

    await git.createBranch('feat/demo');
    await git.checkout('feat/demo');
    expect(await git.getCurrentBranch()).toBe('feat/demo');
    expect(await git.listBranches()).toContain('feat/demo');
  });
});
