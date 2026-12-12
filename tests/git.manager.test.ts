import { describe, expect, it, vi } from 'vitest';
import {
  GitManager,
  isSafeBranchName,
  isSafeRepoPath,
  sanitizeGitRemoteUrl,
} from '@/services/git/GitManager';
import type { GitAdapter } from '@/services/git/GitTypes';

function createMockGitAdapter(overrides: Partial<GitAdapter> = {}): GitAdapter {
  return {
    capabilities: { supportsLocalRepo: true, supportsRemote: false },
    isRepository: vi.fn(async () => true),
    init: vi.fn(async () => undefined),
    getCurrentBranch: vi.fn(async () => 'main'),
    listBranches: vi.fn(async () => ['main']),
    createBranch: vi.fn(async () => undefined),
    checkout: vi.fn(async () => undefined),
    getStatus: vi.fn(async () => [{ path: 'src/App.tsx', state: 'modified' as const, staged: false }]),
    stage: vi.fn(async () => undefined),
    stageAll: vi.fn(async () => undefined),
    unstage: vi.fn(async () => undefined),
    unstageAll: vi.fn(async () => undefined),
    getDiff: vi.fn(async () => '@@ -1 +1 @@\n-old\n+new'),
    commit: vi.fn(async (message) => ({
      hash: 'abc1234',
      message,
      author: 'Dev',
      date: '2026-12-11T00:00:00Z',
    })),
    getLog: vi.fn(async () => []),
    listRemotes: vi.fn(async () => [
      { name: 'origin', url: 'https://ghp_secretToken123@github.com/org/repo.git' },
    ]),
    ...overrides,
  };
}

describe('GitManager', () => {
  it('stages, stages all, unstages, unstages all, and rejects unsafe paths', async () => {
    const adapter = createMockGitAdapter();
    const git = new GitManager(adapter);

    await git.stage('src/App.tsx');
    expect(adapter.stage).toHaveBeenCalledWith('src/App.tsx');

    await git.stageAll();
    expect(adapter.stageAll).toHaveBeenCalledTimes(1);

    await git.unstage('src/App.tsx');
    expect(adapter.unstage).toHaveBeenCalledWith('src/App.tsx');

    await git.unstageAll();
    expect(adapter.unstageAll).toHaveBeenCalledTimes(1);

    for (const unsafe of [
      '',
      '../etc/passwd',
      'a/../../etc/passwd',
      '/abs/path.ts',
      '..\\..\\windows\\system32',
      'C:/secret.txt',
      '.git/config',
      'sub/.git/HEAD',
      './file.ts',
      'file\0name.ts',
      'file\nname.ts',
    ]) {
      expect(isSafeRepoPath(unsafe)).toBe(false);
      await expect(git.stage(unsafe)).rejects.toThrow(/Invalid repository path/);
    }
    await expect(git.getDiff('/abs/path.ts')).rejects.toThrow(/Invalid repository path/);
  });

  it('validates commit messages and rejects unsafe branch names including flag injection', async () => {
    const adapter = createMockGitAdapter();
    const git = new GitManager(adapter);

    await expect(git.commit('   ')).rejects.toThrow(/empty/);
    const commit = await git.commit('feat: initial');
    expect(commit.hash).toBe('abc1234');

    for (const badBranch of [
      '',
      'bad branch',
      '-f',
      '--orphan',
      '--upload-pack=evil',
      'feat..bar',
      'feat@{0}',
      '.hidden',
      'branch.lock',
      'a//b',
      '/leading',
      'trailing/',
      '@',
      'feat~1',
      'feat^2',
      'feat:ref',
      'feat*glob',
    ]) {
      expect(isSafeBranchName(badBranch)).toBe(false);
      await expect(git.createBranch(badBranch)).rejects.toThrow(/Invalid branch name/);
      await expect(git.checkout(badBranch)).rejects.toThrow(/Invalid branch name/);
    }

    await git.createBranch('feat/test-1.5');
    expect(adapter.createBranch).toHaveBeenCalledWith('feat/test-1.5');
    await git.checkout('feat/test-1.5');
    expect(adapter.checkout).toHaveBeenCalledWith('feat/test-1.5');
  });

  it('clamps commit log limits between 1 and 50', async () => {
    const adapter = createMockGitAdapter();
    const git = new GitManager(adapter);

    await git.getLog(500);
    expect(adapter.getLog).toHaveBeenLastCalledWith(50);
    await git.getLog(0);
    expect(adapter.getLog).toHaveBeenLastCalledWith(1);
    await git.getLog(-10);
    expect(adapter.getLog).toHaveBeenLastCalledWith(1);
  });

  it('sanitizes credentials from HTTPS, SSH, and SCP-style remote URLs', async () => {
    expect(sanitizeGitRemoteUrl('https://user:pass@github.com/org/repo.git')).toBe(
      'https://github.com/org/repo.git'
    );
    expect(sanitizeGitRemoteUrl('ssh://user:secret@git.example.com/org/repo.git')).toBe(
      'ssh://git.example.com/org/repo.git'
    );
    expect(sanitizeGitRemoteUrl('deploy:topsecret@github.com:org/repo.git')).toBe(
      'deploy@github.com:org/repo.git'
    );
    expect(sanitizeGitRemoteUrl('git@github.com:org/repo.git')).toBe('git@github.com:org/repo.git');

    const git = new GitManager(createMockGitAdapter());
    const remotes = await git.listRemotes();
    expect(remotes[0].url).toBe('https://github.com/org/repo.git');
    expect(remotes[0].url).not.toContain('ghp_secretToken123');
  });

  it('throws when remote push/pull is not supported', async () => {
    const git = new GitManager(createMockGitAdapter());
    await expect(git.push()).rejects.toThrow(/not supported/);
    await expect(git.pull()).rejects.toThrow(/not supported/);
  });

  it('cleans up status listeners on dispose', () => {
    const git = new GitManager(createMockGitAdapter());
    const calls: number[] = [];
    git.onStatusChange((files) => calls.push(files.length));
    git.dispose();
    expect(calls).toEqual([]);
  });
});
