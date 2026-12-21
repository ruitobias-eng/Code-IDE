import { NextRequest, NextResponse } from 'next/server';
import {
  type AIProviderPresetId,
  type AIProviderProtocol,
  SERVER_FALLBACK_ORDER,
  getPresetById,
  isProviderPresetId,
  normalizeBaseUrl,
  resolveEffectiveModel,
} from '@/lib/ai/presets';
import { checkRateLimit, type RateLimitResult } from '@/lib/rate-limit';
import { OpenAICompatError } from '@/services/ai/openaiCompatProvider';

export const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-3.5-flash-lite',
]);

export interface ClientAIHeaders {
  provider: AIProviderPresetId | null;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface AIRouteTarget {
  presetId: AIProviderPresetId;
  protocol: AIProviderProtocol;
  baseUrl: string;
  apiKey: string;
  model: string;
  mode: 'byok' | 'keyless' | 'fallback';
}

export interface AIRoutePlan {
  mode: 'byok' | 'keyless' | 'fallback';
  targets: AIRouteTarget[];
}

export interface FallbackExecutionResult<T> {
  result: T;
  target: AIRouteTarget;
  fallbackAttempts: Array<{ presetId: AIProviderPresetId; model: string; status: number }>;
}

const KNOWN_PRESET_BASE_URLS = new Set<string>([
  'https://openrouter.ai/api/v1',
  'https://integrate.api.nvidia.com/v1',
  'https://api.groq.com/openai/v1',
  'https://ai-gateway.kilo.ai/api/v1',
]);

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80:')
  ) {
    return true;
  }

  // IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
  const v4Mapped = host.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const ipv4Candidate = v4Mapped ? v4Mapped[1] : host;

  const ipv4Match = ipv4Candidate.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  }

  return false;
}

/**
 * Validates user-supplied base URLs before any server-side proxy request is made.
 * Blocks non-HTTPS schemes, embedded credentials, loopback, private, and link-local metadata hosts.
 */
export function validateProxyBaseUrl(
  rawUrl: string,
  env: Record<string, string | undefined> = process.env
): { ok: true; url: string } | { ok: false; error: string } {
  const normalized = normalizeBaseUrl(rawUrl);
  if (!normalized) {
    return { ok: false, error: 'Custom provider base URL cannot be empty.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { ok: false, error: 'Invalid provider base URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Server proxy requires an https:// base URL. Use local browser mode for http://localhost endpoints.',
    };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Provider base URL must not contain embedded credentials.' };
  }

  if (isPrivateOrBlockedHostname(parsed.hostname)) {
    return { ok: false, error: 'Provider base URL host is not permitted through the server proxy.' };
  }

  // Known presets are always permitted
  if (KNOWN_PRESET_BASE_URLS.has(normalized)) {
    return { ok: true, url: normalized };
  }

  // Optional strict allowlist for custom hosts in hardened deployments
  const allowlistRaw = (env.AI_ALLOWED_CUSTOM_HOSTS ?? '').trim();
  if (allowlistRaw) {
    const allowedHosts = new Set(
      allowlistRaw
        .split(',')
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean)
    );
    if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
      return { ok: false, error: 'Custom provider host is not in AI_ALLOWED_CUSTOM_HOSTS.' };
    }
  }

  return { ok: true, url: normalized };
}

function sanitizeHeaderValue(value: string | null, maxLength = 512): string {
  if (!value) return '';
  // Strip control characters/newlines to guard against header injection
  return value.replace(/[\r\n\0]/g, '').trim().slice(0, maxLength);
}

/**
 * Extracts BYOK routing headers without ever logging or returning API key values.
 */
export function extractClientAIHeaders(headers: Headers): ClientAIHeaders {
  const rawProvider = sanitizeHeaderValue(headers.get('x-ai-provider'), 64).toLowerCase();
  return {
    provider: isProviderPresetId(rawProvider) ? rawProvider : null,
    baseUrl: sanitizeHeaderValue(headers.get('x-ai-base-url'), 512),
    apiKey: sanitizeHeaderValue(headers.get('x-ai-api-key'), 512),
    model: sanitizeHeaderValue(headers.get('x-ai-model'), 256),
  };
}

function getEnvKeyForPreset(
  presetId: AIProviderPresetId,
  env: Record<string, string | undefined>
): string {
  const preset = getPresetById(presetId);
  if (!preset.envKeyName) return '';
  return (env[preset.envKeyName] ?? '').trim();
}

