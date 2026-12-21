import { buildChatCompletionsUrl, isOpenRouterUrl } from '@/lib/ai/presets';

export type OpenAIMessageRole = 'system' | 'user' | 'assistant' | 'tool';

export interface OpenAIToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface OpenAIMessage {
  role: OpenAIMessageRole;
  content: string | null;
  tool_calls?: OpenAIToolCall[];
  tool_call_id?: string;
  name?: string;
}

export interface OpenAIToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface OpenAICompatRequestOptions {
  baseUrl: string;
  apiKey?: string;
  model: string;
  messages: OpenAIMessage[];
  tools?: OpenAIToolDefinition[];
  toolChoice?: 'auto' | 'none';
  responseFormat?: { type: 'json_object' } | { type: 'text' };
  temperature?: number;
  maxTokens?: number;
  referer?: string;
  appTitle?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface OpenAICompatUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface NormalizedFunctionCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface OpenAICompatCompletionResult {
  text: string;
  toolCalls: OpenAIToolCall[];
  functionCalls: NormalizedFunctionCall[];
  usage: OpenAICompatUsage | null;
  model: string;
  finishReason: string | null;
}

export type OpenAICompatStreamEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_call_delta'; index: number; id?: string; name?: string; argumentsDelta?: string }
  | { type: 'usage'; usage: OpenAICompatUsage }
  | { type: 'done'; finishReason: string | null };

export class OpenAICompatError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly retryAfterMs?: number;
  readonly isRetryable: boolean;

  constructor(
    message: string,
    status: number,
    options?: { code?: string; retryAfterMs?: number }
  ) {
    super(message);
    this.name = 'OpenAICompatError';
    this.status = status;
    this.code = options?.code;
    this.retryAfterMs = options?.retryAfterMs;
    this.isRetryable = status === 429 || status === 503;
  }
}

export function buildOpenAICompatHeaders(options: {
  baseUrl: string;
  apiKey?: string;
  referer?: string;
  appTitle?: string;
}): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const trimmedKey = options.apiKey?.trim();
  if (trimmedKey) {
    headers.Authorization = `Bearer ${trimmedKey}`;
  }

  if (isOpenRouterUrl(options.baseUrl)) {
    headers['HTTP-Referer'] =
      options.referer?.trim() ||
      (typeof process !== 'undefined' ? process.env.APP_URL?.trim() : '') ||
      'https://code-ide.local';
    headers['X-Title'] = options.appTitle?.trim() || 'CODE IDE';
  }

  return headers;
}

function parseRetryAfterMs(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const dateMs = Date.parse(headerValue);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return undefined;
}

function sanitizeErrorMessage(raw: string, status: number, apiKey?: string): string {
  let msg = raw.trim() || `Upstream provider returned HTTP ${status}.`;
  if (apiKey && apiKey.trim().length >= 4) {
    msg = msg.split(apiKey.trim()).join('[REDACTED]');
  }
  // Prevent echoing Bearer tokens if an upstream service includes them in errors
  msg = msg.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]');
  return msg.slice(0, 500);
}

async function parseUpstreamError(
  response: Response,
  apiKey?: string
): Promise<OpenAICompatError> {
  let rawMessage = '';
  let code: string | undefined;

  try {
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const payload = (await response.json()) as {
        error?: { message?: string; code?: string | number } | string;
        message?: string;
      };
      if (typeof payload.error === 'string') {
        rawMessage = payload.error;
      } else if (payload.error && typeof payload.error === 'object') {
        rawMessage = payload.error.message ?? '';
        code = payload.error.code !== undefined ? String(payload.error.code) : undefined;
      } else if (typeof payload.message === 'string') {
        rawMessage = payload.message;
      }
    } else {
      rawMessage = await response.text();
    }
  } catch {
    rawMessage = '';
  }

  return new OpenAICompatError(
    sanitizeErrorMessage(rawMessage, response.status, apiKey),
    response.status,
    {
      code,
      retryAfterMs: parseRetryAfterMs(response.headers.get('retry-after')),
    }
  );
}

export function safeParseToolArguments(rawArgs: string): Record<string, unknown> {
  if (!rawArgs || !rawArgs.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(rawArgs);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function buildRequestBody(options: OpenAICompatRequestOptions, stream: boolean): string {
  const payload: Record<string, unknown> = {
    model: options.model,
    messages: options.messages,
    stream,
  };

  if (options.tools && options.tools.length > 0) {
    payload.tools = options.tools;
    payload.tool_choice = options.toolChoice ?? 'auto';
  }

  if (options.responseFormat) {
    payload.response_format = options.responseFormat;
  }

  if (typeof options.temperature === 'number') {
    payload.temperature = options.temperature;
  }

  if (typeof options.maxTokens === 'number') {
    payload.max_tokens = options.maxTokens;
  }

  if (stream) {
    payload.stream_options = { include_usage: true };
  }

  return JSON.stringify(payload);
}

function createAbortSignal(external?: AbortSignal, timeoutMs = 60_000): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`AI provider request timed out after ${timeoutMs}ms.`));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(external?.reason ?? new Error('Request aborted by client.'));
  };

  if (external) {
    if (external.aborted) {
      onExternalAbort();
    } else {
      external.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      external?.removeEventListener('abort', onExternalAbort);
    },
  };
}

