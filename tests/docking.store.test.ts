import { beforeEach, describe, expect, it } from 'vitest';
import { useLayoutStore } from '@/stores/layout.store';
import type { DockModuleId } from '@/types/ide';

describe('Docking System (useLayoutStore)', () => {
  beforeEach(() => {
    useLayoutStore.getState().resetLayout();
  });

  it('moves a module immediately between regions without creating duplicates', () => {
    const store = useLayoutStore.getState();
    expect(store.moduleLocations.terminal).toBe('bottomPanel');

    store.moveModule('terminal', 'secondarySidebar');

    const updated = useLayoutStore.getState();
    expect(updated.moduleLocations.terminal).toBe('secondarySidebar');
    expect(updated.activeSecondaryModule).toBe('terminal');
    expect(updated.secondarySidebarVisible).toBe(true);

    // Ensure no other region lists terminal
    const regionsWithTerminal = (Object.keys(updated.moduleLocations) as DockModuleId[]).filter(
      (id) => id === 'terminal'
    );
    expect(regionsWithTerminal).toHaveLength(1);
    expect(updated.activeBottomModule).not.toBe('terminal');
  });

  it('hides the source region when its last active module is moved out', () => {
    // By default aiAssistant is the only module in secondarySidebar
    useLayoutStore.getState().moveModule('aiAssistant', 'bottomPanel');

    const updated = useLayoutStore.getState();
    expect(updated.moduleLocations.aiAssistant).toBe('bottomPanel');
    expect(updated.activeBottomModule).toBe('aiAssistant');
    expect(updated.secondarySidebarVisible).toBe(false);
    expect(updated.activeSecondaryModule).toBeNull();
  });

  it('hides, restores, and resets layout cleanly', () => {
    const store = useLayoutStore.getState();
    store.hideModule('search');
    expect(useLayoutStore.getState().hiddenModules).toContain('search');

    store.restoreModule('search');
    expect(useLayoutStore.getState().hiddenModules).not.toContain('search');
    expect(useLayoutStore.getState().activePrimaryModule).toBe('search');

    store.moveModule('explorer', 'bottomPanel');
    store.setPrimarySidebarWidth(360);
    store.resetLayout();

    const reset = useLayoutStore.getState();
    expect(reset.moduleLocations.explorer).toBe('primarySidebar');
    expect(reset.primarySidebarWidth).toBe(268);
  });
});
