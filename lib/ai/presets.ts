export type AIProviderPresetId =
  | 'gemini'
  | 'openrouter'
  | 'nvidia'
  | 'groq'
  | 'kilo'
  | 'custom';

export type AIProviderProtocol = 'gemini' | 'openai-compat';

export interface AIProviderPreset {
  id: AIProviderPresetId;
  label: string;
  description: string;
  protocol: AIProviderProtocol;
  /** OpenAI-compatible API base URL (empty for native Gemini SDK). */
  baseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  requiresApiKey: boolean;
  supportsTools: boolean;
  supportsStreaming: boolean;
  editableBaseUrl?: boolean;
  envKeyName?: 'GEMINI_API_KEY' | 'NVIDIA_API_KEY' | 'GROQ_API_KEY' | 'OPENROUTER_API_KEY';
  isFreeTier?: boolean;
}

export const AI_PROVIDER_PRESETS: readonly AIProviderPreset[] = [
  {
    id: 'gemini',
    label: 'Google Gemini (Nativo)',
    description: 'Integração nativa via @google/genai com suporte completo a ferramentas e Inline Diff.',
    protocol: 'gemini',
    baseUrl: '',
    defaultModel: 'gemini-4-hydrogen',
    suggestedModels: [
      'gemini-4-hydrogen',
      'gemini-4-neon',
      'gemini-4-carbon',
      'gemini-3.5-flash-lite',
    ],
    requiresApiKey: false,
    supportsTools: true,
    supportsStreaming: true,
    envKeyName: 'GEMINI_API_KEY',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter Free',
    description: 'Roteador unificado com modelos gratuitos e cabeçalhos recomendados.',
    protocol: 'openai-compat',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    suggestedModels: [
      'nvidia/nemotron-3-ultra-550b-a55b:free',
      'nvidia/nemotron-3.5-super-vl:free',
      'openrouter/free',
    ],
    requiresApiKey: true,
    supportsTools: true,
    supportsStreaming: true,
    envKeyName: 'OPENROUTER_API_KEY',
    isFreeTier: true,
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    description: 'Endpoints NVIDIA NIM compatíveis com OpenAI via proxy serverless.',
    protocol: 'openai-compat',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    defaultModel: 'nvidia/nemotron-3-ultra-550b-a55b',
    suggestedModels: [
      'nvidia/nemotron-3-ultra-550b-a55b',
      'deepseek-ai/deepseek-v4.1-flash',
    ],
    requiresApiKey: true,
    supportsTools: true,
    supportsStreaming: true,
    envKeyName: 'NVIDIA_API_KEY',
    isFreeTier: true,
  },
  {
    id: 'groq',
    label: 'Groq Free',
    description: 'Inferência de baixíssima latência compatível com OpenAI.',
    protocol: 'openai-compat',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
    suggestedModels: [
      'openai/gpt-oss-120b',
      'qwen/qwen3.8-27b',
    ],
    requiresApiKey: true,
    supportsTools: true,
    supportsStreaming: true,
    envKeyName: 'GROQ_API_KEY',
    isFreeTier: true,
  },
  {
    id: 'kilo',
    label: 'Kilo AI Gateway (Sem chave)',
    description: 'Gateway compatível com OpenAI para uso imediato sem exigir API Key.',
    protocol: 'openai-compat',
    baseUrl: 'https://ai-gateway.kilo.ai/api/v1',
    defaultModel: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    suggestedModels: ['nvidia/nemotron-3-ultra-550b-a55b:free'],
    requiresApiKey: false,
    supportsTools: true,
    supportsStreaming: true,
    isFreeTier: true,
  },
  {
    id: 'custom',
    label: 'Custom / Local',
    description: 'Qualquer servidor compatível com OpenAI (Ollama, LM Studio, vLLM, gateways).',
    protocol: 'openai-compat',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5-coder:7b',
    suggestedModels: ['qwen2.5-coder:7b', 'local-model'],
    requiresApiKey: false,
    supportsTools: true,
    supportsStreaming: true,
    editableBaseUrl: true,
  },
] as const;

export const SERVER_FALLBACK_ORDER: readonly AIProviderPresetId[] = [
  'nvidia',
  'groq',
  'openrouter',
  'gemini',
] as const;

const PRESET_MAP = new Map<AIProviderPresetId, AIProviderPreset>(
  AI_PROVIDER_PRESETS.map((preset) => [preset.id, preset])
);

export function isProviderPresetId(value: unknown): value is AIProviderPresetId {
  return typeof value === 'string' && PRESET_MAP.has(value as AIProviderPresetId);
}

export function getPresetById(id: AIProviderPresetId): AIProviderPreset {
  return PRESET_MAP.get(id) ?? AI_PROVIDER_PRESETS[0];
}

export function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

/**
 * Resolves the full POST endpoint for OpenAI-compatible chat completions,
 * avoiding duplicate `/v1/v1` segments while accepting both root and `/v1` base URLs.
 */
export function buildChatCompletionsUrl(baseUrl: string): string {
  const clean = normalizeBaseUrl(baseUrl);
  if (!clean) {
    throw new Error('Base URL is required for OpenAI-compatible providers.');
  }
  if (/\/chat\/completions$/i.test(clean)) {
    return clean;
  }
  if (/\/v1$/i.test(clean)) {
    return `${clean}/chat/completions`;
  }
  return `${clean}/v1/chat/completions`;
}

export function resolveEffectiveBaseUrl(
  presetId: AIProviderPresetId,
  customBaseUrl?: string
): string {
  const preset = getPresetById(presetId);
  if (preset.editableBaseUrl) {
    const trimmed = (customBaseUrl ?? '').trim();
    return normalizeBaseUrl(trimmed || preset.baseUrl);
  }
  return normalizeBaseUrl(preset.baseUrl);
}

export function resolveEffectiveModel(
  presetId: AIProviderPresetId,
  selectedModel?: string
): string {
  const preset = getPresetById(presetId);
  const trimmed = (selectedModel ?? '').trim();
  return trimmed || preset.defaultModel;
}

export function isLocalhostUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host === '0.0.0.0'
    );
  } catch {
    return false;
  }
}

export function isOpenRouterUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === 'openrouter.ai' || host.endsWith('.openrouter.ai');
  } catch {
    return false;
  }
}