function sanitizeGeminiModel(model: string): string {
  return ALLOWED_GEMINI_MODELS.has(model) ? model : 'gemini-4-hydrogen';
}

/**
 * Builds the ordered server-managed fallback chain:
 * 1. NVIDIA NIM (NVIDIA_API_KEY)
 * 2. Groq (GROQ_API_KEY)
 * 3. OpenRouter Free (OPENROUTER_API_KEY)
 * 4. Gemini (GEMINI_API_KEY)
 */
export function buildServerFallbackChain(
  env: Record<string, string | undefined> = process.env,
  requestedGeminiModel?: string
): AIRouteTarget[] {
  const targets: AIRouteTarget[] = [];

  for (const presetId of SERVER_FALLBACK_ORDER) {
    const apiKey = getEnvKeyForPreset(presetId, env);
    if (!apiKey) continue;
    const preset = getPresetById(presetId);
    const model =
      presetId === 'gemini'
        ? sanitizeGeminiModel(requestedGeminiModel ?? preset.defaultModel)
        : preset.defaultModel;

    targets.push({
      presetId,
      protocol: preset.protocol,
      baseUrl: preset.baseUrl,
      apiKey,
      model,
      mode: 'fallback',
    });
  }

  return targets;
}

/**
 * Resolves the hybrid execution plan:
 * - BYOK (priority): user-supplied API key (`x-ai-api-key`) or custom HTTPS proxy target.
 * - Keyless: presets that do not require an API key (e.g. Kilo AI Gateway).
 * - Fallback: server `.env` keys in strict order (`nvidia -> groq -> openrouter -> gemini`).
 */
export function resolveAIRoutePlan(options: {
  headers: ClientAIHeaders;
  bodyModel?: string;
  env?: Record<string, string | undefined>;
}): { ok: true; plan: AIRoutePlan } | { ok: false; status: number; error: string } {
  const env = options.env ?? process.env;
  const { provider, baseUrl, apiKey, model: headerModel } = options.headers;
  const bodyModel = typeof options.bodyModel === 'string' ? options.bodyModel.trim() : '';

  // 1. BYOK Mode (highest priority when the user provides their own key)
  if (apiKey) {
    const presetId: AIProviderPresetId = provider ?? 'openrouter';
    const preset = getPresetById(presetId);

    if (preset.protocol === 'gemini') {
      const effectiveModel = sanitizeGeminiModel(headerModel || bodyModel || preset.defaultModel);
      return {
        ok: true,
        plan: {
          mode: 'byok',
          targets: [
            {
              presetId: 'gemini',
              protocol: 'gemini',
              baseUrl: '',
              apiKey,
              model: effectiveModel,
              mode: 'byok',
            },
          ],
        },
      };
    }

    const candidateUrl = preset.editableBaseUrl ? baseUrl || preset.baseUrl : preset.baseUrl;
    const urlCheck = validateProxyBaseUrl(candidateUrl, env);
    if (!urlCheck.ok) {
      return { ok: false, status: 400, error: urlCheck.error };
    }

    return {
      ok: true,
      plan: {
        mode: 'byok',
        targets: [
          {
            presetId,
            protocol: 'openai-compat',
            baseUrl: urlCheck.url,
            apiKey,
            model: resolveEffectiveModel(presetId, headerModel || bodyModel),
            mode: 'byok',
          },
        ],
      },
    };
  }

  // 2. Keyless External Gateway (e.g. Kilo AI Gateway without requiring an API key)
  if (provider === 'kilo') {
    const preset = getPresetById('kilo');
    const urlCheck = validateProxyBaseUrl(preset.baseUrl, env);
    if (!urlCheck.ok) {
      return { ok: false, status: 400, error: urlCheck.error };
    }
    return {
      ok: true,
      plan: {
        mode: 'keyless',
        targets: [
          {
            presetId: 'kilo',
            protocol: 'openai-compat',
            baseUrl: urlCheck.url,
            apiKey: '',
            model: resolveEffectiveModel('kilo', headerModel || bodyModel),
            mode: 'keyless',
          },
        ],
      },
    };
  }

  // 3. Explicit Custom external HTTPS endpoint without API key (e.g. open proxy/gateway)
  if (provider === 'custom' && baseUrl) {
    const urlCheck = validateProxyBaseUrl(baseUrl, env);
    if (!urlCheck.ok) {
      return { ok: false, status: 400, error: urlCheck.error };
    }
    return {
      ok: true,
      plan: {
        mode: 'byok',
        targets: [
          {
            presetId: 'custom',
            protocol: 'openai-compat',
            baseUrl: urlCheck.url,
            apiKey: '',
            model: resolveEffectiveModel('custom', headerModel || bodyModel),
            mode: 'byok',
          },
        ],
      },
    };
  }

  // 4. Server-managed Fallback Mode (Demo / No user API key)
  const fallbackTargets = buildServerFallbackChain(env, headerModel || bodyModel);

  // Preserve explicit native Gemini selection when GEMINI_API_KEY is available,
  // while keeping other configured providers as automatic 429/503 fallbacks.
  if (provider === 'gemini') {
    const geminiIdx = fallbackTargets.findIndex((t) => t.presetId === 'gemini');
    if (geminiIdx > 0) {
      const [geminiTarget] = fallbackTargets.splice(geminiIdx, 1);
      fallbackTargets.unshift(geminiTarget);
    }
  }

  if (fallbackTargets.length === 0) {
    return {
      ok: false,
      status: 503,
      error:
        'No AI provider keys are configured on the server. Configure GEMINI_API_KEY, NVIDIA_API_KEY, GROQ_API_KEY, or OPENROUTER_API_KEY, or provide your own BYOK key in AI Assistant settings.',
    };
  }

  return {
    ok: true,
    plan: {
      mode: 'fallback',
      targets: fallbackTargets,
    },
  };
}

