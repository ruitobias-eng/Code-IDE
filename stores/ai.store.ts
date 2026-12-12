import { create } from 'zustand';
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

  setSelectedModel: (id: string) => void;
  setMode: (mode: AIMode) => void;
  addMessage: (msg: AIChatMessage) => void;
  updateLastAssistantMessage: (patch: Partial<AIChatMessage>) => void;
  setGenerating: (generating: boolean) => void;
  clearMessages: () => void;
  setLocalEndpoint: (provider: 'ollama' | 'lmstudio', url: string) => void;
  setLocalStatus: (provider: 'ollama' | 'lmstudio', status: 'unknown' | 'connected' | 'unreachable') => void;
  recordTokenUsage: (inputTokens: number, outputTokens: number, costUsd: number) => void;
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

export const useAIStore = create<AIState>((set) => ({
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

  setSelectedModel: (id) => set({ selectedModelId: id }),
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
}));
