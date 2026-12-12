import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DockModuleId, DockModuleMetadata, DockRegion } from '@/types/ide';

export const DOCK_MODULES: Record<DockModuleId, DockModuleMetadata> = {
  explorer: { id: 'explorer', label: 'Explorer', shortLabel: 'Explorer', defaultRegion: 'primarySidebar', activityBarGroup: 'top' },
  search: { id: 'search', label: 'Search', shortLabel: 'Search', defaultRegion: 'primarySidebar', activityBarGroup: 'top' },
  sourceControl: { id: 'sourceControl', label: 'Source Control', shortLabel: 'Git', defaultRegion: 'primarySidebar', activityBarGroup: 'top' },
  debug: { id: 'debug', label: 'Run and Debug', shortLabel: 'Debug', defaultRegion: 'primarySidebar', activityBarGroup: 'top' },
  extensions: { id: 'extensions', label: 'Extensions', shortLabel: 'Extensions', defaultRegion: 'primarySidebar', activityBarGroup: 'top' },
  aiAssistant: { id: 'aiAssistant', label: 'AI Assistant', shortLabel: 'AI Chat', defaultRegion: 'secondarySidebar', activityBarGroup: 'top' },
  promptLibrary: { id: 'promptLibrary', label: 'Prompt Engineering', shortLabel: 'Prompts', defaultRegion: 'primarySidebar', activityBarGroup: 'top' },
  projectManager: { id: 'projectManager', label: 'Project Manager', shortLabel: 'Projects', defaultRegion: 'primarySidebar', activityBarGroup: 'top' },
  modelManager: { id: 'modelManager', label: 'Model Manager', shortLabel: 'Models', defaultRegion: 'primarySidebar', activityBarGroup: 'bottom' },
  settings: { id: 'settings', label: 'Settings', shortLabel: 'Settings', defaultRegion: 'primarySidebar', activityBarGroup: 'bottom' },
  problems: { id: 'problems', label: 'Problems', shortLabel: 'Problems', defaultRegion: 'bottomPanel' },
  output: { id: 'output', label: 'Output', shortLabel: 'Output', defaultRegion: 'bottomPanel' },
  debugConsole: { id: 'debugConsole', label: 'Debug Console', shortLabel: 'Debug Console', defaultRegion: 'bottomPanel' },
  terminal: { id: 'terminal', label: 'Terminal', shortLabel: 'Terminal', defaultRegion: 'bottomPanel' },
  ports: { id: 'ports', label: 'Ports', shortLabel: 'Ports', defaultRegion: 'bottomPanel' },
};

const DEFAULT_LOCATIONS: Record<DockModuleId, DockRegion> = {
  explorer: 'primarySidebar',
  search: 'primarySidebar',
  sourceControl: 'primarySidebar',
  debug: 'primarySidebar',
  extensions: 'primarySidebar',
  promptLibrary: 'primarySidebar',
  projectManager: 'primarySidebar',
  modelManager: 'primarySidebar',
  settings: 'primarySidebar',
  aiAssistant: 'secondarySidebar',
  problems: 'bottomPanel',
  output: 'bottomPanel',
  debugConsole: 'bottomPanel',
  terminal: 'bottomPanel',
  ports: 'bottomPanel',
};

const DEFAULT_ACTIVITY_ORDER: DockModuleId[] = [
  'explorer',
  'search',
  'sourceControl',
  'debug',
  'extensions',
  'aiAssistant',
  'promptLibrary',
  'projectManager',
  'modelManager',
  'settings',
];

export interface LayoutState {
  moduleLocations: Record<DockModuleId, DockRegion>;
  hiddenModules: DockModuleId[];
  activityBarOrder: DockModuleId[];
  pinnedModules: DockModuleId[];

  primarySidebarVisible: boolean;
  secondarySidebarVisible: boolean;
  bottomPanelVisible: boolean;

  primarySidebarWidth: number;
  secondarySidebarWidth: number;
  bottomPanelHeight: number;

  activePrimaryModule: DockModuleId | null;
  activeSecondaryModule: DockModuleId | null;
  activeBottomModule: DockModuleId | null;

  openModule: (id: DockModuleId) => void;
  moveModule: (id: DockModuleId, targetRegion: DockRegion) => void;
  hideModule: (id: DockModuleId) => void;
  restoreModule: (id: DockModuleId) => void;
  togglePinModule: (id: DockModuleId) => void;
  resetModulePosition: (id: DockModuleId) => void;
  reorderActivityBar: (fromId: DockModuleId, toId: DockModuleId) => void;

