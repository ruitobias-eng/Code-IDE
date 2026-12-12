'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Code2, PanelBottom, PanelLeft, PanelRight, Search, X } from 'lucide-react';
import { useLayoutStore } from '@/stores/layout.store';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useEditorStore } from '@/stores/editor.store';
import { useTerminalStore } from '@/stores/terminal.store';
import { useSettingsStore } from '@/stores/settings.store';
import { isFileSystemAccessSupported, openLocalDirectoryIntoNodes } from '@/services/filesystem/local-fs';

type MenuKey = 'File' | 'Edit' | 'Selection' | 'View' | 'Go' | 'Run' | 'Terminal' | 'Help';

interface MenuAction {
  id: string;
  label: string;
  shortcut?: string;
  dividerBefore?: boolean;
  onClick: () => void;
}

const makeUniqueSuffix = () => Date.now().toString().slice(-4);
const makeLocalProjectId = () => `local-${Date.now()}`;

export const MenuBar: React.FC = () => {
  const {
    primarySidebarVisible,
    secondarySidebarVisible,
    bottomPanelVisible,
    togglePrimarySidebar,
    toggleSecondarySidebar,
    toggleBottomPanel,
    openModule,
    resetLayout,
  } = useLayoutStore();

  const {
    nodes,
    projects,
    activeProjectId,
    createNode,
    saveFileContent,
    importLocalDirectoryProject,
  } = useFileSystemStore();

  const {
    activeTabPath,
    tabs,
    buffers,
    openFile,
    closeTab,
    markSaved,
    reopenLastClosed,
    toggleLivePreview,
  } = useEditorStore();

  const { createSession, appendOutput, setDiagnostics } = useTerminalStore();
  const { updateEditorSetting, wordWrap } = useSettingsStore();

  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const [quickOpenVisible, setQuickOpenVisible] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [modalKind, setModalKind] = useState<'about' | 'shortcuts' | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const activeProject = projects.find((p) => p.id === activeProjectId);
  const filesOnly = useMemo(() => nodes.filter((n) => n.type === 'file'), [nodes]);
  const quickResults = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return filesOnly;
    return filesOnly.filter((f) => f.path.toLowerCase().includes(q));
  }, [filesOnly, quickQuery]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setQuickOpenVisible((v) => !v);
        setQuickQuery('');
      }
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setQuickOpenVisible(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleSaveAll = async () => {
    for (const tab of tabs) {
      if (tab.isDirty) {
        const content = buffers[tab.path] ?? '';
        await saveFileContent(tab.path, content, 'user', 'Save All');
        markSaved(tab.path);
      }
    }
  };

  const handleExportProject = () => {
    if (!activeProject) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            project: activeProject,
            files: nodes,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject.name}.code-ide.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const menus: Record<MenuKey, MenuAction[]> = {
    File: [
      {
        id: 'new-file',
        label: 'New File',
        onClick: async () => {
          const created = await createNode('', `file-${makeUniqueSuffix()}.ts`, 'file', '');
          if (created) openFile(created.path, '', created.language);
        },
      },
      {
        id: 'new-folder',
        label: 'New Folder',
        onClick: async () => {
          await createNode('', `folder-${makeUniqueSuffix()}`, 'folder');
        },
      },
      {
        id: 'open-folder',
        label: 'Open Local Folder...',
        dividerBefore: true,
        onClick: async () => {
          if (!isFileSystemAccessSupported()) {
            appendOutput('Application', 'warn', 'File System Access API is unavailable in this browser.');
            return;
          }
          try {
            const res = await openLocalDirectoryIntoNodes(makeLocalProjectId());
            await importLocalDirectoryProject(res.directoryName, res.nodes);
          } catch {
            // Cancelled
          }
        },
      },
      {
        id: 'save',
        label: 'Save',
        shortcut: 'Ctrl+S',
        dividerBefore: true,
        onClick: async () => {
          if (!activeTabPath) return;
          const content = buffers[activeTabPath] ?? '';
          await saveFileContent(activeTabPath, content, 'user', 'Saved file');
          markSaved(activeTabPath);
        },
      },
      {
        id: 'save-all',
        label: 'Save All',
        onClick: () => void handleSaveAll(),
      },
      {
        id: 'close-editor',
        label: 'Close Editor',
        dividerBefore: true,
        onClick: () => activeTabPath && closeTab(activeTabPath),
      },
      {
        id: 'reopen-tab',
        label: 'Reopen Closed Editor',
        onClick: reopenLastClosed,
      },
      {
        id: 'export-project',
        label: 'Export Project JSON',
        dividerBefore: true,
        onClick: handleExportProject,
      },
    ],
    Edit: [
      {
        id: 'find-in-files',
        label: 'Find in Files',
        shortcut: 'Ctrl+Shift+F',
        onClick: () => openModule('search'),
      },
      {
        id: 'toggle-wrap',
        label: `Word Wrap (${wordWrap === 'on' ? 'On' : 'Off'})`,
        onClick: () => updateEditorSetting('wordWrap', wordWrap === 'on' ? 'off' : 'on'),
      },
      {
        id: 'preferences',
        label: 'Preferences / Settings',
        dividerBefore: true,
        onClick: () => openModule('settings'),
      },
    ],
    Selection: [
      {
        id: 'open-editor-hint',
        label: 'Select All (Inside Editor)',
        shortcut: 'Ctrl+A',
        onClick: () => document.execCommand('selectAll'),
      },
    ],
    View: [
      { id: 'v-explorer', label: 'Explorer', onClick: () => openModule('explorer') },
      { id: 'v-search', label: 'Search', onClick: () => openModule('search') },
      { id: 'v-git', label: 'Source Control', onClick: () => openModule('sourceControl') },
      { id: 'v-debug', label: 'Run and Debug', onClick: () => openModule('debug') },
      { id: 'v-ext', label: 'Extensions', onClick: () => openModule('extensions') },
      { id: 'v-ai', label: 'AI Assistant', dividerBefore: true, onClick: () => openModule('aiAssistant') },
      { id: 'v-prompts', label: 'Prompt Engineering', onClick: () => openModule('promptLibrary') },
      { id: 'v-primary', label: 'Toggle Primary Side Bar', shortcut: 'Ctrl+B', dividerBefore: true, onClick: togglePrimarySidebar },
      { id: 'v-secondary', label: 'Toggle Secondary Side Bar', onClick: toggleSecondarySidebar },
      { id: 'v-panel', label: 'Toggle Bottom Panel', shortcut: 'Ctrl+J', onClick: toggleBottomPanel },
      { id: 'v-reset', label: 'Reset Layout', dividerBefore: true, onClick: resetLayout },
    ],
    Go: [
      {
        id: 'go-file',
        label: 'Go to File...',
        shortcut: 'Ctrl+P',
        onClick: () => {
          setQuickOpenVisible(true);
          setQuickQuery('');
        },
      },
      {
        id: 'go-problems',
        label: 'Problems',
        onClick: () => openModule('problems'),
      },
    ],
    Run: [
      {
        id: 'run-preview',
        label: 'Launch Live Preview',
        onClick: toggleLivePreview,
      },
      {
        id: 'run-validate',
        label: 'Validate Workspace JSON',
        onClick: () => {
          const issues = [];
          for (const n of filesOnly) {
            if (n.path.endsWith('.json') && n.content) {
              try {
                JSON.parse(n.content);
              } catch (err) {
                issues.push({
                  id: `json-${n.path}`,
                  filePath: n.path,
                  line: 1,
                  column: 1,
                  severity: 'error' as const,
                  message: err instanceof Error ? err.message : 'Invalid JSON',
                  source: 'JSON Validator',
                });
              }
            }
          }
          setDiagnostics(issues);
          openModule('problems');
        },
      },
    ],
    Terminal: [
      {
        id: 'term-new',
        label: 'New Terminal',
        onClick: () => {
          createSession('code-sh');
          openModule('terminal');
        },
      },
      {
        id: 'term-show',
        label: 'Show Terminal Panel',
        onClick: () => openModule('terminal'),
      },
    ],
    Help: [
      {
        id: 'help-shortcuts',
        label: 'Keyboard Shortcuts',
        onClick: () => setModalKind('shortcuts'),
      },
      {
        id: 'help-about',
        label: 'About CODE IDE',
        dividerBefore: true,
        onClick: () => setModalKind('about'),
      },
    ],
  };

  return (
    <>
      <header
        ref={barRef}
        className="h-9 flex items-center justify-between px-2.5 border-b text-xs shrink-0 relative z-30"
        style={{
          backgroundColor: 'var(--ide-activity)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text)',
        }}
      >
        {/* Left: Brand & Menus */}
        <div className="flex items-center gap-1 min-w-0">
          <div className="flex items-center gap-1.5 pr-2 mr-1 font-semibold tracking-tight whitespace-nowrap shrink-0">
            <Code2 className="w-4 h-4 text-sky-400" />
            <span>CODE IDE</span>
          </div>

          <nav className="hidden md:flex items-center gap-0.5">
            {(Object.keys(menus) as MenuKey[]).map((key) => {
              const isOpen = openMenu === key;
              return (
                <div key={key} className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenu(isOpen ? null : key)}
                    onMouseEnter={() => openMenu && setOpenMenu(key)}
                    className={`px-2 py-1 whitespace-nowrap shrink-0 transition-colors ${
                      isOpen ? 'bg-[var(--ide-hover)]' : 'hover:bg-[var(--ide-hover)]'
                    }`}
                  >
                    {key}
                  </button>

                  {isOpen && (
                    <div
                      className="absolute left-0 top-full min-w-[215px] border py-1 shadow-xl z-50"
                      style={{
                        backgroundColor: 'var(--ide-elevated)',
                        borderColor: 'var(--ide-border)',
                      }}
                    >
                      {menus[key].map((item) => (
                        <React.Fragment key={item.id}>
                          {item.dividerBefore && (
                            <div className="my-1 h-px" style={{ backgroundColor: 'var(--ide-border)' }} />
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              item.onClick();
                              setOpenMenu(null);
                            }}
                            className="w-full flex items-center justify-between gap-4 px-3 py-1.5 text-left hover:bg-[var(--ide-accent)] hover:text-white whitespace-nowrap"
                          >
                            <span>{item.label}</span>
                            {item.shortcut && (
                              <span className="font-mono-tabular text-[11px] opacity-65">
                                {item.shortcut}
                              </span>
                            )}
                          </button>
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Center: Command / Quick Open */}
        <button
          type="button"
          onClick={() => {
            setQuickOpenVisible(true);
            setQuickQuery('');
          }}
          className="hidden sm:flex items-center justify-center gap-2 px-3 py-1 border max-w-md w-full mx-4 text-[11px] opacity-80 hover:opacity-100 transition-opacity truncate"
          style={{
            backgroundColor: 'var(--ide-input)',
            borderColor: 'var(--ide-border)',
          }}
        >
          <Search className="w-3 h-3 shrink-0" />
          <span className="truncate">{activeProject?.name ?? 'CODE IDE'} — Go to File (Ctrl+P)</span>
        </button>

        {/* Right: Panel Layout Toggles */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="Toggle Primary Side Bar (Ctrl+B)"
            onClick={togglePrimarySidebar}
            className={`p-1 hover:bg-[var(--ide-hover)] ${primarySidebarVisible ? 'text-[var(--ide-accent)]' : 'opacity-60'}`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Toggle Bottom Panel (Ctrl+J)"
            onClick={toggleBottomPanel}
            className={`p-1 hover:bg-[var(--ide-hover)] ${bottomPanelVisible ? 'text-[var(--ide-accent)]' : 'opacity-60'}`}
          >
            <PanelBottom className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Toggle Secondary Side Bar"
            onClick={toggleSecondarySidebar}
            className={`p-1 hover:bg-[var(--ide-hover)] ${secondarySidebarVisible ? 'text-[var(--ide-accent)]' : 'opacity-60'}`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Quick Open Modal (Ctrl+P) */}
      {quickOpenVisible && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-14 bg-black/40"
          onClick={() => setQuickOpenVisible(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg border shadow-2xl text-xs"
            style={{
              backgroundColor: 'var(--ide-elevated)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          >
            <div className="p-2 border-b" style={{ borderColor: 'var(--ide-border)' }}>
              <input
                autoFocus
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && quickResults[0]) {
                    const f = quickResults[0];
                    openFile(f.path, f.content ?? '', f.language);
                    setQuickOpenVisible(false);
                  }
                }}
                placeholder="Type a file path to open..."
                className="w-full px-2.5 py-1.5 border outline-none text-xs"
                style={{
                  backgroundColor: 'var(--ide-input)',
                  borderColor: 'var(--ide-accent)',
                  color: 'var(--ide-text)',
                }}
              />
            </div>
            <div className="max-h-64 overflow-y-auto py-1">
              {quickResults.length === 0 ? (
                <div className="px-3 py-3 opacity-60">No matching files found.</div>
              ) : (
                quickResults.map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => {
                      openFile(file.path, file.content ?? '', file.language);
                      setQuickOpenVisible(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 text-left hover:bg-[var(--ide-accent)] hover:text-white"
                  >
                    <span className="truncate font-medium">{file.name}</span>
                    <span className="text-[11px] opacity-65 truncate ml-3 font-mono-tabular">
                      {file.path}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* About / Shortcuts Modal */}
      {modalKind && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setModalKind(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md border p-4 shadow-2xl text-xs space-y-3"
            style={{
              backgroundColor: 'var(--ide-elevated)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          >
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: 'var(--ide-border)' }}>
              <span className="font-semibold text-sm">
                {modalKind === 'about' ? 'About CODE IDE' : 'Keyboard Shortcuts'}
              </span>
              <button type="button" onClick={() => setModalKind(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalKind === 'about' ? (
              <div className="space-y-2 leading-relaxed opacity-90">
                <p>
                  <strong>CODE IDE</strong> is a modular browser-based Integrated Development Environment (PWA) featuring Monaco Editor, IndexedDB Virtual File System, Docking Panels, xterm.js Terminal, and multi-model AI assistance.
                </p>
                <p className="opacity-70">
                  Right-click any sidebar or panel tab to move modules dynamically across Primary Side Bar, Secondary Side Bar, and Bottom Panel.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5 font-mono-tabular">
                <div className="flex justify-between"><span>Save Active File</span><span>Ctrl+S</span></div>
                <div className="flex justify-between"><span>Quick Open File</span><span>Ctrl+P</span></div>
                <div className="flex justify-between"><span>Toggle Primary Side Bar</span><span>Ctrl+B</span></div>
                <div className="flex justify-between"><span>Toggle Bottom Panel</span><span>Ctrl+J</span></div>
                <div className="flex justify-between"><span>Send AI Prompt</span><span>Ctrl+Enter</span></div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
