import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const BASE64URL_SEGMENT_REGEX = /^[A-Za-z0-9_-]+$/;

const globalForAuth = globalThis as typeof globalThis & {
  __codeIdeEphemeralJwtSecret?: string;
};

function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) {
    return configured;
  }
  if (!globalForAuth.__codeIdeEphemeralJwtSecret) {
    globalForAuth.__codeIdeEphemeralJwtSecret = randomBytes(32).toString('hex');
  }
  return globalForAuth.__codeIdeEphemeralJwtSecret;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signJwt(
  payload: Record<string, unknown>,
  expiresInSeconds = 60 * 60 * 24 * 7
): string {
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
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  if (
    !BASE64URL_SEGMENT_REGEX.test(header) ||
    !BASE64URL_SEGMENT_REGEX.test(body) ||
    !BASE64URL_SEGMENT_REGEX.test(sig)
  ) {
    return null;
  }

  let parsedHeader: unknown;
  try {
    parsedHeader = JSON.parse(base64UrlDecode(header));
  } catch {
    return null;
  }
  if (
    !parsedHeader ||
    typeof parsedHeader !== 'object' ||
    (parsedHeader as Record<string, unknown>).alg !== 'HS256'
  ) {
    return null;
  }

  const expectedSig = base64UrlEncode(
    createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest()
  );

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded: unknown = JSON.parse(base64UrlDecode(body));
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
      return null;
    }
    const claims = decoded as Record<string, unknown>;
    if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp)) {
      return null;
    }
    if (claims.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return claims;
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
    });
    if (!res.ok) return false;
    const text = await res.text();
    return text.split('\n').some((line) => line.startsWith(suffix));
  } catch {
    return false;
  }
}
