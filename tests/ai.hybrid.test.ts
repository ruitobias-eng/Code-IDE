import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AI_PROVIDER_PRESETS,
  SERVER_FALLBACK_ORDER,
  buildChatCompletionsUrl,
  getPresetById,
  resolveEffectiveBaseUrl,
  resolveEffectiveModel,
} from '@/lib/ai/presets';
import {
  buildServerFallbackChain,
  executeWithFallback,
  extractClientAIHeaders,
  resolveAIRoutePlan,
  validateProxyBaseUrl,
} from '@/lib/ai/routing';
import {
  OpenAICompatError,
  buildAgentModelContentFromOpenAI,
  buildOpenAICompatHeaders,
  callOpenAICompat,
  convertGeminiContentsToOpenAIMessages,
  convertGeminiDeclarationsToOpenAITools,
  streamOpenAICompat,
} from '@/services/ai/openaiCompatProvider';
import { buildBYOKHeaders, useAIStore } from '@/stores/ai.store';

describe('AI Provider Presets & URL helpers', () => {
  it('defines all required hybrid presets with accurate defaults', () => {
    const ids = AI_PROVIDER_PRESETS.map((p) => p.id);
    expect(ids).toEqual(['gemini', 'openrouter', 'nvidia', 'groq', 'kilo', 'custom']);

    expect(getPresetById('openrouter').baseUrl).toBe('https://openrouter.ai/api/v1');
    expect(getPresetById('openrouter').suggestedModels).toContain(
      'nvidia/nemotron-3-ultra-550b-a55b:free'
    );
    expect(getPresetById('openrouter').suggestedModels).toContain('openrouter/free');

    expect(getPresetById('nvidia').baseUrl).toBe('https://integrate.api.nvidia.com/v1');
    expect(getPresetById('groq').baseUrl).toBe('https://api.groq.com/openai/v1');
    expect(getPresetById('kilo').baseUrl).toBe('https://ai-gateway.kilo.ai/api/v1');
    expect(getPresetById('kilo').requiresApiKey).toBe(false);
    expect(getPresetById('custom').editableBaseUrl).toBe(true);
  });

  it('normalizes chat/completions URLs without duplicating /v1', () => {
    expect(buildChatCompletionsUrl('https://openrouter.ai/api/v1')).toBe(
      'https://openrouter.ai/api/v1/chat/completions'
    );
    expect(buildChatCompletionsUrl('https://openrouter.ai/api/v1/')).toBe(
      'https://openrouter.ai/api/v1/chat/completions'
    );
    expect(buildChatCompletionsUrl('https://example.com')).toBe(
      'https://example.com/v1/chat/completions'
    );
    expect(buildChatCompletionsUrl('https://example.com/v1/chat/completions')).toBe(
      'https://example.com/v1/chat/completions'
    );
  });

  it('resolves custom base URLs and fallback models safely', () => {
    expect(resolveEffectiveBaseUrl('custom', 'http://localhost:1234/v1/')).toBe(
      'http://localhost:1234/v1'
    );
    expect(resolveEffectiveBaseUrl('nvidia', 'https://evil.example.com')).toBe(
      'https://integrate.api.nvidia.com/v1'
    );
    expect(resolveEffectiveModel('groq', '')).toBe('openai/gpt-oss-120b');
    expect(resolveEffectiveModel('groq', 'qwen/qwen3.8-27b')).toBe('qwen/qwen3.8-27b');
  });
});

