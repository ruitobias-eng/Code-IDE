import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  type AIProviderPresetId,
  getPresetById,
  resolveEffectiveBaseUrl,
  resolveEffectiveModel,
} from '@/lib/ai/presets';
import type { AIChatMessage, AIModelConfig, AIMode } from '@/types/ide';

export const AI_MODELS: AIModelConfig[] = [
  {
    id: 'gemini-4-hydrogen',
    provider: 'gemini',
    name: 'gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen',
    connectionType: 'cloud',
    contextWindow: 1000000,
    supportsTools: true,
    supportsVision: true,
    inputCostPer1M: 0.15,
    outputCostPer1M: 0.6,
  },
  {
    id: 'gemini-4-neon',
    provider: 'gemini',
    name: 'gemini-4-neon',
    displayName: 'Gemini 4 Neon',
    connectionType: 'cloud',
    contextWindow: 1000000,
    supportsTools: true,
    supportsVision: true,
    inputCostPer1M: 1.25,
    outputCostPer1M: 5.0,
  },
  {
    id: 'gemini-4-carbon',
    provider: 'gemini',
    name: 'gemini-4-carbon',
    displayName: 'Gemini 4 Carbon',
    connectionType: 'cloud',
    contextWindow: 1000000,
    supportsTools: true,
    supportsVision: true,
    inputCostPer1M: 2.5,
    outputCostPer1M: 10.0,
  },
  {
    id: 'ollama-local',
    provider: 'ollama',
    name: 'qwen2.5-coder:7b',
    displayName: 'Ollama (Localhost)',
    connectionType: 'local',
    contextWindow: 32768,
    supportsTools: false,
    supportsVision: false,
    inputCostPer1M: 0,
    outputCostPer1M: 0,
  },
  {
    id: 'lmstudio-local',
    provider: 'lmstudio',
    name: 'local-model',
    displayName: 'LM Studio (Localhost)',
    connectionType: 'local',
    contextWindow: 32768,
    supportsTools: false,
    supportsVision: false,
    inputCostPer1M: 0,
    outputCostPer1M: 0,
  },
];

export const AI_BYOK_STORAGE_KEY = 'code-ide-ai-byok-v1';

export interface BYOKConfigSnapshot {
  selectedPreset: AIProviderPresetId;
  customBaseUrl: string;
  userApiKey: string;
  selectedModel: string;
}

/**
 * Builds request headers for the backend hybrid AI proxy.
 * Never includes an empty API key header.
 */
export function buildBYOKHeaders(config: BYOKConfigSnapshot): Record<string, string> {
  const headers: Record<string, string> = {
    'x-ai-provider': config.selectedPreset,
    'x-ai-model': resolveEffectiveModel(config.selectedPreset, config.selectedModel),
  };

  if (config.selectedPreset === 'custom') {
    const effectiveBase = resolveEffectiveBaseUrl('custom', config.customBaseUrl);
    if (effectiveBase) {
      headers['x-ai-base-url'] = effectiveBase;
    }
  }

  const trimmedKey = config.userApiKey.trim();
  if (trimmedKey) {
    headers['x-ai-api-key'] = trimmedKey;
  }

  return headers;
}

interface AIState {
  models: AIModelConfig[];
  selectedModelId: string;
  mode: AIMode;
  messages: AIChatMessage[];
  isGenerating: boolean;
  ollamaEndpoint: string;
  lmStudioEndpoint: string;
  localStatus: Record<'ollama' | 'lmstudio', 'unknown' | 'connected' | 'unreachable'>;
  totalSessionInputTokens: number;
  totalSessionOutputTokens: number;
  totalSessionCostUsd: number;

  // Hybrid BYOK configuration (persisted strictly in browser localStorage)
  selectedPreset: AIProviderPresetId;
  customBaseUrl: string;
  userApiKey: string;
  selectedModel: string;

  setSelectedModel: (id: string) => void;
  setMode: (mode: AIMode) => void;
  addMessage: (msg: AIChatMessage) => void;
  updateLastAssistantMessage: (patch: Partial<AIChatMessage>) => void;
  setGenerating: (generating: boolean) => void;
  clearMessages: () => void;
  setLocalEndpoint: (provider: 'ollama' | 'lmstudio', url: string) => void;
  setLocalStatus: (provider: 'ollama' | 'lmstudio', status: 'unknown' | 'connected' | 'unreachable') => void;
  recordTokenUsage: (inputTokens: number, outputTokens: number, costUsd: number) => void;

