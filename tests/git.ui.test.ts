import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SourceControlPanel } from '@/features/source-control/SourceControlPanel';
import { useGitStore } from '@/stores/git.store';

describe('SourceControlPanel UI binding to useGitStore', () => {
  beforeEach(() => {
    useGitStore.getState().clearConnection();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders in-memory workspace connection form when disconnected', () => {
    const html = renderToStaticMarkup(React.createElement(SourceControlPanel));
    expect(html).toContain('Git Workspace Connection');
    expect(html).toContain('Workspace ID');
    expect(html).toContain('Session Token');
    expect(html).toContain('Connect Workspace');
  });

  it('renders live Git branch controls, staging actions, diff controls, commits, remotes, and error banner', () => {
    useGitStore.setState({
      connection: { workspaceId: 'demo-repo', token: 'tok' },
      isRepository: true,
      branch: 'feat/e2e-audit',
      branches: ['main', 'feat/e2e-audit'],
      files: [
        { path: 'src/staged.ts', state: 'added', staged: true },
        { path: 'src/changed.ts', state: 'modified', staged: false },
      ],
      selectedFile: { path: 'src/staged.ts', staged: true },
      selectedDiff: {
        path: 'src/staged.ts',
        staged: true,
        diff: '+export const x = 1;',
        originalContent: '',
        modifiedContent: 'export const x = 1;\n',
        originalLabel: 'HEAD (not present)',
        modifiedLabel: 'Index (Staged)',
        isBinary: false,
        truncated: false,
      },
      log: [
        {
          hash: 'abcdef1234567890',
          message: 'feat: real git commit',
          author: 'Audit Engineer',
          date: '2026-12-11T12:00:00Z',
        },
      ],
      remotes: [{ name: 'origin', url: 'https://github.com/org/demo.git' }],
      error: 'Sample Git API error',
    });
    vi.spyOn(React, 'useSyncExternalStore').mockImplementation((_subscribe, getSnapshot) =>
      getSnapshot()
    );

    const html = renderToStaticMarkup(React.createElement(SourceControlPanel));
    expect(html).toContain('feat/e2e-audit');
    expect(html).toContain('demo-repo');
    expect(html).toContain('aria-label="Refresh"');
    expect(html).toContain('Checkout');
    expect(html).toContain('Create Branch');
    expect(html).toContain('Commit Staged (1)');
    expect(html).toContain('Staged Changes (1)');
    expect(html).toContain('Unstage All');
    expect(html).toContain('Changes (1)');
    expect(html).toContain('Stage All');
    expect(html).toContain('src/staged.ts');
    expect(html).toContain('src/changed.ts');
    expect(html).toContain('Open in Diff Editor');
    expect(html).toContain('feat: real git commit');
    expect(html).toContain('abcdef1');
    expect(html).toContain('https://github.com/org/demo.git');
    expect(html).toContain('Sample Git API error');
  });
});
