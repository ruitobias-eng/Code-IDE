'use client';

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Check,
  ChevronRight,
  Columns2,
  Eye,
  FilePlus,
  FolderOpen,
  Lock,
  Pin,
  Play,
  Rows2,
  Save,
  Share2,
  Undo2,
  X,
} from 'lucide-react';
import { useEditorStore } from '@/stores/editor.store';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useSettingsStore } from '@/stores/settings.store';
import { useTerminalStore } from '@/stores/terminal.store';
import { FileIcon } from '@/components/common/FileIcon';
import { ContextMenu, type ContextMenuItem } from '@/components/menus/ContextMenu';
import { LivePreviewPane } from '@/features/preview/LivePreviewPane';
import { isFileSystemAccessSupported, openLocalDirectoryIntoNodes } from '@/services/filesystem/local-fs';
import { syncFileToWebContainer } from '@/services/webcontainer/runtime';
import { inferRemoteLanguageFromFilename } from '@/lib/languages';
import type { ExecuteResponse, ShareResponse } from '@/types/integration';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false });
const MonacoDiffEditor = dynamic(
  () => import('@monaco-editor/react').then((mod) => mod.DiffEditor),
  { ssr: false }
);

export const EditorWorkspace: React.FC = () => {
  const {
    tabs,
    activeTabPath,
    secondaryTabPath,
    splitDirection,
    showLivePreview,
    buffers,
    activeDiff,
    navigateRequest,
    openFile,
    closeTab,
    closeOtherTabs,
    closeTabsToRight,
    setActiveTab,
    togglePinTab,
    toggleReadOnlyTab,
    reorderTabs,
    updateBuffer,
    markSaved,
    setSplitDirection,
    toggleLivePreview,
    setCursorPosition,
    clearInlineDiff,
  } = useEditorStore();

  const { nodes, saveFileContent, createNode, importLocalDirectoryProject } = useFileSystemStore();
  const { theme, fontSize, tabSize, wordWrap, minimap, lineNumbers, autoSave } =
    useSettingsStore();
  const { appendOutput } = useTerminalStore();

  const [dragTabPath, setDragTabPath] = useState<string | null>(null);
  const [isRunningRemote, setIsRunningRemote] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [tabMenu, setTabMenu] = useState<{ x: number; y: number; path: string } | null>(null);

  // Store minimal editor ref for cursor jumps
  const editorInstanceRef = useRef<{
    revealLineInCenter: (line: number) => void;
    setPosition: (pos: { lineNumber: number; column: number }) => void;
    focus: () => void;
  } | null>(null);

  const activeTab = tabs.find((t) => t.path === activeTabPath) ?? null;
  const secondaryTab = tabs.find((t) => t.path === secondaryTabPath) ?? null;
  const activeNode = nodes.find((n) => n.path === activeTabPath);

  const monacoTheme =
    theme === 'light-modern' ? 'vs' : theme === 'high-contrast' ? 'hc-black' : 'vs-dark';

  const handleSaveActive = async () => {
    if (!activeTab) return;
    const content = buffers[activeTab.path] ?? activeNode?.content ?? '';
    await saveFileContent(activeTab.path, content, 'user', 'Saved file');
    await syncFileToWebContainer(activeTab.path, content).catch(() => undefined);
    markSaved(activeTab.path);
  };

  // Auto-save debounce when enabled
  useEffect(() => {
    if (!autoSave || !activeTab || !activeTab.isDirty) return;
    const timer = setTimeout(() => {
      void handleSaveActive();
    }, 900);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSave, activeTab?.path, activeTab?.isDirty, buffers[activeTab?.path ?? '']]);

  // Global Ctrl+S save shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveActive();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab?.path, buffers]);

  // Handle jump-to-line requests from Outline / Search / Problems
  useEffect(() => {
    if (!navigateRequest || !editorInstanceRef.current) return;
    if (navigateRequest.path !== activeTabPath) return;
    editorInstanceRef.current.revealLineInCenter(navigateRequest.line);
    editorInstanceRef.current.setPosition({
      lineNumber: navigateRequest.line,
      column: navigateRequest.column,
    });
    editorInstanceRef.current.focus();
  }, [navigateRequest, activeTabPath]);

  const handleAcceptDiff = async () => {
    if (!activeDiff) return;
    await saveFileContent(
      activeDiff.filePath,
      activeDiff.proposedContent,
      'ai',
      'Accepted AI Inline Diff'
    );
    await syncFileToWebContainer(activeDiff.filePath, activeDiff.proposedContent).catch(() => undefined);
    updateBuffer(activeDiff.filePath, activeDiff.proposedContent, activeDiff.proposedContent);
    markSaved(activeDiff.filePath);
    clearInlineDiff();
  };

  const handleRejectDiff = () => {
    clearInlineDiff();
  };

  const getTabContextItems = (path: string): ContextMenuItem[] => {
    const tab = tabs.find((t) => t.path === path);
    return [
      { id: 'close', label: 'Close', onClick: () => closeTab(path) },
      { id: 'close-others', label: 'Close Others', onClick: () => closeOtherTabs(path) },
      { id: 'close-right', label: 'Close to the Right', onClick: () => closeTabsToRight(path) },
      {
        id: 'pin',
        label: tab?.isPinned ? 'Unpin Tab' : 'Pin Tab',
        dividerBefore: true,
        onClick: () => togglePinTab(path),
      },
      {
        id: 'readonly',
        label: tab?.isReadOnly ? 'Make Writable' : 'Mark Read-Only',
        onClick: () => toggleReadOnlyTab(path),
      },
      {
        id: 'split-right',
        label: 'Split Right',
        dividerBefore: true,
        onClick: () => setSplitDirection('vertical', path),
      },
      {
        id: 'split-down',
        label: 'Split Down',
        onClick: () => setSplitDirection('horizontal', path),
      },
    ];
  };

  const showDiffForActive = Boolean(activeDiff && activeTab && activeDiff.filePath === activeTab.path);

  const handleCreateQuickFile = async () => {
    const created = await createNode('', `untitled-${Date.now().toString().slice(-4)}.ts`, 'file', '// New TypeScript file\n');
    if (created) openFile(created.path, created.content ?? '', created.language);
  };

  const handleOpenLocalFolder = async () => {
    try {
      const res = await openLocalDirectoryIntoNodes(`local-${Date.now()}`);
      await importLocalDirectoryProject(res.directoryName, res.nodes);
      appendOutput('Application', 'info', `Opened local directory "${res.directoryName}".`);
    } catch (err) {
      appendOutput('Application', 'warn', err instanceof Error ? err.message : 'Folder open cancelled.');
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0" style={{ backgroundColor: 'var(--ide-editor)' }}>
      {/* Tabs Bar */}
      <div
        className="flex items-center justify-between border-b shrink-0 h-9"
        style={{ borderColor: 'var(--ide-border)', backgroundColor: 'var(--ide-sidebar)' }}
      >
        <div className="flex items-center overflow-x-auto h-full min-w-0">
          {tabs.map((tab) => {
            const isActive = tab.path === activeTabPath;
            return (
              <div
                key={tab.path}
                draggable
                onDragStart={() => setDragTabPath(tab.path)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragTabPath) {
                    reorderTabs(dragTabPath, tab.path);
                    setDragTabPath(null);
                  }
                }}
                onClick={() => setActiveTab(tab.path)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setTabMenu({ x: e.clientX, y: e.clientY, path: tab.path });
                }}
                style={{
                  backgroundColor: isActive ? 'var(--ide-editor)' : 'transparent',
                  borderColor: 'var(--ide-border)',
                }}
                className={`group flex items-center gap-2 h-full px-3 border-r text-xs cursor-pointer whitespace-nowrap shrink-0 border-t-2 ${
                  isActive ? 'border-t-[var(--ide-accent)]' : 'border-t-transparent opacity-70 hover:opacity-100'
                }`}
              >
                <FileIcon name={tab.name} type="file" className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.name}</span>
                {tab.isPinned && <Pin className="w-3 h-3 opacity-60" />}
                {tab.isReadOnly && <Lock className="w-3 h-3 opacity-60" />}
                {tab.isDirty && <span className="text-[10px]" title="Unsaved">●</span>}
                <button
                  type="button"
                  title="Close Tab"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.path);
                  }}
                  className="p-0.5 opacity-60 hover:opacity-100"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Editor Toolbar Actions */}
        <div className="flex items-center gap-1 px-2 shrink-0">
          {activeTab && activeTab.isDirty && (
            <button
              type="button"
              title="Save (Ctrl+S)"
              onClick={() => void handleSaveActive()}
              className="p-1 hover:bg-[var(--ide-hover)] text-sky-400"
            >
              <Save className="w-3.5 h-3.5" />
            </button>
          )}
          {activeTab && (
            <>
              <button
                type="button"
                title={isRunningRemote ? 'Running...' : 'Run Remote (Multi-language)'}
                disabled={isRunningRemote}
                onClick={async () => {
                  const lang = inferRemoteLanguageFromFilename(activeTab.name) ?? 'python';
                  const code = buffers[activeTab.path] ?? '';
                  setIsRunningRemote(true);
                  try {
                    const res = await fetch('/api/execute', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ language: lang, code }),
                    });
                    const data = (await res.json()) as ExecuteResponse;
                    appendOutput(
                      'Tasks',
                      data.exitCode === 0 ? 'info' : 'error',
                      `[Remote Run: ${data.language || lang}] (${data.executionTimeMs ?? 0}ms, exit ${data.exitCode})\n${data.stdout || ''}${data.stderr ? `\n[stderr]\n${data.stderr}` : ''}\n`
                    );
                  } catch (err) {
                    appendOutput(
                      'Tasks',
                      'error',
                      `[Remote Run Error] ${err instanceof Error ? err.message : 'Failed'}\n`
                    );
                  } finally {
                    setIsRunningRemote(false);
                  }
                }}
                className="p-1 hover:bg-[var(--ide-hover)] text-emerald-400 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title={shareCopied ? 'Link copied!' : 'Share Snippet'}
                onClick={async () => {
                  const code = buffers[activeTab.path] ?? '';
                  try {
                    const res = await fetch('/api/share', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        title: activeTab.name,
                        language: activeTab.language,
                        code,
                      }),
                    });
                    if (res.ok) {
                      const data = (await res.json()) as ShareResponse;
                      await navigator.clipboard?.writeText(data.url);
                      setShareCopied(true);
                      setTimeout(() => setShareCopied(false), 2000);
                    }
                  } catch {
                    // ignore clipboard/network errors silently
                  }
                }}
                className={`p-1 hover:bg-[var(--ide-hover)] ${shareCopied ? 'text-emerald-400' : ''}`}
              >
                {shareCopied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              </button>
            </>
          )}
          <button
            type="button"
            title="Toggle Live Preview"
            onClick={toggleLivePreview}
            className={`p-1 hover:bg-[var(--ide-hover)] ${showLivePreview ? 'text-[var(--ide-accent)]' : ''}`}
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Split Editor Right"
            onClick={() =>
              setSplitDirection(splitDirection === 'vertical' && !showLivePreview ? 'none' : 'vertical')
            }
            className={`p-1 hover:bg-[var(--ide-hover)] ${
              splitDirection === 'vertical' && !showLivePreview ? 'text-[var(--ide-accent)]' : ''
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Split Editor Down"
            onClick={() =>
              setSplitDirection(splitDirection === 'horizontal' && !showLivePreview ? 'none' : 'horizontal')
            }
            className={`p-1 hover:bg-[var(--ide-hover)] ${
              splitDirection === 'horizontal' && !showLivePreview ? 'text-[var(--ide-accent)]' : ''
            }`}
          >
            <Rows2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Breadcrumbs */}
      {activeTab && (
        <div
          className="flex items-center gap-1 px-3 py-1 border-b text-[11px] opacity-75 shrink-0 overflow-x-auto"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          {activeTab.path.split('/').map((segment, idx, arr) => (
            <React.Fragment key={`${segment}-${idx}`}>
              <span className="whitespace-nowrap">{segment}</span>
              {idx < arr.length - 1 && <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />}
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Inline / Git Diff Action Bar */}
      {showDiffForActive && activeDiff && (
        <div
          className="flex items-center justify-between gap-3 px-3 py-1.5 border-b text-xs shrink-0"
          style={{
            borderColor: 'var(--ide-accent)',
            backgroundColor: 'var(--ide-elevated)',
          }}
        >
          <div className="truncate font-medium flex items-center gap-2 min-w-0">
            <span className="truncate">
              {activeDiff.mode === 'git-diff'
                ? `Git Diff (${activeDiff.staged ? 'Staged' : 'Unstaged'}): `
                : 'Inline Diff Review: '}
              <span className="opacity-80">{activeDiff.filePath}</span>
            </span>
            {activeDiff.mode === 'git-diff' && activeDiff.originalLabel && activeDiff.modifiedLabel && (
              <span className="text-[10px] opacity-65 font-mono-tabular whitespace-nowrap shrink-0">
                {activeDiff.originalLabel} → {activeDiff.modifiedLabel}
              </span>
            )}
            {activeDiff.truncated && (
              <span className="text-[10px] text-amber-400 font-mono-tabular whitespace-nowrap shrink-0">
                truncated
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {activeDiff.mode === 'git-diff' ? (
              <button
                type="button"
                onClick={handleRejectDiff}
                className="flex items-center gap-1 px-2.5 py-1 border hover:bg-[var(--ide-hover)] text-[11px]"
                style={{ borderColor: 'var(--ide-border)' }}
              >
                <X className="w-3.5 h-3.5" />
                Close Diff
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleAcceptDiff}
                  className="flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px]"
                >
                  <Check className="w-3.5 h-3.5" />
                  Keep
                </button>
                <button
                  type="button"
                  onClick={handleRejectDiff}
                  className="flex items-center gap-1 px-2.5 py-1 border hover:bg-[var(--ide-hover)] text-[11px]"
                  style={{ borderColor: 'var(--ide-border)' }}
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Undo
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Main Editor + Optional Split Viewport */}
      <div
        className={`flex-1 flex min-h-0 overflow-hidden ${
          splitDirection === 'horizontal' ? 'flex-col' : 'flex-row'
        }`}
      >
        {/* Primary Editor Pane */}
        <div className="flex-1 min-w-0 min-h-0 h-full relative">
          {!activeTab ? (
            <div className="flex flex-col items-center justify-center h-full p-6 text-center space-y-4">
              <div className="space-y-1">
                <h1 className="text-xl font-semibold tracking-tight">CODE IDE</h1>
                <p className="text-xs opacity-65 max-w-md">
                  Select a file in the Explorer or use an action below to start editing. All changes persist in IndexedDB.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleCreateQuickFile}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-white"
                  style={{ backgroundColor: 'var(--ide-accent)' }}
                >
                  <FilePlus className="w-3.5 h-3.5" />
                  New File
                </button>
                {isFileSystemAccessSupported() && (
                  <button
                    type="button"
                    onClick={handleOpenLocalFolder}
                    className="flex items-center gap-1.5 px-3 py-1.5 border hover:bg-[var(--ide-hover)]"
                    style={{ borderColor: 'var(--ide-border)' }}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Open Local Folder
                  </button>
                )}
              </div>
            </div>
          ) : showDiffForActive && activeDiff ? (
            activeDiff.isBinary ? (
              <div className="flex flex-col items-center justify-center h-full p-6 text-center space-y-2 text-xs">
                <div className="font-semibold">Binary File Diff Unavailable</div>
                <p className="opacity-70 max-w-md font-mono-tabular">
                  {activeDiff.filePath} ({activeDiff.originalLabel ?? 'Original'} → {activeDiff.modifiedLabel ?? 'Modified'})
                </p>
                <p className="opacity-60 max-w-md">
                  Git detected binary content for this file, so side-by-side text comparison is disabled.
                </p>
              </div>
            ) : (
              <MonacoDiffEditor
                height="100%"
                language={activeTab.language}
                theme={monacoTheme}
                original={activeDiff.originalContent}
                modified={activeDiff.proposedContent}
                keepCurrentOriginalModel
                keepCurrentModifiedModel
                options={{
                  readOnly: true,
                  fontSize,
                  renderSideBySide: true,
                  automaticLayout: true,
                  scrollBeyondLastLine: false,
                  minimap: { enabled: minimap },
                }}
              />
            )
          ) : (
            <MonacoEditor
              height="100%"
              path={activeTab.path}
              language={activeTab.language}
              theme={monacoTheme}
              value={buffers[activeTab.path] ?? activeNode?.content ?? ''}
              onChange={(val) => {
                if (val !== undefined) {
                  updateBuffer(activeTab.path, val, activeNode?.content ?? '');
                }
              }}
              onMount={(editor) => {
                editorInstanceRef.current = editor;
                editor.onDidChangeCursorPosition((ev) => {
                  setCursorPosition(ev.position.lineNumber, ev.position.column);
                });
              }}
              options={{
                fontSize,
                tabSize,
                wordWrap,
                lineNumbers,
                readOnly: Boolean(activeTab.isReadOnly),
                minimap: { enabled: minimap },
                automaticLayout: true,
                scrollBeyondLastLine: false,
                fontFamily: 'var(--font-mono), JetBrains Mono, monospace',
              }}
            />
          )}
        </div>

        {/* Secondary Split Pane (Live Preview OR Second File) */}
        {(showLivePreview || splitDirection !== 'none') && (
          <div
            className={`flex-1 min-w-0 min-h-0 h-full ${
              splitDirection === 'horizontal' ? 'border-t' : 'border-l'
            }`}
            style={{ borderColor: 'var(--ide-border)' }}
          >
            {showLivePreview ? (
              <LivePreviewPane />
            ) : secondaryTab ? (
              <MonacoEditor
                height="100%"
                path={`split::${secondaryTab.path}`}
                language={secondaryTab.language}
                theme={monacoTheme}
                value={buffers[secondaryTab.path] ?? nodes.find((n) => n.path === secondaryTab.path)?.content ?? ''}
                onChange={(val) => {
                  if (val !== undefined) {
                    const saved = nodes.find((n) => n.path === secondaryTab.path)?.content ?? '';
                    updateBuffer(secondaryTab.path, val, saved);
                  }
                }}
                options={{
                  fontSize,
                  tabSize,
                  wordWrap,
                  lineNumbers,
                  minimap: { enabled: false },
                  automaticLayout: true,
                  scrollBeyondLastLine: false,
                  fontFamily: 'var(--font-mono), JetBrains Mono, monospace',
                }}
              />
            ) : (
              <div className="flex items-center justify-center h-full text-xs opacity-65">
                Open another tab or right-click a tab to view it in this split pane.
              </div>
            )}
          </div>
        )}
      </div>

      {tabMenu && (
        <ContextMenu
          x={tabMenu.x}
          y={tabMenu.y}
          items={getTabContextItems(tabMenu.path)}
          onClose={() => setTabMenu(null)}
        />
      )}
    </div>
  );
};
