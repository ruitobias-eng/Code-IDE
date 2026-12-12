import type { FSNode } from '@/types/ide';
import {
  bootWebContainer,
  getBootedWebContainer,
  isWebContainerSupported,
  syncFileToWebContainer,
} from '@/services/webcontainer/runtime';
import { RuntimeManager, type RuntimeAdapter } from './RuntimeManager';

export class WebContainerAdapter implements RuntimeAdapter {
  isSupported(): boolean {
    return isWebContainerSupported();
  }

  async boot(
    nodes: FSNode[],
    callbacks: {
      onServerReady: (port: number, url: string) => void;
      onError: (message: string) => void;
    }
  ): Promise<void> {
    await bootWebContainer(nodes, callbacks);
  }

  async spawn(command: string, args: string[]) {
    const wc = getBootedWebContainer();
    if (!wc) {
      throw new Error('WebContainer is not booted.');
    }
    const proc = await wc.spawn(command, args);
    return {
      output: proc.output,
      exit: proc.exit,
      kill: () => proc.kill(),
    };
  }

  async writeFile(path: string, content: string): Promise<void> {
    await syncFileToWebContainer(path, content);
  }

  async removeFile(path: string): Promise<void> {
    const wc = getBootedWebContainer();
    if (!wc) return;
    await wc.fs.rm(path, { recursive: true, force: true });
  }
}

export const runtimeManager = new RuntimeManager(new WebContainerAdapter());
