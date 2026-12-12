import type { SharedSnippet } from '@/types/integration';

const MEMORY_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const memoryStore = new Map<string, { snippet: SharedSnippet; expiresAtMs: number }>();

function hasUpstashConfig(): boolean {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

async function upstashCommand(command: string[]): Promise<unknown> {
  const url = process.env.UPSTASH_REDIS_REST_URL!;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });
  if (!res.ok) {
    throw new Error(`Upstash Redis error: ${res.status}`);
  }
  const data = (await res.json()) as { result?: unknown };
  return data.result;
}

export async function saveSharedSnippet(snippet: SharedSnippet, ttlSeconds = 604800): Promise<void> {
  if (hasUpstashConfig()) {
    await upstashCommand(['SET', `share:${snippet.id}`, JSON.stringify(snippet), 'EX', String(ttlSeconds)]);
    return;
  }
  memoryStore.set(snippet.id, {
    snippet,
    expiresAtMs: Date.now() + ttlSeconds * 1000,
  });
}

export async function getSharedSnippet(id: string): Promise<SharedSnippet | null> {
  if (hasUpstashConfig()) {
    const raw = await upstashCommand(['GET', `share:${id}`]);
    if (typeof raw !== 'string') return null;
    try {
      return JSON.parse(raw) as SharedSnippet;
    } catch {
      return null;
    }
  }
  const entry = memoryStore.get(id);
  if (!entry) return null;
  if (Date.now() > entry.expiresAtMs) {
    memoryStore.delete(id);
    return null;
  }
  return entry.snippet;
}

export async function deleteSharedSnippet(id: string): Promise<boolean> {
  if (hasUpstashConfig()) {
    const res = await upstashCommand(['DEL', `share:${id}`]);
    return Number(res) > 0;
  }
  return memoryStore.delete(id);
}
