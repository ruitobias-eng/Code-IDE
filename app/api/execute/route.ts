import { NextRequest, NextResponse } from 'next/server';
import { getRemoteLanguageById } from '@/lib/languages';
import { checkRateLimit } from '@/lib/rate-limit';
import type { ExecuteRequest, ExecuteResponse } from '@/types/integration';

const DEFAULT_PISTON_URL = 'https://emkc.org/api/v2/piston';
const MAX_REQUEST_BYTES = 140 * 1024;
const MAX_CODE_LENGTH = 100_000;
const MAX_STDIN_LENGTH = 32_000;
const RATE_LIMIT_REQUESTS = 10;
const RATE_LIMIT_WINDOW_MS = 60_000;
const UPSTREAM_TIMEOUT_MS = 12_000;

async function readBodyWithLimit(
  request: NextRequest,
  maxBytes: number
): Promise<string | null> {
  if (!request.body) return null;

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let result = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }

      result += decoder.decode(value, { stream: true });
    }

    result += decoder.decode();
    return result;
  } finally {
    reader.releaseLock();
  }
}

function getClientKey(request: NextRequest): string {
  // Prefer the platform-provided client IP. Configure trusted proxy headers
  // at the hosting layer; do not accept arbitrary client-supplied identifiers.
  const forwarded = request.headers.get('x-forwarded-for');
  const realIp = request.headers.get('x-real-ip');
  const ip = realIp || forwarded?.split(',')[0]?.trim() || 'unknown';
  return `execute:${ip}`;
}

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(
    getClientKey(req),
    RATE_LIMIT_REQUESTS,
    RATE_LIMIT_WINDOW_MS
  );

  if (!rate.allowed) {
    const retryAfterSeconds = Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000));
    return NextResponse.json(
      { error: 'Execution rate limit exceeded. Try again shortly.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(retryAfterSeconds),
          'X-RateLimit-Limit': String(RATE_LIMIT_REQUESTS),
          'X-RateLimit-Remaining': '0',
        },
      }
    );
  }

  try {
    const contentLength = Number(req.headers.get('content-length') || 0);
    if (contentLength > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: 'Request payload is too large.' }, { status: 413 });
    }

    const rawBody = await readBodyWithLimit(req, MAX_REQUEST_BYTES);
    if (rawBody === null) {
      return NextResponse.json({ error: 'Request payload is too large or empty.' }, { status: 413 });
    }

    let body: Partial<ExecuteRequest>;
    try {
      body = JSON.parse(rawBody) as Partial<ExecuteRequest>;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    if (
      typeof body.language !== 'string' ||
      !body.language ||
      typeof body.code !== 'string'
    ) {
      return NextResponse.json(
        { error: 'Missing required fields: language and code' },
        { status: 400 }
      );
    }

    if (body.code.length > MAX_CODE_LENGTH) {
      return NextResponse.json(
        { error: `Code exceeds the maximum length of ${MAX_CODE_LENGTH} characters.` },
        { status: 413 }
      );
    }

    if (body.stdin !== undefined && typeof body.stdin !== 'string') {
      return NextResponse.json({ error: 'stdin must be a string.' }, { status: 400 });
    }

    const stdin = body.stdin ?? '';
    if (stdin.length > MAX_STDIN_LENGTH) {
      return NextResponse.json(
        { error: `stdin exceeds the maximum length of ${MAX_STDIN_LENGTH} characters.` },
        { status: 413 }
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
    const response = await fetch(`${pistonBaseUrl.replace(/\\/$/, '')}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      body: JSON.stringify({
        language: langOption.pistonLanguage,
        version: langOption.pistonVersion,
        files: [{ name: `main.${langOption.extension}`, content: body.code }],
        stdin,
      }),
    });

    const elapsedMs = Date.now() - startTime;

    if (!response.ok) {
      return NextResponse.json(
        {
          stdout: '',
          stderr: `Compiler service returned ${response.status}`,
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
    const combinedStderr = [compileErr, runStderr].filter(Boolean).join('\\n');
    const exitCode = data.run?.code ?? data.compile?.code ?? 0;

    return NextResponse.json(
      {
        stdout: runStdout,
        stderr: combinedStderr,
        exitCode,
        language: langOption.label,
        version: langOption.pistonVersion,
        executionTimeMs: elapsedMs,
      } satisfies ExecuteResponse,
      {
        headers: {
          'X-RateLimit-Limit': String(RATE_LIMIT_REQUESTS),
          'X-RateLimit-Remaining': String(rate.remaining),
        },
      }
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      return NextResponse.json(
        { error: 'Remote execution service timed out.' },
        { status: 504 }
      );
    }

    return NextResponse.json(
      { error: 'Unable to execute code at this time.' },
      { status: 500 }
    );
  }
}
