import { describe, expect, it, vi } from 'vitest';
import { DebuggerManager } from '@/services/debugger/DebuggerManager';
import type { DebugAdapter } from '@/services/debugger/DebuggerTypes';

function createMockDebugAdapter(overrides: Partial<DebugAdapter> = {}): DebugAdapter {
  return {
    capabilities: {
      supportsDAP: true,
      supportsEvaluate: true,
      supportsConditionalBreakpoints: true,
    },
    isSupported: () => true,
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
    pause: vi.fn(async () => undefined),
    continue: vi.fn(async () => undefined),
    stepOver: vi.fn(async () => undefined),
    stepInto: vi.fn(async () => undefined),
    stepOut: vi.fn(async () => undefined),
    evaluate: vi.fn(async (expr) => `eval(${expr})`),
    ...overrides,
  };
}

describe('DebuggerManager & BreakpointManager', () => {
  it('adds, toggles, and removes breakpoints per file', () => {
    const dbg = new DebuggerManager(createMockDebugAdapter());
    const bp = dbg.breakpoints.add('src/App.tsx', 10, 'x > 0');
    expect(bp.line).toBe(10);
    expect(bp.condition).toBe('x > 0');
    expect(dbg.breakpoints.getForFile('src/App.tsx').length).toBe(1);

    // Toggle off
    expect(dbg.breakpoints.toggle('src/App.tsx', 10)).toBeNull();
    expect(dbg.breakpoints.getForFile('src/App.tsx').length).toBe(0);

    // Toggle on
    expect(dbg.breakpoints.toggle('src/App.tsx', 15)?.line).toBe(15);
    dbg.breakpoints.clearFile('src/App.tsx');
    expect(dbg.breakpoints.listAll().length).toBe(0);
  });

  it('rejects invalid breakpoint locations', () => {
    const dbg = new DebuggerManager(createMockDebugAdapter());
    expect(() => dbg.breakpoints.add('', 10)).toThrow();
    expect(() => dbg.breakpoints.add('src/App.tsx', 0)).toThrow();
  });

  it('reports unsupported status when runtime lacks DAP support', async () => {
    const dbg = new DebuggerManager(createMockDebugAdapter({ isSupported: () => false }));
    const errors: string[] = [];
    dbg.onError((msg) => errors.push(msg));

    await expect(dbg.startSession()).rejects.toThrow(/DAP/);
    expect(dbg.getStatus()).toBe('unsupported');
    expect(errors.length).toBe(1);
  });

  it('manages start, pause, continue, evaluate, and stop lifecycle', async () => {
    const adapter = createMockDebugAdapter();
    const dbg = new DebuggerManager(adapter);
    dbg.breakpoints.add('src/index.ts', 5);

    await dbg.startSession();
    expect(dbg.getStatus()).toBe('running');

    await dbg.pause();
    expect(dbg.getStatus()).toBe('paused');

    const evalRes = await dbg.evaluate('counter + 1');
    expect(evalRes).toBe('eval(counter + 1)');

    await dbg.continue();
    expect(dbg.getStatus()).toBe('running');

    await dbg.stopSession();
    expect(dbg.getStatus()).toBe('stopped');
  });

  it('cleans up listeners on dispose', () => {
    const dbg = new DebuggerManager(createMockDebugAdapter());
    const statuses: string[] = [];
    dbg.onStatus((s) => statuses.push(s));
    dbg.dispose();
    expect(statuses).toEqual([]);
  });
});
