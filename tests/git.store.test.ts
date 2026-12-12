import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGitStore } from '@/stores/git.store';

describe('useGitStore (Source Control State)', () => {
  const opts = { workspaceId: 'my-app', token: 'jwt-token' };

  beforeEach(() => {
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
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('refreshes repository status and handles 401/403 errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          isRepository: true,
          branch: 'main',
          branches: ['main', 'dev'],
          files: [{ path: 'src/App.tsx', state: 'modified', staged: false }],
          log: [],
          remotes: [],
        }),
        { status: 200 }
      )
    );

    await useGitStore.getState().refresh(opts);
    expect(useGitStore.getState().isRepository).toBe(true);
    expect(useGitStore.getState().branch).toBe('main');
    expect(useGitStore.getState().files).toHaveLength(1);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Authentication required.' }), { status: 401 })
    );
    await useGitStore.getState().refresh(opts);
    expect(useGitStore.getState().error).toBe('Authentication required.');
  });

  it('validates empty commit messages and invalid branch names without calling API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const commitRes = await useGitStore.getState().commit(opts, '   ');
    expect(commitRes).toBeNull();
    expect(useGitStore.getState().error).toBe('Commit message cannot be empty.');

    const branchRes = await useGitStore.getState().createBranch(opts, '--bad-flag');
    expect(branchRes).toBe(false);
    expect(useGitStore.getState().error).toMatch(/Invalid branch name/);

    const checkoutRes = await useGitStore.getState().checkout(opts, '../escape');
    expect(checkoutRes).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('stages, stages all, unstages, unstages all, and fetches structured diff content', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ok: true, files: [{ path: 'a.ts', state: 'modified', staged: true }] }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            path: 'a.ts',
            staged: true,
            diff: '@@ -1 +1 @@\n-a\n+b',
            originalContent: 'a\n',
            modifiedContent: 'b\n',
            originalLabel: 'HEAD',
            modifiedLabel: 'Index (Staged)',
            isBinary: false,
            truncated: false,
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ok: true, files: [{ path: 'a.ts', state: 'modified', staged: false }] }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ok: true, files: [{ path: 'a.ts', state: 'modified', staged: true }] }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ok: true, files: [{ path: 'a.ts', state: 'modified', staged: false }] }),
          { status: 200 }
        )
      );

    await useGitStore.getState().stage(opts, 'a.ts');
    expect(useGitStore.getState().files[0].staged).toBe(true);

    await useGitStore.getState().fetchDiff(opts, 'a.ts', true);
    expect(useGitStore.getState().selectedDiff?.originalContent).toBe('a\n');
    expect(useGitStore.getState().selectedDiff?.modifiedContent).toBe('b\n');

    await useGitStore.getState().unstage(opts, 'a.ts');
    expect(useGitStore.getState().files[0].staged).toBe(false);

    await useGitStore.getState().stageAll(opts);
    expect(useGitStore.getState().files[0].staged).toBe(true);

    await useGitStore.getState().unstageAll(opts);
    expect(useGitStore.getState().files[0].staged).toBe(false);
  });

  it('stores connection strictly in memory and resets repository state on clearConnection', () => {
    useGitStore.getState().setConnection({ workspaceId: ' repo-1 ', token: ' tok-1 ' });
    expect(useGitStore.getState().connection).toEqual({ workspaceId: 'repo-1', token: 'tok-1' });

    useGitStore.setState({ isRepository: true, branch: 'main' });
    useGitStore.getState().clearConnection();
    expect(useGitStore.getState().connection).toBeNull();
    expect(useGitStore.getState().isRepository).toBe(false);
    expect(useGitStore.getState().branch).toBeNull();
  });
});
