import { beforeEach, describe, expect, it } from 'vitest';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { StorageError, normalizeStorageError } from '@/services/storage/indexeddb';

describe('FileSystem Integrity (useFileSystemStore)', () => {
  beforeEach(() => {
    useFileSystemStore.setState({
      isHydrated: true,
      activeProjectId: 'proj-test',
      nodes: [],
      expandedFolders: {},
      selectedPath: null,
      timelineByFile: {},
      lastPersistenceError: null,
    });
  });

  it('creates files and folders and prevents collisions', async () => {
    const store = useFileSystemStore.getState();
    const folder = await store.createNode('', 'src', 'folder');
    expect(folder?.path).toBe('src');

    const file = await store.createNode('src', 'App.tsx', 'file', 'export const App = () => null;');
    expect(file?.path).toBe('src/App.tsx');
    expect(file?.language).toBe('typescript');

    // Collision should return null
    const duplicate = await store.createNode('src', 'App.tsx', 'file', 'other');
    expect(duplicate).toBeNull();
  });

  it('rejects path traversal and invalid names', async () => {
    const store = useFileSystemStore.getState();
    expect(await store.createNode('', '../secret.txt', 'file')).toBeNull();
    expect(await store.createNode('', '..', 'folder')).toBeNull();
    expect(await store.createNode('', '.', 'folder')).toBeNull();
    expect(await store.createNode('', 'bad\0name.ts', 'file')).toBeNull();
  });

  it('renames a folder recursively and updates all descendant paths', async () => {
    const store = useFileSystemStore.getState();
    await store.createNode('', 'src', 'folder');
    await store.createNode('src', 'utils', 'folder');
    await store.createNode('src/utils', 'format.ts', 'file', 'export {}');

    const newPath = await store.renameNode('src', 'app');
    expect(newPath).toBe('app');

    const paths = useFileSystemStore.getState().nodes.map((n) => n.path);
    expect(paths).toContain('app');
    expect(paths).toContain('app/utils');
    expect(paths).toContain('app/utils/format.ts');
    expect(paths).not.toContain('src');
    expect(paths).not.toContain('src/utils/format.ts');
  });

  it('deletes a folder recursively without leaving orphan nodes', async () => {
    const store = useFileSystemStore.getState();
    await store.createNode('', 'src', 'folder');
    await store.createNode('src', 'index.ts', 'file', 'console.log(1)');
    await store.createNode('', 'README.md', 'file', '# Hello');

    await store.deleteNode('src');

    const paths = useFileSystemStore.getState().nodes.map((n) => n.path);
    expect(paths).toEqual(['README.md']);
  });

  it('normalizes QuotaExceededError into a user-friendly StorageError', () => {
    const err = normalizeStorageError({ name: 'QuotaExceededError', message: 'Quota exceeded' });
    expect(err).toBeInstanceOf(StorageError);
    expect(err.isQuotaExceeded).toBe(true);
    expect(err.message).toContain('IndexedDB');
  });
});
