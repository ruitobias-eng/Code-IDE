import { describe, expect, it, vi } from 'vitest';
import { executeAgentTool } from '@/core/agent/tools';
import type { AgentPermissions, FSNode } from '@/types/ide';

const sampleNodes: FSNode[] = [
  {
    id: 'p::src/App.tsx',
    projectId: 'p',
    name: 'App.tsx',
    path: 'src/App.tsx',
    parentPath: 'src',
    type: 'file',
    content: 'export function App() {\n  return <div>Hello</div>;\n}\n',
    language: 'typescript',
    updatedAt: 1000,
  },
  {
    id: 'p::package.json',
    projectId: 'p',
    name: 'package.json',
    path: 'package.json',
    parentPath: '',
    type: 'file',
    content: '{ "broken": ',
    language: 'json',
    updatedAt: 1000,
  },
];

const fullPermissions: AgentPermissions = {
  readFiles: true,
  editFiles: true,
  deleteFiles: false,
  runCommands: false,
  installPackages: false,
  accessNetwork: true,
  gitOperations: false,
};

describe('AI Agent Tools (executeAgentTool)', () => {
  it('reads files from live buffers/nodes and respects readFiles permission', () => {
    const okRes = executeAgentTool(
      { name: 'readFile', args: { path: 'src/App.tsx' } },
      {
        nodes: sampleNodes,
        buffers: { 'src/App.tsx': 'export const overridden = true;' },
        permissions: fullPermissions,
        onProposeDiff: vi.fn(),
        onSetDiagnostics: vi.fn(),
      }
    );
    expect(okRes.ok).toBe(true);
    expect(okRes.data.content).toBe('export const overridden = true;');

    const deniedRes = executeAgentTool(
      { name: 'readFile', args: { path: 'src/App.tsx' } },
      {
        nodes: sampleNodes,
        buffers: {},
        permissions: { ...fullPermissions, readFiles: false },
        onProposeDiff: vi.fn(),
        onSetDiagnostics: vi.fn(),
      }
    );
    expect(deniedRes.ok).toBe(false);
    expect(String(deniedRes.data.error)).toContain('Permission denied');
  });

  it('searches across workspace files and validates JSON diagnostics', () => {
    const onSetDiagnostics = vi.fn();
    const searchRes = executeAgentTool(
      { name: 'searchWorkspace', args: { query: 'Hello' } },
      {
        nodes: sampleNodes,
        buffers: {},
        permissions: fullPermissions,
        onProposeDiff: vi.fn(),
        onSetDiagnostics,
      }
    );
    expect(searchRes.ok).toBe(true);
    expect((searchRes.data.matches as unknown[]).length).toBe(1);

    const jsonRes = executeAgentTool(
      { name: 'validateJson', args: {} },
      {
        nodes: sampleNodes,
        buffers: {},
        permissions: fullPermissions,
        onProposeDiff: vi.fn(),
        onSetDiagnostics,
      }
    );
    expect(jsonRes.ok).toBe(false);
    expect(onSetDiagnostics).toHaveBeenCalledTimes(1);
    expect(onSetDiagnostics.mock.calls[0][0]).toHaveLength(1);
  });

  it('enforces editFiles permission before proposing an Inline Diff', () => {
    const onProposeDiff = vi.fn();
    const denied = executeAgentTool(
      {
        name: 'proposeDiff',
        args: { filePath: 'src/App.tsx', updatedContent: '// new', summary: 'test' },
      },
      {
        nodes: sampleNodes,
        buffers: {},
        permissions: { ...fullPermissions, editFiles: false },
        onProposeDiff,
        onSetDiagnostics: vi.fn(),
      }
    );
    expect(denied.ok).toBe(false);
    expect(onProposeDiff).not.toHaveBeenCalled();

    const allowed = executeAgentTool(
      {
        name: 'proposeDiff',
        args: { filePath: 'src/App.tsx', updatedContent: '// new', summary: 'Update App' },
      },
      {
        nodes: sampleNodes,
        buffers: {},
        permissions: fullPermissions,
        onProposeDiff,
        onSetDiagnostics: vi.fn(),
      }
    );
    expect(allowed.ok).toBe(true);
    expect(onProposeDiff).toHaveBeenCalledTimes(1);
  });
});
