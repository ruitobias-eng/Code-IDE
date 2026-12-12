'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  FilePlus,
  FolderOpen,
  FolderPlus,
  ListTree,
  RotateCcw,
} from 'lucide-react';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useEditorStore } from '@/stores/editor.store';
import { useTerminalStore } from '@/stores/terminal.store';
import { FileIcon } from '@/components/common/FileIcon';
import { ContextMenu, type ContextMenuItem } from '@/components/menus/ContextMenu';
import { isFileSystemAccessSupported, openLocalDirectoryIntoNodes } from '@/services/filesystem/local-fs';
import type { FSNode } from '@/types/ide';

interface OutlineSymbol {
  name: string;
  kind: 'function' | 'class' | 'interface' | 'type' | 'const' | 'import';
  line: number;
}

function parseOutlineSymbols(content: string): OutlineSymbol[] {
  const lines = content.split('\n');
  const symbols: OutlineSymbol[] = [];
  lines.forEach((raw, idx) => {
    const line = raw.trim();
    const fnMatch = line.match(/^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_]+)/);
    if (fnMatch) {
      symbols.push({ name: fnMatch[1], kind: 'function', line: idx + 1 });
      return;
    }
    const classMatch = line.match(/^(?:export\s+)?class\s+([A-Za-z0-9_]+)/);
    if (classMatch) {
      symbols.push({ name: classMatch[1], kind: 'class', line: idx + 1 });
      return;
    }
    const ifaceMatch = line.match(/^(?:export\s+)?interface\s+([A-Za-z0-9_]+)/);
    if (ifaceMatch) {
      symbols.push({ name: ifaceMatch[1], kind: 'interface', line: idx + 1 });
      return;
    }
    const typeMatch = line.match(/^(?:export\s+)?type\s+([A-Za-z0-9_]+)/);
    if (typeMatch) {
      symbols.push({ name: typeMatch[1], kind: 'type', line: idx + 1 });
      return;
    }
    const constMatch = line.match(/^(?:export\s+)?const\s+([A-Za-z0-9_]+)\s*=/);
    if (constMatch) {
      symbols.push({ name: constMatch[1], kind: 'const', line: idx + 1 });
    }
  });
  return symbols;
}