describe('OpenAI-Compatible Adapter', () => {
  it('adds HTTP-Referer and X-Title headers only for OpenRouter', () => {
    const orHeaders = buildOpenAICompatHeaders({
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: 'or-test-key',
      referer: 'https://my-ide.example.com',
      appTitle: 'CODE IDE',
    });
    expect(orHeaders.Authorization).toBe('Bearer or-test-key');
    expect(orHeaders['HTTP-Referer']).toBe('https://my-ide.example.com');
    expect(orHeaders['X-Title']).toBe('CODE IDE');

    const groqHeaders = buildOpenAICompatHeaders({
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: 'groq-test-key',
    });
    expect(groqHeaders.Authorization).toBe('Bearer groq-test-key');
    expect(groqHeaders['HTTP-Referer']).toBeUndefined();
    expect(groqHeaders['X-Title']).toBeUndefined();

    const keylessHeaders = buildOpenAICompatHeaders({
      baseUrl: 'https://ai-gateway.kilo.ai/api/v1',
    });
    expect(keylessHeaders.Authorization).toBeUndefined();
  });

  it('redacts API keys in upstream error messages and marks 429/503 as retryable', async () => {
    const secret = 'sk-super-secret-value-12345';
    const mockFetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: { message: `Invalid token ${secret} (Bearer ${secret})`, code: 'rate_limit' },
          }),
          {
            status: 429,
            headers: { 'content-type': 'application/json', 'retry-after': '5' },
          }
        )
      )
    );

    await expect(
      callOpenAICompat({
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: secret,
        model: 'openai/gpt-oss-120b',
        messages: [{ role: 'user', content: 'hi' }],
        fetchImpl: mockFetch,
      })
    ).rejects.toMatchObject({
      name: 'OpenAICompatError',
      status: 429,
      isRetryable: true,
      retryAfterMs: 5000,
    });

    try {
      await callOpenAICompat({
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: secret,
        model: 'openai/gpt-oss-120b',
        messages: [{ role: 'user', content: 'hi' }],
        fetchImpl: mockFetch,
      });
    } catch (err) {
      expect((err as Error).message).not.toContain(secret);
      expect((err as Error).message).toContain('[REDACTED]');
    }
  });

  it('converts Gemini tool declarations and multi-turn contents to OpenAI format', () => {
    const tools = convertGeminiDeclarationsToOpenAITools([
      {
        name: 'proposeDiff',
        description: 'Propose edit',
        parameters: {
          type: 'OBJECT',
          properties: {
            filePath: { type: 'STRING', description: 'path' },
            updatedContent: { type: 'STRING', description: 'content' },
          },
          required: ['filePath', 'updatedContent'],
        },
      },
    ]);
    expect(tools[0].function.parameters.type).toBe('object');
    expect((tools[0].function.parameters.properties as Record<string, { type: string }>).filePath.type).toBe('string');

    const messages = convertGeminiContentsToOpenAIMessages('sys prompt', [
      { role: 'user', parts: [{ text: 'Read file' }] },
      {
        role: 'model',
        parts: [{ functionCall: { id: 'c1', name: 'readFile', args: { path: 'a.ts' } } }],
      },
      {
        role: 'user',
        parts: [{ functionResponse: { id: 'c1', name: 'readFile', response: { content: 'hi' } } }],
      },
    ]);
    expect(messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'tool']);
    expect(messages[2].tool_calls?.[0].id).toBe('c1');
    expect(messages[3].tool_call_id).toBe('c1');

    const modelContent = buildAgentModelContentFromOpenAI('Reviewing diff', [
      { id: 'c2', name: 'proposeDiff', args: { filePath: 'a.ts', updatedContent: 'x', summary: 's' } },
    ]);
    expect(modelContent.role).toBe('model');
    expect(modelContent.parts).toHaveLength(2);
  });

  it('parses SSE streams from OpenAI-compatible endpoints', async () => {
    const ssePayload = [
      'data: {"choices":[{"delta":{"content":"Hello "}}]}',
      'data: {"choices":[{"delta":{"content":"world"}}]}',
      'data: {"usage":{"prompt_tokens":10,"completion_tokens":2}}',
      'data: [DONE]',
    ].join('\n\n') + '\n\n';

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(ssePayload, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      })
    );

    const events = [];
    for await (const ev of streamOpenAICompat({
      baseUrl: 'https://openrouter.ai/api/v1',
      model: 'openrouter/free',
      messages: [{ role: 'user', content: 'Say hi' }],
      fetchImpl: mockFetch,
    })) {
      events.push(ev);
    }

    expect(events.filter((e) => e.type === 'text').map((e) => e.delta).join('')).toBe('Hello world');
    expect(events.some((e) => e.type === 'usage')).toBe(true);
    expect(events.at(-1)?.type).toBe('done');
  });
});

