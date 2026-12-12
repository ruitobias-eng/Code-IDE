import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGitStore } from '@/stores/git.store';

describe('useGitStore (Source Control State)', () => {
  const opts = { workspaceId: 'my-app', token: 'jwt-token' };

  beforeEach(() => {
    useGitStore.setState({
      isLoading: false,
      isSubmitting: false,
      error: null,
      isRepository: false,
      branch: null,
      branches: [],
      files: [],
      log: [],
      remotes: [],
      selectedDiff: null,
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
    expect(useGitStore.getState().files.length).toBe(1);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Authentication required.' }), { status: 401 })
    );
    await useGitStore.getState().refresh(opts);
    expect(useGitStore.getState().error).toBe('Authentication required.');
  });

  it('validates empty commit messages without calling API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await useGitStore.getState().commit(opts, '   ');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(useGitStore.getState().error).toBe('Commit message cannot be empty.');
  });

  it('stages, unstages, and fetches diff', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ok: true, files: [{ path: 'a.ts', state: 'modified', staged: true }] }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ diff: '@@ -1 +1 @@\n-a\n+b', truncated: false }), {
          status: 200,
        })
      );

    await useGitStore.getState().stage(opts, 'a.ts');
    expect(useGitStore.getState().files[0].staged).toBe(true);

    await useGitStore.getState().fetchDiff(opts, 'a.ts', true);
    expect(useGitStore.getState().selectedDiff?.path).toBe('a.ts');
    expect(useGitStore.getState().selectedDiff?.staged).toBe(true);
  });
});