  togglePrimarySidebar: () => void;
  toggleSecondarySidebar: () => void;
  toggleBottomPanel: () => void;
  setPrimarySidebarWidth: (width: number) => void;
  setSecondarySidebarWidth: (width: number) => void;
  setBottomPanelHeight: (height: number) => void;
  setActiveModuleInRegion: (region: DockRegion, id: DockModuleId) => void;

  resetLayout: () => void;
}

function findNextModuleInRegion(
  locations: Record<DockModuleId, DockRegion>,
  hidden: DockModuleId[],
  region: DockRegion,
  excludeId?: DockModuleId
): DockModuleId | null {
  const candidates = (Object.keys(locations) as DockModuleId[]).filter(
    (modId) => locations[modId] === region && !hidden.includes(modId) && modId !== excludeId
  );
  return candidates[0] ?? null;
}

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set, get) => ({
      moduleLocations: { ...DEFAULT_LOCATIONS },
      hiddenModules: [],
      activityBarOrder: [...DEFAULT_ACTIVITY_ORDER],
      pinnedModules: ['explorer', 'aiAssistant', 'terminal'],

      primarySidebarVisible: true,
      secondarySidebarVisible: true,
      bottomPanelVisible: true,

      primarySidebarWidth: 268,
      secondarySidebarWidth: 340,
      bottomPanelHeight: 220,

      activePrimaryModule: 'explorer',
      activeSecondaryModule: 'aiAssistant',
      activeBottomModule: 'terminal',

      openModule: (id) => {
        const state = get();
        const region = state.moduleLocations[id] ?? DOCK_MODULES[id].defaultRegion;
        const hiddenModules = state.hiddenModules.filter((m) => m !== id);

        if (region === 'primarySidebar') {
          const isAlreadyOpen = state.primarySidebarVisible && state.activePrimaryModule === id;
          set({
            hiddenModules,
            primarySidebarVisible: !isAlreadyOpen,
            activePrimaryModule: id,
          });
        } else if (region === 'secondarySidebar') {
          const isAlreadyOpen = state.secondarySidebarVisible && state.activeSecondaryModule === id;
          set({
            hiddenModules,
            secondarySidebarVisible: !isAlreadyOpen,
            activeSecondaryModule: id,
          });
        } else {
          const isAlreadyOpen = state.bottomPanelVisible && state.activeBottomModule === id;
          set({
            hiddenModules,
            bottomPanelVisible: !isAlreadyOpen,
            activeBottomModule: id,
          });
        }
      },

      moveModule: (id, targetRegion) => {
        const state = get();
        const sourceRegion = state.moduleLocations[id];
        if (sourceRegion === targetRegion) {
          // Just focus it in target region
          state.setActiveModuleInRegion(targetRegion, id);
          return;
        }

        const nextLocations = {
          ...state.moduleLocations,
          [id]: targetRegion,
        };
        const nextHidden = state.hiddenModules.filter((m) => m !== id);

        let {
          activePrimaryModule,
          activeSecondaryModule,
          activeBottomModule,
          primarySidebarVisible,
          secondarySidebarVisible,
          bottomPanelVisible,
        } = state;

        // Release slot in source region if it was active
        if (sourceRegion === 'primarySidebar' && activePrimaryModule === id) {
          activePrimaryModule = findNextModuleInRegion(nextLocations, nextHidden, 'primarySidebar', id);
          if (!activePrimaryModule) primarySidebarVisible = false;
        } else if (sourceRegion === 'secondarySidebar' && activeSecondaryModule === id) {
          activeSecondaryModule = findNextModuleInRegion(nextLocations, nextHidden, 'secondarySidebar', id);
          if (!activeSecondaryModule) secondarySidebarVisible = false;
        } else if (sourceRegion === 'bottomPanel' && activeBottomModule === id) {
          activeBottomModule = findNextModuleInRegion(nextLocations, nextHidden, 'bottomPanel', id);
          if (!activeBottomModule) bottomPanelVisible = false;
        }

        // Activate in target region immediately
        if (targetRegion === 'primarySidebar') {
          activePrimaryModule = id;
          primarySidebarVisible = true;
        } else if (targetRegion === 'secondarySidebar') {
          activeSecondaryModule = id;
          secondarySidebarVisible = true;
        } else {
          activeBottomModule = id;
          bottomPanelVisible = true;
        }

        set({
          moduleLocations: nextLocations,
          hiddenModules: nextHidden,
          activePrimaryModule,
          activeSecondaryModule,
          activeBottomModule,
          primarySidebarVisible,
          secondarySidebarVisible,
          bottomPanelVisible,
        });
      },

      hideModule: (id) => {
        const state = get();
        const region = state.moduleLocations[id];
        const nextHidden = state.hiddenModules.includes(id)
          ? state.hiddenModules
          : [...state.hiddenModules, id];

        let {
          activePrimaryModule,
          activeSecondaryModule,
          activeBottomModule,
          primarySidebarVisible,
          secondarySidebarVisible,
          bottomPanelVisible,
        } = state;

        if (region === 'primarySidebar' && activePrimaryModule === id) {
          activePrimaryModule = findNextModuleInRegion(state.moduleLocations, nextHidden, 'primarySidebar', id);
          if (!activePrimaryModule) primarySidebarVisible = false;
        } else if (region === 'secondarySidebar' && activeSecondaryModule === id) {
          activeSecondaryModule = findNextModuleInRegion(state.moduleLocations, nextHidden, 'secondarySidebar', id);
          if (!activeSecondaryModule) secondarySidebarVisible = false;
        } else if (region === 'bottomPanel' && activeBottomModule === id) {
          activeBottomModule = findNextModuleInRegion(state.moduleLocations, nextHidden, 'bottomPanel', id);
          if (!activeBottomModule) bottomPanelVisible = false;
        }

        set({
          hiddenModules: nextHidden,
          activePrimaryModule,
          activeSecondaryModule,
          activeBottomModule,
          primarySidebarVisible,
          secondarySidebarVisible,
          bottomPanelVisible,
        });
      },

      restoreModule: (id) => {
        const state = get();
        const region = state.moduleLocations[id];
        set({
          hiddenModules: state.hiddenModules.filter((m) => m !== id),
        });
        get().setActiveModuleInRegion(region, id);
      },

      togglePinModule: (id) => {
        set((state) => ({
          pinnedModules: state.pinnedModules.includes(id)
            ? state.pinnedModules.filter((m) => m !== id)
            : [...state.pinnedModules, id],
        }));
      },

      resetModulePosition: (id) => {
        const defaultRegion = DOCK_MODULES[id].defaultRegion;
        get().moveModule(id, defaultRegion);
      },

      reorderActivityBar: (fromId, toId) => {
        if (fromId === toId) return;
        set((state) => {
          const order = [...state.activityBarOrder];
          const fromIdx = order.indexOf(fromId);
          const toIdx = order.indexOf(toId);
          if (fromIdx === -1 || toIdx === -1) return state;
          order.splice(fromIdx, 1);
          order.splice(toIdx, 0, fromId);
          return { activityBarOrder: order };
        });
      },

      togglePrimarySidebar: () =>
        set((s) => ({ primarySidebarVisible: !s.primarySidebarVisible })),
      toggleSecondarySidebar: () =>
        set((s) => ({ secondarySidebarVisible: !s.secondarySidebarVisible })),
      toggleBottomPanel: () =>
        set((s) => ({ bottomPanelVisible: !s.bottomPanelVisible })),

      setPrimarySidebarWidth: (width) =>
        set({ primarySidebarWidth: Math.min(540, Math.max(190, width)) }),
      setSecondarySidebarWidth: (width) =>
        set({ secondarySidebarWidth: Math.min(560, Math.max(240, width)) }),
      setBottomPanelHeight: (height) =>
        set({ bottomPanelHeight: Math.min(520, Math.max(120, height)) }),

      setActiveModuleInRegion: (region, id) => {
        if (region === 'primarySidebar') {
          set({ activePrimaryModule: id, primarySidebarVisible: true });
        } else if (region === 'secondarySidebar') {
          set({ activeSecondaryModule: id, secondarySidebarVisible: true });
        } else {
          set({ activeBottomModule: id, bottomPanelVisible: true });
        }
      },

      resetLayout: () =>
        set({
          moduleLocations: { ...DEFAULT_LOCATIONS },
          hiddenModules: [],
          activityBarOrder: [...DEFAULT_ACTIVITY_ORDER],
          pinnedModules: ['explorer', 'aiAssistant', 'terminal'],
          primarySidebarVisible: true,
          secondarySidebarVisible: true,
          bottomPanelVisible: true,
          primarySidebarWidth: 268,
          secondarySidebarWidth: 340,
          bottomPanelHeight: 220,
          activePrimaryModule: 'explorer',
          activeSecondaryModule: 'aiAssistant',
          activeBottomModule: 'terminal',
        }),
    }),
    {
      name: 'code-ide-layout-v1',
    }
  )
);
