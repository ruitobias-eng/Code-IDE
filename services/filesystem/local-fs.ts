import type { FSNode } from '@/types/ide';

export function inferLanguageFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.ts')) return 'typescript';
  if (lower.endsWith('.jsx')) return 'javascript';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) return 'javascript';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.scss')) return 'scss';
  if (lower.endsWith('.html')) return 'html';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.dart')) return 'dart';
  if (lower.endsWith('.kt')) return 'kotlin';
  if (lower.endsWith('.swift')) return 'swift';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'yaml';
  if (lower.endsWith('.xml') || lower.endsWith('.svg')) return 'xml';
  if (lower.endsWith('.sh')) return 'shell';
  if (lower.startsWith('.env')) return 'ini';
  return 'plaintext';
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

type PickerEntry = DirectoryPickerHandle | FilePickerHandle;

interface DirectoryPickerHandle {
  name: string;
  kind: 'directory';
  values(): AsyncIterableIterator<PickerEntry>;
}

interface FilePickerHandle {
  name: string;
  kind: 'file';
  getFile(): Promise<File>;
}

const IGNORED_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build', '.turbo']);

export async function openLocalDirectoryIntoNodes(projectId: string): Promise<{
  directoryName: string;
  nodes: FSNode[];
}> {
  if (!isFileSystemAccessSupported()) {
    throw new Error('File System Access API is not supported in this browser. Use ZIP/file import instead.');
  }

  const picker = (window as unknown as { showDirectoryPicker: () => Promise<DirectoryPickerHandle> })
    .showDirectoryPicker;
  const rootHandle = await picker();
  const nodes: FSNode[] = [];
  const now = Date.now();

  async function walk(dirHandle: DirectoryPickerHandle, parentPath: string, depth: number) {
    if (depth > 5) return;
    for await (const entry of dirHandle.values()) {
      if (entry.kind === 'directory') {
        if (IGNORED_DIRS.has(entry.name)) continue;
        const folderPath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
        nodes.push({
          id: `${projectId}::${folderPath}`,
          projectId,
          name: entry.name,
          path: folderPath,
          parentPath,
          type: 'folder',
          updatedAt: now,
        });
        await walk(entry, folderPath, depth + 1);
      } else if (entry.kind === 'file') {
        const file = await entry.getFile();
        if (file.size > 512 * 1024) continue; // skip binaries >512KB
        const filePath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
        const content = await file.text();
        nodes.push({
          id: `${projectId}::${filePath}`,
          projectId,
          name: entry.name,
          path: filePath,
          parentPath,
          type: 'file',
          content,
          language: inferLanguageFromFilename(entry.name),
          updatedAt: file.lastModified || now,
        });
      }
    }
  }

  await walk(rootHandle, '', 0);
  return { directoryName: rootHandle.name, nodes };
}