/**
 * Executes a non-streaming OpenAI-compatible POST /v1/chat/completions call.
 */
export async function callOpenAICompat(
  options: OpenAICompatRequestOptions
): Promise<OpenAICompatCompletionResult> {
  const url = buildChatCompletionsUrl(options.baseUrl);
  const headers = buildOpenAICompatHeaders({
    baseUrl: options.baseUrl,
    apiKey: options.apiKey,
    referer: options.referer,
    appTitle: options.appTitle,
  });
  const fetchFn = options.fetchImpl ?? fetch;
  const { signal, cleanup } = createAbortSignal(options.signal, options.timeoutMs);

  try {
    const response = await fetchFn(url, {
      method: 'POST',
      headers,
      signal,
      body: buildRequestBody(options, false),
    });

    if (!response.ok) {
      throw await parseUpstreamError(response, options.apiKey);
    }

    const data = (await response.json()) as {
      model?: string;
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: OpenAIToolCall[];
        };
        finish_reason?: string | null;
      }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
      };
    };

    const choice = data.choices?.[0];
    const message = choice?.message;
    const toolCalls = Array.isArray(message?.tool_calls) ? message.tool_calls : [];

    const functionCalls: NormalizedFunctionCall[] = toolCalls
      .filter((tc) => tc.type === 'function' && Boolean(tc.function?.name))
      .map((tc, idx) => ({
        id: tc.id || `call_${idx}`,
        name: tc.function.name,
        args: safeParseToolArguments(tc.function.arguments),
      }));

    return {
      text: typeof message?.content === 'string' ? message.content : '',
      toolCalls,
      functionCalls,
      usage: data.usage
        ? {
            inputTokens: data.usage.prompt_tokens ?? 0,
            outputTokens: data.usage.completion_tokens ?? 0,
          }
        : null,
      model: data.model || options.model,
      finishReason: choice?.finish_reason ?? null,
    };
  } finally {
    cleanup();
  }
}

/**
 * Executes a streaming SSE OpenAI-compatible POST /v1/chat/completions call,
 * yielding incremental text and tool call deltas.
 */
export async function* streamOpenAICompat(
  options: OpenAICompatRequestOptions
): AsyncGenerator<OpenAICompatStreamEvent, void, unknown> {
  const url = buildChatCompletionsUrl(options.baseUrl);
  const headers = buildOpenAICompatHeaders({
    baseUrl: options.baseUrl,
    apiKey: options.apiKey,
    referer: options.referer,
    appTitle: options.appTitle,
  });
  const fetchFn = options.fetchImpl ?? fetch;
  const { signal, cleanup } = createAbortSignal(options.signal, options.timeoutMs);

  try {
    const response = await fetchFn(url, {
      method: 'POST',
      headers,
      signal,
      body: buildRequestBody(options, true),
    });

    if (!response.ok) {
      throw await parseUpstreamError(response, options.apiKey);
    }

    if (!response.body) {
      throw new OpenAICompatError('Streaming response body is empty.', 502);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue;
        if (!trimmed.startsWith('data:')) continue;

        const dataStr = trimmed.slice(5).trim();
        if (dataStr === '[DONE]') {
          yield { type: 'done', finishReason: 'stop' };
          return;
        }

        let chunk: {
          choices?: Array<{
            delta?: {
              content?: string;
              tool_calls?: Array<{
                index?: number;
                id?: string;
                function?: { name?: string; arguments?: string };
              }>;
            };
            finish_reason?: string | null;
          }>;
          usage?: {
            prompt_tokens?: number;
            completion_tokens?: number;
          };
        };

        try {
          chunk = JSON.parse(dataStr);
        } catch {
          continue;
        }

        if (chunk.usage) {
          yield {
            type: 'usage',
            usage: {
              inputTokens: chunk.usage.prompt_tokens ?? 0,
              outputTokens: chunk.usage.completion_tokens ?? 0,
            },
          };
        }

        const choice = chunk.choices?.[0];
        const delta = choice?.delta;

        if (typeof delta?.content === 'string' && delta.content.length > 0) {
          yield { type: 'text', delta: delta.content };
        }

        if (Array.isArray(delta?.tool_calls)) {
          for (const tc of delta.tool_calls) {
            yield {
              type: 'tool_call_delta',
              index: tc.index ?? 0,
              id: tc.id,
              name: tc.function?.name,
              argumentsDelta: tc.function?.arguments,
            };
          }
        }

        if (choice?.finish_reason) {
          yield { type: 'done', finishReason: choice.finish_reason };
        }
      }
    }
  } finally {
    cleanup();
  }
}

