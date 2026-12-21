import { GoogleGenAI, Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import {
  enforceAIRateLimit,
  executeWithFallback,
  extractClientAIHeaders,
  extractErrorStatus,
  resolveAIRoutePlan,
} from '@/lib/ai/routing';
import {
  OpenAICompatError,
  callOpenAICompat,
  streamOpenAICompat,
} from '@/services/ai/openaiCompatProvider';

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseProposedEditPayload(rawText: string): {
  explanation?: string;
  updatedFileContent?: string;
} {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate) as {
      explanation?: unknown;
      updatedFileContent?: unknown;
    };
    return {
      explanation: typeof parsed.explanation === 'string' ? parsed.explanation : undefined,
      updatedFileContent:
        typeof parsed.updatedFileContent === 'string' ? parsed.updatedFileContent : undefined,
    };
  } catch {
    return { explanation: trimmed };
  }
}

export async function POST(req: NextRequest) {
  const rateLimit = enforceAIRateLimit(req, 'chat', 30, 60_000);
  if (!rateLimit.allowed) {
    return rateLimit.response;
  }

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400, headers: rateLimit.headers }
      );
    }

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const mode = typeof body.mode === 'string' ? body.mode : 'ASK';
    const contextText = typeof body.context === 'string' ? body.context : '';
    const activeFilePath = typeof body.activeFilePath === 'string' ? body.activeFilePath : '';
    const requestCodeEdit = Boolean(body.requestCodeEdit && activeFilePath);
    const wantsStream = Boolean(body.stream && !requestCodeEdit);

    if (!prompt) {
      return NextResponse.json(
        { error: 'Prompt cannot be empty.' },
        { status: 400, headers: rateLimit.headers }
      );
    }

    const clientHeaders = extractClientAIHeaders(req.headers);
    const routeResult = resolveAIRoutePlan({
      headers: clientHeaders,
      bodyModel: typeof body.model === 'string' ? body.model : undefined,
    });

    if (!routeResult.ok) {
      return NextResponse.json(
        { error: routeResult.error },
        { status: routeResult.status, headers: rateLimit.headers }
      );
    }

    const systemInstruction = [
      'You are the integrated AI coding assistant inside CODE IDE.',
      `Current mode: ${mode}.`,
      'Be concise, accurate, and grounded strictly in the provided workspace context.',
      'Never invent non-existent files or claim commands were executed when they were not.',
      requestCodeEdit
        ? `The user is requesting a proposed edit for "${activeFilePath}". Return ONLY a JSON object with keys "explanation" (string) and "updatedFileContent" (complete updated file content string) so the IDE can display an Inline Diff.`
        : 'Respond clearly with practical engineering guidance and minimal, accurate code examples.',
    ].join(' ');

    const fullContents = contextText
      ? `Workspace Context:\n${contextText}\n\nUser Request:\n${prompt}`
      : prompt;

    // Optional SSE streaming path (non-diff chat)
    if (wantsStream) {
      const target = routeResult.plan.targets[0];
      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const send = (payload: Record<string, unknown>) => {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          };
          try {
            send({
              type: 'meta',
              provider: target.presetId,
              model: target.model,
              routingMode: target.mode,
            });
            if (target.protocol === 'gemini') {
              const ai = createGeminiClient(target.apiKey);
              const geminiStream = await ai.models.generateContentStream({
                model: target.model,
                contents: fullContents,
                config: { systemInstruction },
              });
              for await (const chunk of geminiStream) {
                const delta = chunk.text ?? '';
                if (delta) send({ type: 'delta', text: delta });
              }
            } else {
              for await (const ev of streamOpenAICompat({
                baseUrl: target.baseUrl,
                apiKey: target.apiKey,
                model: target.model,
                messages: [
                  { role: 'system', content: systemInstruction },
                  { role: 'user', content: fullContents },
                ],
                referer: req.headers.get('origin') ?? undefined,
                appTitle: 'CODE IDE',
              })) {
                if (ev.type === 'text') {
                  send({ type: 'delta', text: ev.delta });
                } else if (ev.type === 'usage') {
                  send({ type: 'usage', usage: ev.usage });
                }
              }
            }
            send({ type: 'done' });
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Streaming failed.';
            send({ type: 'error', error: msg });
          } finally {
            controller.close();
          }
        },
      });

      return new NextResponse(stream, {
        status: 200,
        headers: {
          ...rateLimit.headers,
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        },
      });
    }

    const executed = await executeWithFallback(routeResult.plan, async (target) => {
      if (target.protocol === 'gemini') {
        const ai = createGeminiClient(target.apiKey);
        if (requestCodeEdit) {
          const response = await ai.models.generateContent({
            model: target.model,
            contents: fullContents,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  explanation: {
                    type: Type.STRING,
                    description: 'Brief technical summary of the proposed code changes.',
                  },
                  updatedFileContent: {
                    type: Type.STRING,
                    description: 'Complete updated content for the target file.',
                  },
                },
                required: ['explanation', 'updatedFileContent'],
              },
            },
          });
          const parsed = parseProposedEditPayload(response.text ?? '{}');
          return {
            text: parsed.explanation || 'Proposed code changes prepared.',
            proposedEdit: parsed.updatedFileContent
              ? { filePath: activeFilePath, content: parsed.updatedFileContent }
              : null,
            usage: response.usageMetadata
              ? {
                  inputTokens: response.usageMetadata.promptTokenCount ?? 0,
                  outputTokens: response.usageMetadata.candidatesTokenCount ?? 0,
                }
              : null,
          };
        }

        const response = await ai.models.generateContent({
          model: target.model,
          contents: fullContents,
          config: { systemInstruction },
        });
        return {
          text: response.text ?? '',
          proposedEdit: null,
          usage: response.usageMetadata
            ? {
                inputTokens: response.usageMetadata.promptTokenCount ?? 0,
                outputTokens: response.usageMetadata.candidatesTokenCount ?? 0,
              }
            : null,
        };
      }

      const completion = await callOpenAICompat({
        baseUrl: target.baseUrl,
        apiKey: target.apiKey,
        model: target.model,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: fullContents },
        ],
        ...(requestCodeEdit ? { responseFormat: { type: 'json_object' as const } } : {}),
        referer: req.headers.get('origin') ?? undefined,
        appTitle: 'CODE IDE',
      });

      if (requestCodeEdit) {
        const parsed = parseProposedEditPayload(completion.text);
        return {
          text: parsed.explanation || 'Proposed code changes prepared.',
          proposedEdit: parsed.updatedFileContent
            ? { filePath: activeFilePath, content: parsed.updatedFileContent }
            : null,
          usage: completion.usage,
        };
      }

      return {
        text: completion.text,
        proposedEdit: null,
        usage: completion.usage,
      };
    });

    return NextResponse.json(
      {
        ...executed.result,
        provider: executed.target.presetId,
        model: executed.target.model,
        routingMode: executed.target.mode,
        fallbackAttempts: executed.fallbackAttempts,
      },
      { headers: rateLimit.headers }
    );
  } catch (err) {
    const status =
      err instanceof OpenAICompatError
        ? err.status
        : extractErrorStatus(err) ?? 500;
    const message = err instanceof Error ? err.message : 'Unexpected server error calling AI API.';
    return NextResponse.json({ error: message }, { status, headers: rateLimit.headers });
  }
}
