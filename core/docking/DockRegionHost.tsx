'use client';

import React, { useState } from 'react';
import { Pin, X } from 'lucide-react';
import { DOCK_MODULES, useLayoutStore } from '@/stores/layout.store';
import { useTerminalStore } from '@/stores/terminal.store';
import type { DockModuleId, DockRegion } from '@/types/ide';
import { ContextMenu, type ContextMenuItem } from '@/components/menus/ContextMenu';
import { ModuleRenderer } from './ModuleRenderer';

interface DockRegionHostProps {
  region: DockRegion;
  onCloseRegion: () => void;
}

export const DockRegionHost: React.FC<DockRegionHostProps> = ({ region, onCloseRegion }) => {
  const {
    moduleLocations,
    hiddenModules,
    pinnedModules,
    activePrimaryModule,
    activeSecondaryModule,
    activeBottomModule,
    setActiveModuleInRegion,
    moveModule,
    hideModule,
    togglePinModule,
    resetModulePosition,
    openModule,
  } = useLayoutStore();

  const diagnosticsCount = useTerminalStore((s) => s.diagnostics.length);

  const [menuState, setMenuState] = useState<{
    x: number;
    y: number;
    moduleId: DockModuleId;
  } | null>(null);

  const regionModules = (Object.keys(moduleLocations) as DockModuleId[]).filter(
    (id) => moduleLocations[id] === region && !hiddenModules.includes(id)
  );

  const activeId =
    region === 'primarySidebar'
      ? activePrimaryModule
      : region === 'secondarySidebar'
      ? activeSecondaryModule
      : activeBottomModule;

  const currentModule: DockModuleId | null =
    activeId && regionModules.includes(activeId) ? activeId : regionModules[0] ?? null;

  const openMoveMenu = (e: React.MouseEvent, moduleId: DockModuleId) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuState({ x: e.clientX, y: e.clientY, moduleId });
  };

  const getMenuItems = (moduleId: DockModuleId): ContextMenuItem[] => {
    const isPinned = pinnedModules.includes(moduleId);
    return [
      {
        id: 'move-to',
        label: 'Move To',
        submenu: [
          {
            id: 'move-primary',
            label: 'Primary Side Bar',
            disabled: region === 'primarySidebar',
            onClick: () => moveModule(moduleId, 'primarySidebar'),
          },
          {
            id: 'move-secondary',
            label: 'Secondary Side Bar',
            disabled: region === 'secondarySidebar',
            onClick: () => moveModule(moduleId, 'secondarySidebar'),
          },
          {
            id: 'move-panel',
            label: 'Panel',
            disabled: region === 'bottomPanel',
            onClick: () => moveModule(moduleId, 'bottomPanel'),
          },
        ],
      },
      {
        id: 'pin-toggle',
        label: isPinned ? 'Unpin' : 'Pin',
        dividerBefore: true,
        onClick: () => togglePinModule(moduleId),
      },
      {
        id: 'hide-module',
        label: 'Hide',
        onClick: () => hideModule(moduleId),
      },
      {
        id: 'reset-pos',
        label: 'Reset Position',
        onClick: () => resetModulePosition(moduleId),
      },
      {
        id: 'open-settings',
        label: 'Settings',
        dividerBefore: true,
        onClick: () => openModule('settings'),
      },
    ];
  };

  if (!currentModule) {
    return (
      <div className="flex flex-col h-full p-3 text-xs opacity-65">
        <div className="flex items-center justify-between mb-2">
          <span className="uppercase text-[11px] font-semibold">Empty Region</span>
          <button type="button" onClick={onCloseRegion} className="p-0.5 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <p>Right-click any module tab and choose Move To to dock it here.</p>
      </div>
    );
  }

  // Bottom Panel & Multi-tab Sidebar Header
  const isSidebar = region !== 'bottomPanel';

  return (
    <div className="flex flex-col h-full min-h-0">
      {isSidebar ? (
        <div
          onContextMenu={(e) => openMoveMenu(e, currentModule)}
          className="flex flex-col border-b shrink-0"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <div className="flex items-center justify-between px-3 py-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide truncate">
              {DOCK_MODULES[currentModule].label}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {pinnedModules.includes(currentModule) && (
                <Pin className="w-3 h-3 opacity-60" />
              )}
              <button
                type="button"
                title="Close Panel"
                onClick={onCloseRegion}
                className="p-0.5 opacity-65 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {regionModules.length > 1 && (
            <div className="flex items-center gap-0.5 px-2 pb-1 overflow-x-auto">
              {regionModules.map((modId) => {
                const active = modId === currentModule;
                return (
                  <button
                    key={modId}
                    type="button"
                    onClick={() => setActiveModuleInRegion(region, modId)}
                    onContextMenu={(e) => openMoveMenu(e, modId)}
                    className={`px-2 py-0.5 text-[11px] whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                      active
                        ? 'border-[var(--ide-accent)] opacity-100 font-medium'
                        : 'border-transparent opacity-65 hover:opacity-100'
                    }`}
                  >
                    {DOCK_MODULES[modId].shortLabel}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div
          className="flex items-center justify-between px-2 border-b shrink-0"
          style={{ borderColor: 'var(--ide-border)' }}
        >
          <div className="flex items-center gap-1 overflow-x-auto">
            {regionModules.map((modId) => {
              const active = modId === currentModule;
              const label = DOCK_MODULES[modId].shortLabel;
              return (
                <button
                  key={modId}
                  type="button"
                  onClick={() => setActiveModuleInRegion(region, modId)}
                  onContextMenu={(e) => openMoveMenu(e, modId)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] uppercase tracking-wide whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'border-[var(--ide-accent)] opacity-100 font-semibold'
                      : 'border-transparent opacity-65 hover:opacity-100'
                  }`}
                >
                  <span>{label}</span>
                  {modId === 'problems' && diagnosticsCount > 0 && (
                    <span className="font-mono-tabular text-[10px] opacity-80">
                      ({diagnosticsCount})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            title="Hide Panel (Ctrl+J)"
            onClick={onCloseRegion}
            className="p-1 opacity-65 hover:opacity-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-hidden">
        <ModuleRenderer moduleId={currentModule} />
      </div>

      {menuState && (
        <ContextMenu
          x={menuState.x}
          y={menuState.y}
          items={getMenuItems(menuState.moduleId)}
          onClose={() => setMenuState(null)}
        />
      )}
    </div>
  );
};
