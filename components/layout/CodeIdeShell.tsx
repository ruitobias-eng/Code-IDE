'use client';

import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { useLayoutStore } from '@/stores/layout.store';
import { useFileSystemStore } from '@/stores/filesystem.store';
import { useEditorStore } from '@/stores/editor.store';
import { useSettingsStore } from '@/stores/settings.store';
import { MenuBar } from './MenuBar';
import { ActivityBar } from './ActivityBar';
import { StatusBar } from './StatusBar';
import { DockRegionHost } from '@/core/docking/DockRegionHost';
import { EditorWorkspace } from '@/features/editor/EditorWorkspace';

const subscribeNoop = () => () => {};

export const CodeIdeShell: React.FC = () => {
  const isHydratedClient = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );
  const {
    primarySidebarVisible,
    secondarySidebarVisible,
    bottomPanelVisible,
    primarySidebarWidth,
    secondarySidebarWidth,
    bottomPanelHeight,
    togglePrimarySidebar,
    toggleSecondarySidebar,
    toggleBottomPanel,
    setPrimarySidebarWidth,
    setSecondarySidebarWidth,
    setBottomPanelHeight,
  } = useLayoutStore();

  const { isHydrated, nodes, hydrate } = useFileSystemStore();
  const { tabs, openFile } = useEditorStore();
  const { theme } = useSettingsStore();

  const seededTabRef = useRef(false);

  // Hydrate IndexedDB Virtual File System
  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Open src/App.tsx automatically on initial seed if no tabs are open
  useEffect(() => {
    if (!isHydrated || seededTabRef.current || tabs.length > 0) return;
    const starterFile =
      nodes.find((n) => n.path === 'src/App.tsx' && n.type === 'file') ??
      nodes.find((n) => n.type === 'file');
    if (starterFile) {
      seededTabRef.current = true;
      openFile(starterFile.path, starterFile.content ?? '', starterFile.language);
    }
  }, [isHydrated, nodes, tabs.length, openFile]);

  // Sync theme attribute and dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    if (theme === 'light-modern') {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
  }, [theme]);

  // Global IDE shortcuts (Ctrl+B, Ctrl+J)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        togglePrimarySidebar();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        toggleBottomPanel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePrimarySidebar, toggleBottomPanel]);

  const startResize = (
    axis: 'primary' | 'secondary' | 'bottom',
    startEvent: React.MouseEvent
  ) => {
    startEvent.preventDefault();
    const startX = startEvent.clientX;
    const startY = startEvent.clientY;
    const initialPrimary = primarySidebarWidth;
    const initialSecondary = secondarySidebarWidth;
    const initialBottom = bottomPanelHeight;

    const onMouseMove = (ev: MouseEvent) => {
      if (axis === 'primary') {
        setPrimarySidebarWidth(initialPrimary + (ev.clientX - startX));
      } else if (axis === 'secondary') {
        setSecondarySidebarWidth(initialSecondary - (ev.clientX - startX));
      } else {
        setBottomPanelHeight(initialBottom - (ev.clientY - startY));
      }
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  if (!isHydratedClient) {
    return (
      <div
        className="flex flex-col h-screen w-screen overflow-hidden"
        style={{ backgroundColor: 'var(--ide-bg)', color: 'var(--ide-text)' }}
      />
    );
  }

  return (
    <div
      className="flex flex-col h-screen w-screen overflow-hidden"
      style={{ backgroundColor: 'var(--ide-bg)', color: 'var(--ide-text)' }}
    >
      <MenuBar />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <ActivityBar />

        {/* Primary Side Bar */}
        {primarySidebarVisible && (
          <>
            <aside
              style={{
                width: `${primarySidebarWidth}px`,
                backgroundColor: 'var(--ide-sidebar)',
                borderColor: 'var(--ide-border)',
              }}
              className="hidden sm:flex flex-col border-r shrink-0 min-h-0 overflow-hidden"
            >
              <DockRegionHost region="primarySidebar" onCloseRegion={togglePrimarySidebar} />
            </aside>
            <div
              role="separator"
              aria-orientation="vertical"
              onMouseDown={(e) => startResize('primary', e)}
              className="hidden sm:block w-1 cursor-col-resize hover:bg-[var(--ide-accent)] transition-colors shrink-0"
            />
          </>
        )}

        {/* Center Stack: Editor Area + Bottom Panel */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <main className="flex-1 min-h-0 overflow-hidden">
            <EditorWorkspace />
          </main>

          {bottomPanelVisible && (
            <>
              <div
                role="separator"
                aria-orientation="horizontal"
                onMouseDown={(e) => startResize('bottom', e)}
                className="h-1 cursor-row-resize hover:bg-[var(--ide-accent)] transition-colors shrink-0 border-t"
                style={{ borderColor: 'var(--ide-border)' }}
              />
              <section
                style={{
                  height: `${bottomPanelHeight}px`,
                  backgroundColor: 'var(--ide-panel)',
                }}
                className="flex flex-col shrink-0 min-h-0 overflow-hidden"
              >
                <DockRegionHost region="bottomPanel" onCloseRegion={toggleBottomPanel} />
              </section>
            </>
          )}
        </div>

        {/* Secondary Side Bar */}
        {secondarySidebarVisible && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              onMouseDown={(e) => startResize('secondary', e)}
              className="hidden md:block w-1 cursor-col-resize hover:bg-[var(--ide-accent)] transition-colors shrink-0"
            />
            <aside
              style={{
                width: `${secondarySidebarWidth}px`,
                backgroundColor: 'var(--ide-sidebar)',
                borderColor: 'var(--ide-border)',
              }}
              className="hidden md:flex flex-col border-l shrink-0 min-h-0 overflow-hidden"
            >
              <DockRegionHost region="secondarySidebar" onCloseRegion={toggleSecondarySidebar} />
            </aside>
          </>
        )}
      </div>

      <StatusBar />
    </div>
  );
};
