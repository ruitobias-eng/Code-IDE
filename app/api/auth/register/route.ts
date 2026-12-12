import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { isPasswordPwned, signJwt } from '@/lib/auth-utils';
import { checkRateLimit } from '@/lib/rate-limit';
import type { AuthResponse, UserProfile } from '@/types/integration';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') || 'local';
    const rate = checkRateLimit(`register:${ip}`, 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json({ error: 'Too many requests. Try again later.' }, { status: 429 });
    }

    const body = (await req.json()) as { email?: string; password?: string; name?: string };
    const email = body.email?.trim().toLowerCase();
    const password = body.password;
    const name = body.name?.trim() || email?.split('@')[0] || 'Developer';

    if (!email || !password || password.length < 8) {
      return NextResponse.json(
        { error: 'Valid email and password (min 8 characters) are required.' },
        { status: 400 }
      );
    }

    const pwned = await isPasswordPwned(password);
    if (pwned) {
      return NextResponse.json(
        { error: 'This password has appeared in a known data breach. Please choose another.' },
        { status: 400 }
      );
    }

    const user: UserProfile = {
      id: randomUUID(),
      email,
      name,
      verified: false,
      provider: 'credentials',
      usage: { executions: 0, aiRequests: 0, sharedLinks: 0 },
      createdAt: new Date().toISOString(),
    };

    const token = signJwt({ sub: user.id, email: user.email, name: user.name });

    return NextResponse.json({ token, user } satisfies AuthResponse, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Registration failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