export function extractErrorStatus(err: unknown): number | null {
  if (err instanceof OpenAICompatError) {
    return err.status;
  }
  if (err && typeof err === 'object') {
    const record = err as { status?: unknown; code?: unknown; message?: unknown };
    if (typeof record.status === 'number') return record.status;
    if (typeof record.code === 'number') return record.code;
    const msg = typeof record.message === 'string' ? record.message : '';
    if (/RESOURCE_EXHAUSTED|\b429\b|rate.?limit/i.test(msg)) return 429;
    if (/UNAVAILABLE|\b503\b|overloaded/i.test(msg)) return 503;
  }
  return null;
}

export function isFallbackEligibleError(err: unknown): boolean {
  const status = extractErrorStatus(err);
  return status === 429 || status === 503;
}

/**
 * Executes a provider call across the resolved plan targets, automatically
 * falling back to the next provider strictly on HTTP 429 or 503 errors.
 */
export async function executeWithFallback<T>(
  plan: AIRoutePlan,
  runner: (target: AIRouteTarget) => Promise<T>
): Promise<FallbackExecutionResult<T>> {
  const fallbackAttempts: Array<{ presetId: AIProviderPresetId; model: string; status: number }> = [];
  let lastError: unknown;

  for (let i = 0; i < plan.targets.length; i += 1) {
    const target = plan.targets[i];
    const hasNext = i < plan.targets.length - 1;
    try {
      const result = await runner(target);
      return { result, target, fallbackAttempts };
    } catch (err) {
      lastError = err;
      const status = extractErrorStatus(err) ?? 500;
      if (hasNext && isFallbackEligibleError(err)) {
        fallbackAttempts.push({ presetId: target.presetId, model: target.model, status });
        continue;
      }
      throw err;
    }
  }

  throw lastError ?? new Error('All configured AI providers failed.');
}

export function getClientRateLimitKey(req: NextRequest, scope: string): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = req.headers.get('x-real-ip')?.trim();
  const ip = forwarded || realIp || 'local';
  return `ai:${scope}:${ip}`;
}

export function enforceAIRateLimit(
  req: NextRequest,
  scope: string,
  limit = 30,
  windowMs = 60_000
): { allowed: true; headers: Record<string, string> } | { allowed: false; response: NextResponse } {
  const result: RateLimitResult = checkRateLimit(
    getClientRateLimitKey(req, scope),
    limit,
    windowMs
  );
  const retryAfterSeconds = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
  const rateHeaders: Record<string, string> = {
    'X-RateLimit-Limit': String(limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
  };

  if (!result.allowed) {
    return {
      allowed: false,
      response: NextResponse.json(
        {
          error: 'Rate limit exceeded for AI requests. Please wait a moment or configure your own BYOK API key.',
        },
        {
          status: 429,
          headers: {
            ...rateHeaders,
            'Retry-After': String(retryAfterSeconds),
          },
        }
      ),
    };
  }

  return { allowed: true, headers: rateHeaders };
}