describe('Hybrid Routing, SSRF Guards & Fallback Chain', () => {
  it('blocks non-HTTPS and private/metadata URLs through server proxy', () => {
    expect(validateProxyBaseUrl('http://localhost:11434/v1').ok).toBe(false);
    expect(validateProxyBaseUrl('https://127.0.0.1/v1').ok).toBe(false);
    expect(validateProxyBaseUrl('https://169.254.169.254/latest/meta-data').ok).toBe(false);
    expect(validateProxyBaseUrl('https://10.0.0.1/v1').ok).toBe(false);
    expect(validateProxyBaseUrl('https://192.168.1.10/v1').ok).toBe(false);
    expect(validateProxyBaseUrl('https://user:pass@openrouter.ai/api/v1').ok).toBe(false);
    expect(validateProxyBaseUrl('https://openrouter.ai/api/v1').ok).toBe(true);
    expect(validateProxyBaseUrl('https://integrate.api.nvidia.com/v1').ok).toBe(true);
  });

  it('builds server fallback chain in strict order nvidia -> groq -> openrouter -> gemini', () => {
    expect(SERVER_FALLBACK_ORDER).toEqual(['nvidia', 'groq', 'openrouter', 'gemini']);

    const chain = buildServerFallbackChain({
      GEMINI_API_KEY: 'gem-key',
      OPENROUTER_API_KEY: 'or-key',
      GROQ_API_KEY: 'groq-key',
      NVIDIA_API_KEY: 'nv-key',
    });
    expect(chain.map((t) => t.presetId)).toEqual(['nvidia', 'groq', 'openrouter', 'gemini']);
  });

  it('prioritizes BYOK credentials over server fallback keys', () => {
    const reqHeaders = new Headers({
      'x-ai-provider': 'nvidia',
      'x-ai-api-key': 'user-nv-key',
      'x-ai-model': 'deepseek-ai/deepseek-v4.1-flash',
    });
    const parsed = extractClientAIHeaders(reqHeaders);
    const resolved = resolveAIRoutePlan({
      headers: parsed,
      env: { GEMINI_API_KEY: 'server-gem-key' },
    });

    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.plan.mode).toBe('byok');
    expect(resolved.plan.targets).toHaveLength(1);
    expect(resolved.plan.targets[0]).toMatchObject({
      presetId: 'nvidia',
      apiKey: 'user-nv-key',
      model: 'deepseek-ai/deepseek-v4.1-flash',
      baseUrl: 'https://integrate.api.nvidia.com/v1',
    });
  });

  it('routes keyless Kilo AI Gateway without requiring an API key', () => {
    const resolved = resolveAIRoutePlan({
      headers: extractClientAIHeaders(new Headers({ 'x-ai-provider': 'kilo' })),
      env: {},
    });
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.plan.mode).toBe('keyless');
    expect(resolved.plan.targets[0].presetId).toBe('kilo');
    expect(resolved.plan.targets[0].apiKey).toBe('');
  });

  it('falls back automatically on 429 and 503, and stops on 401', async () => {
    const resolved = resolveAIRoutePlan({
      headers: extractClientAIHeaders(new Headers()),
      env: {
        NVIDIA_API_KEY: 'nv-key',
        GROQ_API_KEY: 'groq-key',
        OPENROUTER_API_KEY: 'or-key',
        GEMINI_API_KEY: 'gem-key',
      },
    });
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;

    const executed = await executeWithFallback(resolved.plan, async (target) => {
      if (target.presetId === 'nvidia') {
        throw new OpenAICompatError('Rate limited', 429);
      }
      if (target.presetId === 'groq') {
        throw new OpenAICompatError('Service unavailable', 503);
      }
      return `ok:${target.presetId}`;
    });

    expect(executed.result).toBe('ok:openrouter');
    expect(executed.target.presetId).toBe('openrouter');
    expect(executed.fallbackAttempts).toEqual([
      { presetId: 'nvidia', model: 'nvidia/nemotron-3-ultra-550b-a55b', status: 429 },
      { presetId: 'groq', model: 'openai/gpt-oss-120b', status: 503 },
    ]);

    await expect(
      executeWithFallback(resolved.plan, async (target) => {
        if (target.presetId === 'nvidia') {
          throw new OpenAICompatError('Unauthorized', 401);
        }
        return `ok:${target.presetId}`;
      })
    ).rejects.toMatchObject({ status: 401 });
  });
});

describe('useAIStore BYOK state & header builder', () => {
  beforeEach(() => {
    useAIStore.getState().resetBYOKConfig();
  });

  it('updates preset defaults and builds sanitized BYOK headers', () => {
    const store = useAIStore.getState();
    store.setSelectedPreset('openrouter');
    expect(useAIStore.getState().selectedModel).toBe('nvidia/nemotron-3-ultra-550b-a55b:free');

    expect(
      buildBYOKHeaders({
        selectedPreset: 'openrouter',
        customBaseUrl: '',
        userApiKey: '',
        selectedModel: '',
      })
    ).toEqual({
      'x-ai-provider': 'openrouter',
      'x-ai-model': 'nvidia/nemotron-3-ultra-550b-a55b:free',
    });

    store.setSelectedPreset('custom');
    store.setCustomBaseUrl('https://gateway.example.com/v1');
    store.setCustomModel('my-model');
    store.setUserApiKey('  user-secret  ');

    expect(buildBYOKHeaders(useAIStore.getState())).toEqual({
      'x-ai-provider': 'custom',
      'x-ai-model': 'my-model',
      'x-ai-base-url': 'https://gateway.example.com/v1',
      'x-ai-api-key': 'user-secret',
    });
  });
});

describe('Route /api/ai/chat hybrid handling & rate limit', () => {
  it('returns 429 with Retry-After header when rate limit is exceeded', async () => {
    const { POST } = await import('@/app/api/ai/chat/route');
    const ip = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;
    let lastStatus = 200;
    let retryAfter: string | null = null;

    for (let i = 0; i < 31; i += 1) {
      const req = new NextRequest('http://localhost:3000/api/ai/chat', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': ip,
        },
        body: JSON.stringify({ prompt: '' }),
      });
      const res = await POST(req);
      lastStatus = res.status;
      retryAfter = res.headers.get('retry-after');
    }

    expect(lastStatus).toBe(429);
    expect(Number(retryAfter)).toBeGreaterThanOrEqual(1);
  });
});