  setSelectedPreset: (presetId: AIProviderPresetId) => void;
  setCustomBaseUrl: (url: string) => void;
  setUserApiKey: (key: string) => void;
  setCustomModel: (model: string) => void;
  clearUserApiKey: () => void;
  resetBYOKConfig: () => void;
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

const memoryFallbackStorage = new Map<string, string>();
const safeBrowserStorage = createJSONStorage(() => {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return {
    getItem: (key: string) => memoryFallbackStorage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memoryFallbackStorage.set(key, value);
    },
    removeItem: (key: string) => {
      memoryFallbackStorage.delete(key);
    },
  };
});

export const useAIStore = create<AIState>()(
  persist(
    (set) => ({
      models: AI_MODELS,
      selectedModelId: 'gemini-4-hydrogen',
      mode: 'ASK',
      messages: [],
      isGenerating: false,
      ollamaEndpoint: 'http://localhost:11434',
      lmStudioEndpoint: 'http://localhost:1234',
      localStatus: {
        ollama: 'unknown',
        lmstudio: 'unknown',
      },
      totalSessionInputTokens: 0,
      totalSessionOutputTokens: 0,
      totalSessionCostUsd: 0,

      selectedPreset: 'gemini',
      customBaseUrl: '',
      userApiKey: '',
      selectedModel: 'gemini-4-hydrogen',

      setSelectedModel: (id) =>
        set((s) => {
          const matched = s.models.find((m) => m.id === id);
          if (matched?.provider === 'gemini') {
            return {
              selectedModelId: id,
              selectedPreset: 'gemini',
              selectedModel: matched.name,
            };
          }
          return { selectedModelId: id };
        }),
      setMode: (mode) => set({ mode }),
      addMessage: (msg) => set((s) => ({ messages: [...s.messages, msg] })),
      updateLastAssistantMessage: (patch) =>
        set((s) => {
          const idx = s.messages.length - 1;
          if (idx < 0 || s.messages[idx].role !== 'assistant') return s;
          const next = [...s.messages];
          next[idx] = { ...next[idx], ...patch };
          return { messages: next };
        }),
      setGenerating: (isGenerating) => set({ isGenerating }),
      clearMessages: () => set({ messages: [] }),
      setLocalEndpoint: (provider, url) =>
        set(provider === 'ollama' ? { ollamaEndpoint: url } : { lmStudioEndpoint: url }),
      setLocalStatus: (provider, status) =>
        set((s) => ({ localStatus: { ...s.localStatus, [provider]: status } })),
      recordTokenUsage: (inputTokens, outputTokens, costUsd) =>
        set((s) => ({
          totalSessionInputTokens: s.totalSessionInputTokens + inputTokens,
          totalSessionOutputTokens: s.totalSessionOutputTokens + outputTokens,
          totalSessionCostUsd: s.totalSessionCostUsd + costUsd,
        })),

      setSelectedPreset: (presetId) => {
        const preset = getPresetById(presetId);
        set((s) => ({
          selectedPreset: presetId,
          selectedModel: preset.defaultModel,
          customBaseUrl: preset.editableBaseUrl ? s.customBaseUrl || preset.baseUrl : '',
          ...(presetId === 'gemini' && s.models.some((m) => m.id === preset.defaultModel)
            ? { selectedModelId: preset.defaultModel }
            : {}),
        }));
      },
      setCustomBaseUrl: (customBaseUrl) => set({ customBaseUrl }),
      setUserApiKey: (userApiKey) => set({ userApiKey }),
      setCustomModel: (selectedModel) =>
        set((s) => ({
          selectedModel,
          ...(s.selectedPreset === 'gemini' && s.models.some((m) => m.id === selectedModel)
            ? { selectedModelId: selectedModel }
            : {}),
        })),
      clearUserApiKey: () => set({ userApiKey: '' }),
      resetBYOKConfig: () =>
        set({
          selectedPreset: 'gemini',
          customBaseUrl: '',
          userApiKey: '',
          selectedModel: 'gemini-4-hydrogen',
          selectedModelId: 'gemini-4-hydrogen',
        }),
    }),
    {
      name: AI_BYOK_STORAGE_KEY,
      storage: safeBrowserStorage,
      // Persist only browser-local BYOK settings and local server URLs; never ephemeral chat/usage
      partialize: (state) => ({
        selectedPreset: state.selectedPreset,
        customBaseUrl: state.customBaseUrl,
        userApiKey: state.userApiKey,
        selectedModel: state.selectedModel,
        ollamaEndpoint: state.ollamaEndpoint,
        lmStudioEndpoint: state.lmStudioEndpoint,
      }),
    }
  )
);
