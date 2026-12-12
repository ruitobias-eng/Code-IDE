import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from '@/stores/editor.store';

describe('Editor Store (useEditorStore)', () => {
  beforeEach(() => {
    useEditorStore.setState({
      tabs: [],
      activeTabPath: null,
      secondaryTabPath: null,
      splitDirection: 'none',
      showLivePreview: false,
      buffers: {},
      closedHistory: [],
      cursorPosition: { line: 1, column: 1 },
      activeDiff: null,
      navigateRequest: null,
    });
  });

  it('opens files, tracks dirty buffers, and marks saved cleanly', () => {
    const store = useEditorStore.getState();
    store.openFile('src/App.tsx', 'const x = 1;', 'typescript');

    expect(useEditorStore.getState().tabs).toHaveLength(1);
    expect(useEditorStore.getState().activeTabPath).toBe('src/App.tsx');
    expect(useEditorStore.getState().tabs[0].isDirty).toBe(false);

    store.updateBuffer('src/App.tsx', 'const x = 2;', 'const x = 1;');
    expect(useEditorStore.getState().tabs[0].isDirty).toBe(true);
    expect(useEditorStore.getState().buffers['src/App.tsx']).toBe('const x = 2;');

    store.markSaved('src/App.tsx');
    expect(useEditorStore.getState().tabs[0].isDirty).toBe(false);
  });

  it('supports closing and reopening closed tabs', () => {
    const store = useEditorStore.getState();
    store.openFile('README.md', '# Hello', 'markdown');
    store.closeTab('README.md');

    expect(useEditorStore.getState().tabs).toHaveLength(0);
    expect(useEditorStore.getState().activeTabPath).toBeNull();

    store.reopenLastClosed();
    expect(useEditorStore.getState().tabs).toHaveLength(1);
    expect(useEditorStore.getState().activeTabPath).toBe('README.md');
  });

  it('manages Inline Diff proposals without mutating saved buffers prematurely', () => {
    const store = useEditorStore.getState();
    store.openFile('src/utils/format.ts', 'export const a = 1;', 'typescript');
    store.proposeInlineDiff({
      id: 'd-1',
      filePath: 'src/utils/format.ts',
      originalContent: 'export const a = 1;',
      proposedContent: 'export const a = 42;',
      summary: 'Update constant a',
      createdAt: 1000,
    });

    expect(useEditorStore.getState().activeDiff?.proposedContent).toBe('export const a = 42;');
    expect(useEditorStore.getState().buffers['src/utils/format.ts']).toBe('export const a = 1;');

    store.clearInlineDiff();
    expect(useEditorStore.getState().activeDiff).toBeNull();
  });
});
