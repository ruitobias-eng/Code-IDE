import { describe, expect, it, vi } from 'vitest';
import { GitManager, sanitizeGitRemoteUrl } from '@/services/git/GitManager';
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
    unstage: vi.fn(async () => undefined),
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
  it('stages, unstages, and rejects path traversal', async () => {
    const adapter = createMockGitAdapter();
    const git = new GitManager(adapter);

    await git.stage('src/App.tsx');
    expect(adapter.stage).toHaveBeenCalledWith('src/App.tsx');

    await git.unstage('src/App.tsx');
    expect(adapter.unstage).toHaveBeenCalledWith('src/App.tsx');

    await expect(git.stage('../etc/passwd')).rejects.toThrow(/Invalid repository path/);
    await expect(git.getDiff('/abs/path.ts')).rejects.toThrow(/Invalid repository path/);
  });

  it('validates commit messages and branch names', async () => {
    const adapter = createMockGitAdapter();
    const git = new GitManager(adapter);

    await expect(git.commit('   ')).rejects.toThrow(/empty/);
    const commit = await git.commit('feat: initial');
    expect(commit.hash).toBe('abc1234');

    await expect(git.createBranch('bad branch')).rejects.toThrow(/Invalid branch name/);
    await git.createBranch('feat/test');
    expect(adapter.createBranch).toHaveBeenCalledWith('feat/test');
  });

  it('sanitizes credentials from remote URLs', async () => {
    expect(sanitizeGitRemoteUrl('https://user:pass@github.com/org/repo.git')).toBe(
      'https://github.com/org/repo.git'
    );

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
