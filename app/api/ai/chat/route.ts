import { GoogleGenAI, Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-3.5-flash-lite',
]);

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
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const model = ALLOWED_GEMINI_MODELS.has(body.model) ? body.model : 'gemini-4-hydrogen';
    const mode = typeof body.mode === 'string' ? body.mode : 'ASK';
    const contextText = typeof body.context === 'string' ? body.context : '';
    const activeFilePath = typeof body.activeFilePath === 'string' ? body.activeFilePath : '';
    const requestCodeEdit = Boolean(body.requestCodeEdit && activeFilePath);

    if (!prompt) {
      return NextResponse.json({ error: 'Prompt cannot be empty.' }, { status: 400 });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = [
      'You are the integrated AI coding assistant inside CODE IDE.',
      `Current mode: ${mode}.`,
      'Be concise, accurate, and grounded strictly in the provided workspace context.',
      'Never invent non-existent files or claim commands were executed when they were not.',
      requestCodeEdit
        ? `The user is requesting a proposed edit for "${activeFilePath}". Return a clear explanation and the complete updated file content so the IDE can display an Inline Diff.`
        : 'Respond clearly with practical engineering guidance and minimal, accurate code examples.',
    ].join(' ');

    const fullContents = contextText
      ? `Workspace Context:\n${contextText}\n\nUser Request:\n${prompt}`
      : prompt;

    if (requestCodeEdit) {
      const response = await ai.models.generateContent({
        model,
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

      const raw = (response.text ?? '{}').trim();
      let parsed: { explanation?: string; updatedFileContent?: string } = {};
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = { explanation: raw };
      }

      return NextResponse.json({
        text: parsed.explanation || 'Proposed code changes prepared.',
        proposedEdit: parsed.updatedFileContent
          ? {
              filePath: activeFilePath,
              content: parsed.updatedFileContent,
            }
          : null,
        usage: response.usageMetadata
          ? {
              inputTokens: response.usageMetadata.promptTokenCount ?? 0,
              outputTokens: response.usageMetadata.candidatesTokenCount ?? 0,
            }
          : null,
      });
    }

    const response = await ai.models.generateContent({
      model,
      contents: fullContents,
      config: {
        systemInstruction,
      },
    });

    return NextResponse.json({
      text: response.text ?? '',
      proposedEdit: null,
      usage: response.usageMetadata
        ? {
            inputTokens: response.usageMetadata.promptTokenCount ?? 0,
            outputTokens: response.usageMetadata.candidatesTokenCount ?? 0,
          }
        : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error calling Gemini API.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
