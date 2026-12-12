import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AgentPermissions, IDEThemeId } from '@/types/ide';

export interface SettingsState {
  theme: IDEThemeId;
  fontSize: number;
  tabSize: number;
  wordWrap: 'off' | 'on';
  minimap: boolean;
  lineNumbers: 'on' | 'off';
  autoSave: boolean;
  formatOnSave: boolean;
  animationsEnabled: boolean;
  agentPermissions: AgentPermissions;

  setTheme: (theme: IDEThemeId) => void;
  updateEditorSetting: <K extends keyof Pick<SettingsState, 'fontSize' | 'tabSize' | 'wordWrap' | 'minimap' | 'lineNumbers' | 'autoSave' | 'formatOnSave' | 'animationsEnabled'>>(
    key: K,
    value: SettingsState[K]
  ) => void;
  toggleAgentPermission: (key: keyof AgentPermissions) => void;
  resetSettings: () => void;
}

const DEFAULT_PERMISSIONS: AgentPermissions = {
  readFiles: true,
  editFiles: true,
  deleteFiles: false,
  runCommands: false,
  installPackages: false,
  accessNetwork: true,
  gitOperations: false,
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'dark-modern',
      fontSize: 13,
      tabSize: 2,
      wordWrap: 'off',
      minimap: true,
      lineNumbers: 'on',
      autoSave: false,
      formatOnSave: true,
      animationsEnabled: true,
      agentPermissions: { ...DEFAULT_PERMISSIONS },

      setTheme: (theme) => set({ theme }),
      updateEditorSetting: (key, value) => set({ [key]: value } as Partial<SettingsState>),
      toggleAgentPermission: (key) =>
        set((state) => ({
          agentPermissions: {
            ...state.agentPermissions,
            [key]: !state.agentPermissions[key],
          },
        })),
      resetSettings: () =>
        set({
          theme: 'dark-modern',
          fontSize: 13,
          tabSize: 2,
          wordWrap: 'off',
          minimap: true,
          lineNumbers: 'on',
          autoSave: false,
          formatOnSave: true,
          animationsEnabled: true,
          agentPermissions: { ...DEFAULT_PERMISSIONS },
        }),
    }),
    {
      name: 'code-ide-settings-v1',
    }
  )
);
