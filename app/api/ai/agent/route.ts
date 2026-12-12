import { type Content, type FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import type { AgentPermissions } from '@/types/ide';

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-3.5-flash-lite',
]);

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
  description: 'Validate JSON syntax in one file or across all .json files in the workspace and publish diagnostics.',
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

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is not configured on the server. Configure it in Settings > Secrets.' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const model = ALLOWED_GEMINI_MODELS.has(body.model) ? body.model : 'gemini-4-hydrogen';
    const mode = typeof body.mode === 'string' ? body.mode : 'AGENT';
    const contents = Array.isArray(body.contents) ? (body.contents as Content[]) : [];
    const permissions = (body.permissions ?? {}) as Partial<AgentPermissions>;
    const workspaceFiles = Array.isArray(body.workspaceFiles) ? (body.workspaceFiles as string[]) : [];
    const activeFilePath = typeof body.activeFilePath === 'string' ? body.activeFilePath : '';

    if (contents.length === 0) {
      return NextResponse.json({ error: 'Conversation contents cannot be empty.' }, { status: 400 });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const declarations = buildAllowedDeclarations(permissions);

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

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        ...(declarations.length > 0 ? { tools: [{ functionDeclarations: declarations }] } : {}),
      },
    });

    const functionCalls = response.functionCalls ?? [];
    const modelContent = response.candidates?.[0]?.content ?? null;

    return NextResponse.json({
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
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error in agent route.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