export const ExplorerPanel: React.FC = () => {
  const {
    nodes,
    projects,
    activeProjectId,
    expandedFolders,
    selectedPath,
    timelineByFile,
    selectPath,
    toggleFolder,
    createNode,
    renameNode,
    deleteNode,
    duplicateNode,
    moveNode,
    saveFileContent,
    loadTimelineForFile,
    importLocalDirectoryProject,
  } = useFileSystemStore();

  const { openFile, activeTabPath, tabs, buffers, navigateTo, closeTab, renameTabPath } =
    useEditorStore();
  const { appendOutput } = useTerminalStore();

  const [creating, setCreating] = useState<{ parentPath: string; type: 'file' | 'folder' } | null>(null);
  const [createValue, setCreateValue] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [draggedPath, setDraggedPath] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; node: FSNode | null } | null>(null);

  const [outlineOpen, setOutlineOpen] = useState(true);
  const [timelineOpen, setTimelineOpen] = useState(false);

  const activeProject = projects.find((p) => p.id === activeProjectId);

  useEffect(() => {
    if (activeTabPath && timelineOpen) {
      loadTimelineForFile(activeTabPath);
    }
  }, [activeTabPath, timelineOpen, loadTimelineForFile]);

  const activeContent = activeTabPath ? buffers[activeTabPath] ?? '' : '';
  const outlineSymbols = useMemo(() => parseOutlineSymbols(activeContent), [activeContent]);
  const timelineEntries = activeTabPath ? timelineByFile[activeTabPath] ?? [] : [];

  const childrenMap = useMemo(() => {
    const map = new Map<string, FSNode[]>();
    for (const node of nodes) {
      const list = map.get(node.parentPath) ?? [];
      list.push(node);
      map.set(node.parentPath, list);
    }
    for (const [key, list] of map.entries()) {
      list.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
      map.set(key, list);
    }
    return map;
  }, [nodes]);

  const handleCreateSubmit = async () => {
    if (!creating) return;
    const name = createValue.trim();
    if (!name) {
      setCreating(null);
      return;
    }
    const created = await createNode(creating.parentPath, name, creating.type);
    if (created && created.type === 'file') {
      openFile(created.path, created.content ?? '', created.language);
    }
    setCreating(null);
    setCreateValue('');
  };

  const handleRenameSubmit = async () => {
    if (!renamingPath) return;
    const nextName = renameValue.trim();
    if (nextName) {
      const newPath = await renameNode(renamingPath, nextName);
      if (newPath) {
        renameTabPath(renamingPath, newPath);
      }
    }
    setRenamingPath(null);
    setRenameValue('');
  };

  const handleOpenLocalFolder = async () => {
    try {
      const result = await openLocalDirectoryIntoNodes(`local-${Date.now()}`);
      await importLocalDirectoryProject(result.directoryName, result.nodes);
      appendOutput('Application', 'info', `Imported local folder "${result.directoryName}" (${result.nodes.length} items).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to open local folder.';
      appendOutput('Application', 'warn', msg);
    }
  };

  const renderTree = (parentPath: string, depth: number): React.ReactNode => {
    const items = childrenMap.get(parentPath) ?? [];

    return (
      <>
        {creating && creating.parentPath === parentPath && (
          <div
            className="flex items-center gap-1.5 py-1 pr-2"
            style={{ paddingLeft: `${depth * 12 + 10}px` }}
          >
            <FileIcon name={createValue || (creating.type === 'folder' ? 'folder' : 'file.ts')} type={creating.type} />
            <input
              autoFocus
              value={createValue}
              onChange={(e) => setCreateValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateSubmit();
                if (e.key === 'Escape') {
                  setCreating(null);
                  setCreateValue('');
                }
              }}
              onBlur={handleCreateSubmit}
              placeholder={creating.type === 'folder' ? 'folder name' : 'filename.ts'}
              className="w-full px-1.5 py-0.5 text-xs outline-none border"
              style={{
                backgroundColor: 'var(--ide-input)',
                borderColor: 'var(--ide-accent)',
                color: 'var(--ide-text)',
              }}
            />
          </div>
        )}

        {items.map((node) => {
          const isExpanded = Boolean(expandedFolders[node.path]);
          const isSelected = selectedPath === node.path || activeTabPath === node.path;
          const openTab = tabs.find((t) => t.path === node.path);

          if (renamingPath === node.path) {
            return (
              <div
                key={node.id}
                className="flex items-center gap-1.5 py-1 pr-2"
                style={{ paddingLeft: `${depth * 12 + 10}px` }}
              >
                <FileIcon name={renameValue || node.name} type={node.type} />
                <input
                  autoFocus
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleRenameSubmit();
                    if (e.key === 'Escape') setRenamingPath(null);
                  }}
                  onBlur={handleRenameSubmit}
                  className="w-full px-1.5 py-0.5 text-xs outline-none border"
                  style={{
                    backgroundColor: 'var(--ide-input)',
                    borderColor: 'var(--ide-accent)',
                    color: 'var(--ide-text)',
                  }}
                />
              </div>
            );
          }

          return (
            <div key={node.id}>
              <div
                draggable
                onDragStart={(e) => {
                  e.stopPropagation();
                  setDraggedPath(node.path);
                }}
                onDragOver={(e) => {
                  if (node.type === 'folder') {
                    e.preventDefault();
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (draggedPath && node.type === 'folder') {
                    moveNode(draggedPath, node.path);
                    setDraggedPath(null);
                  }
                }}
                onClick={() => {
                  selectPath(node.path);
                  if (node.type === 'folder') {
                    toggleFolder(node.path);
                  } else {
                    openFile(node.path, node.content ?? '', node.language);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  selectPath(node.path);
                  setContextMenu({ x: e.clientX, y: e.clientY, node });
                }}
                style={{
                  paddingLeft: `${depth * 12 + 8}px`,
                  backgroundColor: isSelected ? 'var(--ide-hover)' : 'transparent',
                  color: node.gitStatus === 'M' ? '#eab308' : node.gitStatus === 'A' ? '#22c55e' : 'var(--ide-text)',
                }}
                className="group flex items-center justify-between gap-1.5 py-1 pr-2 text-xs cursor-pointer hover:bg-[var(--ide-hover)]"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {node.type === 'folder' ? (
                    isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    )
                  ) : (
                    <span className="w-3.5 shrink-0" />
                  )}
                  <FileIcon name={node.name} type={node.type} expanded={isExpanded} />
                  <span className="truncate">{node.name}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-mono-tabular">
                  {openTab?.isDirty && <span title="Unsaved changes">●</span>}
                  {node.gitStatus && <span className="opacity-85">{node.gitStatus}</span>}
                </div>
              </div>

              {node.type === 'folder' && isExpanded && renderTree(node.path, depth + 1)}
            </div>
          );
        })}
      </>
    );
  };

  const getContextItems = (): ContextMenuItem[] => {
    const node = contextMenu?.node;
    const parentTarget = node ? (node.type === 'folder' ? node.path : node.parentPath) : '';

    const baseItems: ContextMenuItem[] = [
      {
        id: 'new-file',
        label: 'New File',
        onClick: () => {
          setCreating({ parentPath: parentTarget, type: 'file' });
          setCreateValue('');
        },
      },
      {
        id: 'new-folder',
        label: 'New Folder',
        onClick: () => {
          setCreating({ parentPath: parentTarget, type: 'folder' });
          setCreateValue('');
        },
      },
    ];

    if (!node) return baseItems;

    return [
      ...baseItems,
      {
        id: 'rename',
        label: 'Rename',
        shortcut: 'F2',
        dividerBefore: true,
        onClick: () => {
          setRenamingPath(node.path);
          setRenameValue(node.name);
        },
      },
      ...(node.type === 'file'
        ? [
            {
              id: 'duplicate',
              label: 'Duplicate File',
              onClick: async () => {
                const dup = await duplicateNode(node.path);
                if (dup) openFile(dup.path, dup.content ?? '', dup.language);
              },
            },
          ]
        : []),
      {
        id: 'delete',
        label: 'Delete',
        danger: true,
        dividerBefore: true,
        onClick: async () => {
          await deleteNode(node.path);
          closeTab(node.path);
        },
      },
    ];
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Workspace Header Actions */}
      <div
        className="flex items-center justify-between px-3 py-1.5 border-b text-xs shrink-0"
        style={{ borderColor: 'var(--ide-border)' }}
      >
        <span className="font-semibold tracking-tight truncate uppercase text-[11px] opacity-85">
          {activeProject?.name ?? 'Workspace'}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="New File"
            onClick={() => {
              setCreating({ parentPath: '', type: 'file' });
              setCreateValue('');
            }}
            className="p-1 hover:bg-[var(--ide-hover)] transition-colors"
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="New Folder"
            onClick={() => {
              setCreating({ parentPath: '', type: 'folder' });
              setCreateValue('');
            }}
            className="p-1 hover:bg-[var(--ide-hover)] transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          {isFileSystemAccessSupported() && (
            <button
              type="button"
              title="Open Local Folder"
              onClick={handleOpenLocalFolder}
              className="p-1 hover:bg-[var(--ide-hover)] transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* File Tree */}
      <div
        className="flex-1 overflow-y-auto py-1 min-h-0"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (draggedPath) {
            moveNode(draggedPath, '');
            setDraggedPath(null);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setContextMenu({ x: e.clientX, y: e.clientY, node: null });
        }}
      >
        {nodes.length === 0 ? (
          <div className="px-3 py-4 text-xs opacity-65">No files in this workspace. Create a file to begin.</div>
        ) : (
          renderTree('', 0)
        )}
      </div>

      {/* Outline Section */}
      <div className="border-t shrink-0" style={{ borderColor: 'var(--ide-border)' }}>
        <button
          type="button"
          onClick={() => setOutlineOpen((o) => !o)}
          className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wide hover:bg-[var(--ide-hover)]"
        >
          <span className="flex items-center gap-1.5">
            {outlineOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            <ListTree className="w-3.5 h-3.5 opacity-75" />
            Outline
          </span>
          <span className="font-mono-tabular opacity-60">{outlineSymbols.length}</span>
        </button>
        {outlineOpen && (
          <div className="max-h-32 overflow-y-auto pb-1">
            {outlineSymbols.length === 0 ? (
              <div className="px-4 py-1.5 text-[11px] opacity-60">
                {activeTabPath ? 'No top-level symbols detected.' : 'Open a file to inspect symbols.'}
              </div>
            ) : (
              outlineSymbols.map((sym, idx) => (
                <button
                  key={`${sym.name}-${sym.line}-${idx}`}
                  type="button"
                  onClick={() => activeTabPath && navigateTo(activeTabPath, sym.line, 1)}
                  className="w-full flex items-center justify-between px-4 py-1 text-xs text-left hover:bg-[var(--ide-hover)]"
                >
                  <span className="truncate">
                    <span className="opacity-55 mr-1.5 font-mono-tabular text-[10px]">{sym.kind}</span>
                    {sym.name}
                  </span>
                  <span className="font-mono-tabular text-[11px] opacity-55">Ln {sym.line}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Timeline Section */}
      <div className="border-t shrink-0" style={{ borderColor: 'var(--ide-border)' }}>
        <button
          type="button"
          onClick={() => setTimelineOpen((o) => !o)}
          className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wide hover:bg-[var(--ide-hover)]"
        >
          <span className="flex items-center gap-1.5">
            {timelineOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            <Clock className="w-3.5 h-3.5 opacity-75" />
            Timeline
          </span>
          <span className="font-mono-tabular opacity-60">{timelineEntries.length}</span>
        </button>
        {timelineOpen && (
          <div className="max-h-36 overflow-y-auto pb-1">
            {!activeTabPath ? (
              <div className="px-4 py-1.5 text-[11px] opacity-60">Open a file to view its save history.</div>
            ) : timelineEntries.length === 0 ? (
              <div className="px-4 py-1.5 text-[11px] opacity-60">Save edits (Ctrl+S) to record snapshots.</div>
            ) : (
              timelineEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 px-4 py-1 text-xs hover:bg-[var(--ide-hover)]"
                >
                  <div className="min-w-0">
                    <div className="truncate">{entry.label}</div>
                    <div className="text-[10px] opacity-55 font-mono-tabular">
                      {new Date(entry.timestamp).toLocaleTimeString()} · {entry.source}
                    </div>
                  </div>
                  <button
                    type="button"
                    title="Restore this snapshot"
                    onClick={async () => {
                      await saveFileContent(entry.filePath, entry.snapshotContent, 'user', 'Restored snapshot');
                      openFile(entry.filePath, entry.snapshotContent);
                    }}
                    className="p-1 opacity-75 hover:opacity-100"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={getContextItems()}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
};
