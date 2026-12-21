import { type Content, type FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import {
  enforceAIRateLimit,
  executeWithFallback,
  extractClientAIHeaders,
  extractErrorStatus,
  resolveAIRoutePlan,
} from '@/lib/ai/routing';
import {
  type GeminiLikeContent,
  type GeminiLikeFunctionDeclaration,
  OpenAICompatError,
  buildAgentModelContentFromOpenAI,
  callOpenAICompat,
  convertGeminiContentsToOpenAIMessages,
  convertGeminiDeclarationsToOpenAITools,
} from '@/services/ai/openaiCompatProvider';
import type { AgentPermissions } from '@/types/ide';

const TOOL_READ_FILE: FunctionDeclaration = {
  name: 'readFile',
  description: 'Read the full contents of a file in the current CODE IDE workspace.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      path: {
        type: Type.STRING,
        description: 'Relative workspace path, e.g. src/App.tsx or package.json',
      },
    },
    required: ['path'],
  },
};

const TOOL_SEARCH_WORKSPACE: FunctionDeclaration = {
  name: 'searchWorkspace',
  description: 'Search for a text substring across all files in the workspace.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description: 'Substring to search for across workspace files.',
      },
    },
    required: ['query'],
  },
};

const TOOL_PROPOSE_DIFF: FunctionDeclaration = {
  name: 'proposeDiff',
  description:
    'Propose code changes for a workspace file by opening an Inline Diff (Keep/Undo) in the Monaco Editor. Never claim edits are saved until the user accepts them.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      filePath: {
        type: Type.STRING,
        description: 'Target workspace file path to edit.',
      },
      updatedContent: {
        type: Type.STRING,
        description: 'Complete updated file content.',
      },
      summary: {
        type: Type.STRING,
        description: 'Concise 1-sentence summary of the proposed modification.',
      },
    },
    required: ['filePath', 'updatedContent', 'summary'],
  },
};

const TOOL_VALIDATE_JSON: FunctionDeclaration = {
  name: 'validateJson',
  description:
    'Validate JSON syntax in one file or across all .json files in the workspace and publish diagnostics.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      path: {
        type: Type.STRING,
        description: 'Optional relative path of a specific JSON file. Omit to validate all JSON files.',
      },
    },
  },
};

function buildAllowedDeclarations(permissions?: Partial<AgentPermissions>): FunctionDeclaration[] {
  const declarations: FunctionDeclaration[] = [];
  if (permissions?.readFiles !== false) {
    declarations.push(TOOL_READ_FILE, TOOL_SEARCH_WORKSPACE, TOOL_VALIDATE_JSON);
  }
  if (permissions?.editFiles !== false) {
    declarations.push(TOOL_PROPOSE_DIFF);
  }
  return declarations;
}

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

export async function POST(req: NextRequest) {
  const rateLimit = enforceAIRateLimit(req, 'agent', 30, 60_000);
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

    const mode = typeof body.mode === 'string' ? body.mode : 'AGENT';
    const contents = Array.isArray(body.contents) ? (body.contents as Content[]) : [];
    const permissions = (body.permissions ?? {}) as Partial<AgentPermissions>;
    const workspaceFiles = Array.isArray(body.workspaceFiles) ? (body.workspaceFiles as string[]) : [];
    const activeFilePath = typeof body.activeFilePath === 'string' ? body.activeFilePath : '';

    if (contents.length === 0) {
      return NextResponse.json(
        { error: 'Conversation contents cannot be empty.' },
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

    const declarations = buildAllowedDeclarations(permissions);
    const openAITools = convertGeminiDeclarationsToOpenAITools(
      declarations as unknown as GeminiLikeFunctionDeclaration[]
    );

    const systemInstruction = [
      'You are the agentic coding assistant inside CODE IDE.',
      `Current mode: ${mode}.`,
      activeFilePath ? `Active editor file: ${activeFilePath}.` : 'No file currently open.',
      workspaceFiles.length > 0
        ? `Workspace files: ${workspaceFiles.join(', ')}.`
        : 'Workspace has no files yet.',
      'Use the provided tools (readFile, searchWorkspace, validateJson, proposeDiff) whenever you need real file contents, diagnostics, or to propose code modifications.',
      'When proposing code modifications, always use proposeDiff so the user reviews changes via Inline Diff (Keep/Undo).',
      'Never invent file contents or claim actions succeeded if a tool returned permission denied or an error.',
    ].join(' ');

    const executed = await executeWithFallback(routeResult.plan, async (target) => {
      if (target.protocol === 'gemini') {
        const ai = createGeminiClient(target.apiKey);
        const response = await ai.models.generateContent({
          model: target.model,
          contents,
          config: {
            systemInstruction,
            ...(declarations.length > 0 ? { tools: [{ functionDeclarations: declarations }] } : {}),
          },
        });

        const functionCalls = response.functionCalls ?? [];
        const modelContent = response.candidates?.[0]?.content ?? null;

        return {
          status: functionCalls.length > 0 ? 'tool_calls' : 'final',
          text: response.text ?? '',
          functionCalls,
          modelContent,
          usage: response.usageMetadata
            ? {
                inputTokens: response.usageMetadata.promptTokenCount ?? 0,
                outputTokens: response.usageMetadata.candidatesTokenCount ?? 0,
              }
            : null,
        };
      }

      const openAIMessages = convertGeminiContentsToOpenAIMessages(
        systemInstruction,
        contents as unknown as GeminiLikeContent[]
      );

      const completion = await callOpenAICompat({
        baseUrl: target.baseUrl,
        apiKey: target.apiKey,
        model: target.model,
        messages: openAIMessages,
        ...(openAITools.length > 0 ? { tools: openAITools, toolChoice: 'auto' as const } : {}),
        referer: req.headers.get('origin') ?? undefined,
        appTitle: 'CODE IDE',
      });

      const modelContent = buildAgentModelContentFromOpenAI(
        completion.text,
        completion.functionCalls
      );

      return {
        status: completion.functionCalls.length > 0 ? 'tool_calls' : 'final',
        text: completion.text,
        functionCalls: completion.functionCalls,
        modelContent,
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
    const message = err instanceof Error ? err.message : 'Unexpected server error in agent route.';
    return NextResponse.json({ error: message }, { status, headers: rateLimit.headers });
  }
}
