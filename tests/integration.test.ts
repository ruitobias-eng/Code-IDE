import { describe, expect, it } from 'vitest';
import { REMOTE_LANGUAGES, inferRemoteLanguageFromFilename } from '@/lib/languages';
import { signJwt, verifyJwt } from '@/lib/auth-utils';
import { checkRateLimit } from '@/lib/rate-limit';
import { deleteSharedSnippet, getSharedSnippet, saveSharedSnippet } from '@/lib/share-store';

describe('Integration Modules', () => {
  it('provides 20 supported remote languages and infers extensions', () => {
    expect(REMOTE_LANGUAGES.length).toBe(20);
    expect(inferRemoteLanguageFromFilename('main.py')).toBe('python');
    expect(inferRemoteLanguageFromFilename('lib.rs')).toBe('rust');
    expect(inferRemoteLanguageFromFilename('app.cpp')).toBe('cpp');
    expect(inferRemoteLanguageFromFilename('chip.v')).toBe('verilog');
    expect(inferRemoteLanguageFromFilename('README.md')).toBeNull();
  });

  it('signs and verifies JWTs and rejects tampered tokens', () => {
    const token = signJwt({ sub: 'user-1', email: 'dev@example.com' }, 3600);
    const decoded = verifyJwt(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.sub).toBe('user-1');
    expect(decoded?.email).toBe('dev@example.com');

    const tampered = `${token.slice(0, -4)}xxxx`;
    expect(verifyJwt(tampered)).toBeNull();
  });

  it('enforces rate limits per key', () => {
    const key = `test-key-${Date.now()}`;
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 10_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });

  it('saves, fetches, and deletes shared snippets', async () => {
    const id = `snip-${Date.now()}`;
    await saveSharedSnippet({
      id,
      title: 'hello.py',
      language: 'python',
      code: 'print("hello")',
      createdAt: new Date().toISOString(),
    });

    const fetched = await getSharedSnippet(id);
    expect(fetched?.code).toBe('print("hello")');
    expect(fetched?.language).toBe('python');

    const deleted = await deleteSharedSnippet(id);
    expect(deleted).toBe(true);
    expect(await getSharedSnippet(id)).toBeNull();
  });
});
