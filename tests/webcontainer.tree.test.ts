import { describe, expect, it } from 'vitest';
import { buildFileSystemTree } from '@/services/webcontainer/runtime';
import type { FSNode } from '@/types/ide';

describe('WebContainer FileSystemTree builder', () => {
  it('converts flat FSNode records into nested WebContainer FileSystemTree', () => {
    const nodes: FSNode[] = [
      { id: '1', projectId: 'p', name: 'src', path: 'src', parentPath: '', type: 'folder', updatedAt: 1 },
      {
        id: '2',
        projectId: 'p',
        name: 'index.ts',
        path: 'src/index.ts',
        parentPath: 'src',
        type: 'file',
        content: 'console.log(1);',
        updatedAt: 1,
      },
      {
        id: '3',
        projectId: 'p',
        name: 'package.json',
        path: 'package.json',
        parentPath: '',
        type: 'file',
        content: '{}',
        updatedAt: 1,
      },
    ];

    const tree = buildFileSystemTree(nodes);
    expect(tree['package.json']).toEqual({ file: { contents: '{}' } });
    expect(tree.src).toEqual({
      directory: {
        'index.ts': { file: { contents: 'console.log(1);' } },
      },
    });
  });
});
