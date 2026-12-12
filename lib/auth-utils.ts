import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const DEVELOPMENT_JWT_SECRET = 'code-ide-development-only-secret-do-not-use-in-production';

function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();

  if (!configured) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET must be configured in production.');
    }
    return DEVELOPMENT_JWT_SECRET;
  }

  if (Buffer.byteLength(configured, 'utf8') < 32) {
    throw new Error('JWT_SECRET must contain at least 32 bytes.');
  }

  return configured;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\\+/g, '-')
    .replace(/\\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signJwt(
  payload: Record<string, unknown>,
  expiresInSeconds = 60 * 60 * 24 * 7
): string {
  if (!Number.isFinite(expiresInSeconds) || expiresInSeconds <= 0) {
    throw new Error('JWT expiration must be a positive number of seconds.');
  }

  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds })
  );
  const signature = base64UrlEncode(
    createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${signature}`;
}

export function verifyJwt(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => !part)) return null;
  const [header, body, sig] = parts;

  try {
    const decodedHeader = JSON.parse(base64UrlDecode(header)) as Record<string, unknown>;
    if (decodedHeader.alg !== 'HS256' || decodedHeader.typ !== 'JWT') return null;

    const expectedSig = base64UrlEncode(
      createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest()
    );

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }

    const decoded = JSON.parse(base64UrlDecode(body)) as Record<string, unknown>;
    const now = Math.floor(Date.now() / 1000);
    if (typeof decoded.exp !== 'number' || !Number.isFinite(decoded.exp) || decoded.exp <= now) {
      return null;
    }
    if (typeof decoded.nbf === 'number' && decoded.nbf > now) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function isPasswordPwned(password: string): Promise<boolean> {
  const sha1 = createHash('sha1').update(password).digest('hex').toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);

  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { 'Add-Padding': 'true' },
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) return false;
    const text = await res.text();
    return text.split('\\n').some((line) => line.trim().startsWith(suffix));
  } catch {
    return false;
  }
}
