'use client';

import React, { useState } from 'react';
import {
  Bot,
  Cpu,
  Files,
  FolderKanban,
  GitBranch,
  Play,
  Puzzle,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import { DOCK_MODULES, useLayoutStore } from '@/stores/layout.store';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useTerminalStore } from '@/stores/terminal.store';
import type { DockModuleId } from '@/types/ide';
import { ContextMenu, type ContextMenuItem } from '@/components/menus/ContextMenu';

const ICON_MAP: Record<DockModuleId, React.ComponentType<{ className?: string }>> = {
  explorer: Files,
  search: Search,
  sourceControl: GitBranch,
  debug: Play,
  extensions: Puzzle,
  aiAssistant: Bot,
  promptLibrary: Sparkles,
  projectManager: FolderKanban,
  modelManager: Cpu,
  settings: Settings,
  problems: Files,
  output: Files,
  debugConsole: Files,
  terminal: Files,
  ports: Files,
};

export const ActivityBar: React.FC = () => {
  const {
    activityBarOrder,
    hiddenModules,
    moduleLocations,
    activePrimaryModule,
    activeSecondaryModule,
    activeBottomModule,
    primarySidebarVisible,
    secondarySidebarVisible,
    bottomPanelVisible,
    openModule,
    moveModule,
    hideModule,
    reorderActivityBar,
    resetLayout,
  } = useLayoutStore();

  const changedFilesCount = useFileSystemStore(
    (s) => s.nodes.filter((n) => n.type === 'file' && Boolean(n.gitStatus)).length
  );
  const problemsCount = useTerminalStore((s) => s.diagnostics.length);

  const [draggedId, setDraggedId] = useState<DockModuleId | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    moduleId: DockModuleId;
  } | null>(null);

  const isModuleActive = (id: DockModuleId): boolean => {
    const loc = moduleLocations[id];
    if (loc === 'primarySidebar') return primarySidebarVisible && activePrimaryModule === id;
    if (loc === 'secondarySidebar') return secondarySidebarVisible && activeSecondaryModule === id;
    return bottomPanelVisible && activeBottomModule === id;
  };

  const getBadge = (id: DockModuleId): number => {
    if (id === 'sourceControl') return changedFilesCount;
    if (id === 'debug') return problemsCount;
    return 0;
  };

  const visibleItems = activityBarOrder.filter((id) => !hiddenModules.includes(id));

  const getContextItems = (id: DockModuleId): ContextMenuItem[] => {
    const region = moduleLocations[id];
    return [
      {
        id: 'move-to',
        label: 'Move To',
        submenu: [
          {
            id: 'p',
            label: 'Primary Side Bar',
            disabled: region === 'primarySidebar',
            onClick: () => moveModule(id, 'primarySidebar'),
          },
          {
            id: 's',
            label: 'Secondary Side Bar',
            disabled: region === 'secondarySidebar',
            onClick: () => moveModule(id, 'secondarySidebar'),
          },
          {
            id: 'b',
            label: 'Panel',
            disabled: region === 'bottomPanel',
            onClick: () => moveModule(id, 'bottomPanel'),
          },
        ],
      },
      {
        id: 'hide',
        label: 'Hide from Activity Bar',
        dividerBefore: true,
        onClick: () => hideModule(id),
      },
      {
        id: 'reset',
        label: 'Reset Layout',
        onClick: resetLayout,
      },
    ];
  };

  return (
    <aside
      className="w-12 flex flex-col items-center py-1 border-r shrink-0 select-none overflow-y-auto"
      style={{
        backgroundColor: 'var(--ide-activity)',
        borderColor: 'var(--ide-border)',
      }}
      aria-label="Activity Bar"
    >
      {visibleItems.map((id) => {
        const Icon = ICON_MAP[id];
        const active = isModuleActive(id);
        const badge = getBadge(id);
        const meta = DOCK_MODULES[id];

        return (
          <button
            key={id}
            type="button"
            draggable
            title={meta.label}
            onDragStart={() => setDraggedId(id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (draggedId) {
                reorderActivityBar(draggedId, id);
                setDraggedId(null);
              }
            }}
            onClick={() => openModule(id)}
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu({ x: e.clientX, y: e.clientY, moduleId: id });
            }}
            className={`relative w-12 h-11 flex items-center justify-center transition-colors ${
              active ? 'opacity-100' : 'opacity-55 hover:opacity-100'
            }`}
          >
            {active && (
              <span
                className="absolute left-0 top-1.5 bottom-1.5 w-0.5"
                style={{ backgroundColor: 'var(--ide-accent)' }}
              />
            )}
            <Icon className="w-5 h-5" />
            {badge > 0 && (
              <span
                className="absolute right-1.5 bottom-1.5 min-w-[16px] h-4 px-1 flex items-center justify-center text-[10px] font-mono-tabular font-semibold text-white rounded-full"
                style={{ backgroundColor: 'var(--ide-accent)' }}
              >
                {badge}
              </span>
            )}
          </button>
        );
      })}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={getContextItems(contextMenu.moduleId)}
          onClose={() => setContextMenu(null)}
        />
      )}
    </aside>
  );
};
