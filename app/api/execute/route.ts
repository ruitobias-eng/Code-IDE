import { NextRequest, NextResponse } from 'next/server';
import { getRemoteLanguageById } from '@/lib/languages';
import type { ExecuteRequest, ExecuteResponse } from '@/types/integration';

const DEFAULT_PISTON_URL = 'https://emkc.org/api/v2/piston';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<ExecuteRequest>;

    if (!body.language || typeof body.code !== 'string') {
      return NextResponse.json(
        { error: 'Missing required fields: language and code' },
        { status: 400 }
      );
    }

    const langOption = getRemoteLanguageById(body.language);
    if (!langOption) {
      return NextResponse.json(
        { error: `Unsupported language: ${body.language}` },
        { status: 400 }
      );
    }

    const pistonBaseUrl = process.env.PISTON_API_URL || DEFAULT_PISTON_URL;
    const startTime = Date.now();

    const response = await fetch(`${pistonBaseUrl.replace(/\/$/, '')}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        language: langOption.pistonLanguage,
        version: langOption.pistonVersion,
        files: [
          {
            name: `main.${langOption.extension}`,
            content: body.code,
          },
        ],
        stdin: body.stdin ?? '',
      }),
    });

    const elapsedMs = Date.now() - startTime;

    if (!response.ok) {
      const errorText = await response.text();
      return NextResponse.json(
        {
          stdout: '',
          stderr: errorText || `Compiler service returned ${response.status}`,
          exitCode: 1,
          language: langOption.label,
          version: langOption.pistonVersion,
          executionTimeMs: elapsedMs,
          error: 'Remote execution failed',
        } satisfies ExecuteResponse,
        { status: 502 }
      );
    }

    const data = (await response.json()) as {
      run?: { stdout?: string; stderr?: string; code?: number };
      compile?: { stdout?: string; stderr?: string; code?: number };
    };

    const compileErr = data.compile?.stderr || '';
    const runStdout = data.run?.stdout || '';
    const runStderr = data.run?.stderr || '';
    const combinedStderr = [compileErr, runStderr].filter(Boolean).join('\n');
    const exitCode = data.run?.code ?? data.compile?.code ?? 0;

    return NextResponse.json({
      stdout: runStdout,
      stderr: combinedStderr,
      exitCode,
      language: langOption.label,
      version: langOption.pistonVersion,
      executionTimeMs: elapsedMs,
    } satisfies ExecuteResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown execution error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
