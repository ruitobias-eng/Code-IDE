import { describe, expect, it, vi } from 'vitest';
import { RuntimeManager, type RuntimeAdapter } from '@/services/runtime/RuntimeManager';

function createMockAdapter(overrides: Partial<RuntimeAdapter> = {}): RuntimeAdapter {
  return {
    isSupported: () => true,
    boot: vi.fn(async () => undefined),
    spawn: vi.fn(async () => ({
      output: new ReadableStream<string>({
        start(controller) {
          controller.enqueue('hello world\n');
          controller.close();
        },
      }),
      exit: Promise.resolve(0),
      kill: vi.fn(),
    })),
    writeFile: vi.fn(async () => undefined),
    removeFile: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe('RuntimeManager & ProcessManager', () => {
  it('boots only once on concurrent boot calls', async () => {
    const adapter = createMockAdapter();
    const manager = new RuntimeManager(adapter);

    await Promise.all([manager.boot([]), manager.boot([])]);
    expect(adapter.boot).toHaveBeenCalledTimes(1);
    expect(manager.getStatus()).toBe('ready');
  });

  it('sets error status when unsupported or boot fails', async () => {
    const adapter = createMockAdapter({ isSupported: () => false });
    const manager = new RuntimeManager(adapter);
    const errors: string[] = [];
    manager.events.on('error', (msg) => errors.push(msg));

    await expect(manager.boot([])).rejects.toThrow(/COOP\/COEP/);
    expect(manager.getStatus()).toBe('error');
    expect(errors.length).toBe(1);
  });

  it('executes commands, captures stdout, and emits process events', async () => {
    const adapter = createMockAdapter();
    const manager = new RuntimeManager(adapter);
    await manager.boot([]);

    const started: string[] = [];
    const exited: number[] = [];
    manager.events.on('process-start', (p) => started.push(p.name));
    manager.events.on('process-exit', (p) => exited.push(p.exitCode));

    const result = await manager.runCommand('node', ['-v'], { name: 'node-version' });
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('hello world\n');
    expect(started).toEqual(['node-version']);
    expect(exited).toEqual([0]);
    expect(manager.getStatus()).toBe('ready');
  });

  it('prevents duplicate named processes unless allowDuplicate is true', async () => {
    const adapter = createMockAdapter();
    const manager = new RuntimeManager(adapter);
    manager.processes.register({
      id: 'p1',
      name: 'dev-server',
      command: 'npm',
      args: ['run', 'dev'],
      startedAt: Date.now(),
      kill: vi.fn(),
    });

    expect(() =>
      manager.processes.register({
        id: 'p2',
        name: 'dev-server',
        command: 'npm',
        args: ['run', 'dev'],
        startedAt: Date.now(),
        kill: vi.fn(),
      })
    ).toThrow(/already running/);
  });

  it('emits server-ready and cleans up listeners on dispose', async () => {
    let triggerServerReady: ((port: number, url: string) => void) | undefined;
    const adapter = createMockAdapter({
      boot: async (_nodes, callbacks) => {
        triggerServerReady = callbacks.onServerReady;
      },
    });
    const manager = new RuntimeManager(adapter);
    const urls: string[] = [];
    const unsub = manager.events.on('server-ready', ({ url }) => urls.push(url));

    await manager.boot([]);
    if (triggerServerReady) {
      triggerServerReady(3000, 'http://localhost:3000');
    }
    expect(urls).toEqual(['http://localhost:3000']);

    unsub();
    expect(manager.events.listenerCount('server-ready')).toBe(0);

    await manager.dispose();
    expect(manager.getStatus()).toBe('stopped');
  });

  it('kills process on timeoutMs and marks timedOut true', async () => {
    const killSpy = vi.fn();
    let resolveExit!: (code: number) => void;
    const adapter = createMockAdapter({
      spawn: vi.fn(async () => ({
        output: new ReadableStream<string>({
          start(controller) {
            controller.close();
          },
        }),
        exit: new Promise<number>((res) => {
          resolveExit = res;
        }),
        kill: () => {
          killSpy();
          resolveExit(143);
        },
      })),
    });

    const manager = new RuntimeManager(adapter);
    await manager.boot([]);

    const result = await manager.runCommand('sleep', ['10'], { timeoutMs: 25 });
    expect(killSpy).toHaveBeenCalledTimes(1);
    expect(result.timedOut).toBe(true);
    expect(result.exitCode).toBe(143);
  });

  it('kills process on manual cancellation and marks cancelled true', async () => {
    const killSpy = vi.fn();
    let resolveExit!: (code: number) => void;
    const adapter = createMockAdapter({
      spawn: vi.fn(async () => ({
        output: new ReadableStream<string>({
          start(controller) {
            controller.close();
          },
        }),
        exit: new Promise<number>((res) => {
          resolveExit = res;
        }),
        kill: () => {
          killSpy();
          resolveExit(130);
        },
      })),
    });

    const manager = new RuntimeManager(adapter);
    await manager.boot([]);

    const runPromise = manager.runCommand('npm', ['run', 'dev'], { name: 'dev' });
    // Wait a tick for process registration
    await new Promise((r) => setTimeout(r, 10));
    const active = manager.processes.list();
    expect(active.length).toBe(1);

    await manager.processes.kill(active[0].id);
    const result = await runPromise;

    expect(killSpy).toHaveBeenCalledTimes(1);
    expect(result.cancelled).toBe(true);
    expect(manager.processes.list().length).toBe(0);
  });

  it('forwards syncFile and removeFile to adapter', async () => {
    const adapter = createMockAdapter();
    const manager = new RuntimeManager(adapter);

    await manager.syncFile('src/index.ts', 'console.log(1);');
    await manager.removeFile('src/index.ts');

    expect(adapter.writeFile).toHaveBeenCalledWith('src/index.ts', 'console.log(1);');
    expect(adapter.removeFile).toHaveBeenCalledWith('src/index.ts');
  });
});