export interface GeminiLikePart {
  text?: string;
  functionCall?: {
    id?: string;
    name?: string;
    args?: Record<string, unknown>;
  };
  functionResponse?: {
    id?: string;
    name?: string;
    response?: Record<string, unknown>;
  };
}

export interface GeminiLikeContent {
  role?: string;
  parts?: GeminiLikePart[];
}

export interface GeminiLikeFunctionDeclaration {
  name?: string;
  description?: string;
  parameters?: {
    type?: unknown;
    properties?: Record<string, { type?: unknown; description?: string }>;
    required?: string[];
  };
}

function normalizeSchemaType(value: unknown): string {
  const s = String(value ?? 'string').toLowerCase();
  if (s === 'object' || s === 'array' || s === 'string' || s === 'number' || s === 'integer' || s === 'boolean') {
    return s;
  }
  return 'string';
}

/**
 * Converts CODE IDE's Gemini FunctionDeclarations into OpenAI-compatible tool definitions.
 */
export function convertGeminiDeclarationsToOpenAITools(
  declarations: GeminiLikeFunctionDeclaration[]
): OpenAIToolDefinition[] {
  return declarations
    .filter((decl) => Boolean(decl.name))
    .map((decl) => {
      const properties: Record<string, { type: string; description?: string }> = {};
      for (const [propName, propDef] of Object.entries(decl.parameters?.properties ?? {})) {
        properties[propName] = {
          type: normalizeSchemaType(propDef.type),
          ...(propDef.description ? { description: propDef.description } : {}),
        };
      }
      return {
        type: 'function',
        function: {
          name: decl.name!,
          description: decl.description ?? '',
          parameters: {
            type: 'object',
            properties,
            ...(decl.parameters?.required ? { required: decl.parameters.required } : {}),
          },
        },
      };
    });
}

/**
 * Converts the multi-turn Gemini `contents` payload used by `/api/ai/agent`
 * into OpenAI `chat/completions` messages, preserving tool calls and tool responses.
 */
export function convertGeminiContentsToOpenAIMessages(
  systemInstruction: string,
  contents: GeminiLikeContent[]
): OpenAIMessage[] {
  const messages: OpenAIMessage[] = [];
  if (systemInstruction.trim()) {
    messages.push({ role: 'system', content: systemInstruction });
  }

  let syntheticCallCounter = 0;

  for (const item of contents) {
    const parts = Array.isArray(item.parts) ? item.parts : [];
    const role = item.role === 'model' ? 'assistant' : 'user';

    if (role === 'assistant') {
      const textParts: string[] = [];
      const toolCalls: OpenAIToolCall[] = [];

      for (const part of parts) {
        if (typeof part.text === 'string' && part.text.length > 0) {
          textParts.push(part.text);
        }
        if (part.functionCall?.name) {
          syntheticCallCounter += 1;
          toolCalls.push({
            id: part.functionCall.id || `call_${syntheticCallCounter}`,
            type: 'function',
            function: {
              name: part.functionCall.name,
              arguments: JSON.stringify(part.functionCall.args ?? {}),
            },
          });
        }
      }

      if (textParts.length > 0 || toolCalls.length > 0) {
        messages.push({
          role: 'assistant',
          content: textParts.length > 0 ? textParts.join('\n') : null,
          ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
        });
      }
      continue;
    }

    const userTextParts: string[] = [];
    for (const part of parts) {
      if (typeof part.text === 'string' && part.text.length > 0) {
        userTextParts.push(part.text);
      }
      if (part.functionResponse?.name) {
        messages.push({
          role: 'tool',
          tool_call_id: part.functionResponse.id || `call_${part.functionResponse.name}`,
          name: part.functionResponse.name,
          content: JSON.stringify(part.functionResponse.response ?? {}),
        });
      }
    }

    if (userTextParts.length > 0) {
      messages.push({
        role: 'user',
        content: userTextParts.join('\n'),
      });
    }
  }

  return messages;
}

/**
 * Converts OpenAI normalized tool calls back into the `modelContent` shape
 * expected by `AIAssistantPanel.tsx`'s multi-turn agent loop.
 */
export function buildAgentModelContentFromOpenAI(
  text: string,
  functionCalls: NormalizedFunctionCall[]
): { role: 'model'; parts: GeminiLikePart[] } {
  const parts: GeminiLikePart[] = [];
  if (text.trim()) {
    parts.push({ text });
  }
  for (const fc of functionCalls) {
    parts.push({
      functionCall: {
        id: fc.id,
        name: fc.name,
        args: fc.args,
      },
    });
  }
  return { role: 'model', parts };
}
