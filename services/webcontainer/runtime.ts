import type { FileSystemTree, WebContainer, WebContainerProcess } from '@webcontainer/api';
import type { FSNode } from '@/types/ide';

let instancePromise: Promise<WebContainer> | null = null;
let bootedInstance: WebContainer | null = null;

export function isWebContainerSupported(): boolean {
  return typeof window !== 'undefined' && Boolean(window.crossOriginIsolated);
}

export function getBootedWebContainer(): WebContainer | null {
  return bootedInstance;
}

export function buildFileSystemTree(nodes: FSNode[]): FileSystemTree {
  const root: FileSystemTree = {};

  const sorted = [...nodes].sort((a, b) => a.path.localeCompare(b.path));
  for (const node of sorted) {
    const segments = node.path.split('/').filter(Boolean);
    if (segments.length === 0) continue;

    let current: FileSystemTree = root;
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      const isLast = i === segments.length - 1;

      if (isLast && node.type === 'file') {
        current[seg] = {
          file: {
            contents: node.content ?? '',
          },
        };
      } else {
        const existing = current[seg];
        if (!existing || !('directory' in existing)) {
          current[seg] = { directory: {} };
        }
        current = (current[seg] as { directory: FileSystemTree }).directory;
      }
    }
  }

  return root;
}

export async function bootWebContainer(
  nodes: FSNode[],
  callbacks: {
    onServerReady?: (port: number, url: string) => void;
    onError?: (err: string) => void;
  }
): Promise<WebContainer> {
  if (!isWebContainerSupported()) {
    throw new Error(
      'Cross-Origin Isolation (COOP/COEP) is not active in this window context. Open CODE IDE in a standalone tab or installed PWA to boot WebContainers.'
    );
  }

  if (bootedInstance) {
    await bootedInstance.mount(buildFileSystemTree(nodes));
    return bootedInstance;
  }

  if (!instancePromise) {
    instancePromise = (async () => {
      const { WebContainer: WC } = await import('@webcontainer/api');
      const wc = await WC.boot();
      wc.on('server-ready', (port, url) => {
        callbacks.onServerReady?.(port, url);
      });
      wc.on('error', (err) => {
        callbacks.onError?.(err.message);
      });
      await wc.mount(buildFileSystemTree(nodes));
      bootedInstance = wc;
      return wc;
    })().catch((err) => {
      instancePromise = null;
      throw err;
    });
  }

  return instancePromise;
}

export async function syncFileToWebContainer(path: string, content: string): Promise<void> {
  if (!bootedInstance) return;
  const segments = path.split('/').filter(Boolean);
  if (segments.length > 1) {
    const dir = segments.slice(0, -1).join('/');
    await bootedInstance.fs.mkdir(dir, { recursive: true }).catch(() => undefined);
  }
  await bootedInstance.fs.writeFile(path, content);
}

export async function spawnWebContainerShell(
  cols: number,
  rows: number,
  onData: (chunk: string) => void
): Promise<WebContainerProcess> {
  if (!bootedInstance) {
    throw new Error('WebContainer is not booted yet.');
  }
  const proc = await bootedInstance.spawn('jsh', {
    terminal: { cols, rows },
  });
  void proc.output.pipeTo(
    new WritableStream({
      write(data) {
        onData(data);
      },
    })
  );
  return proc;
}
