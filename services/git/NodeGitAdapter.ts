import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { GitAdapter, GitCommitInfo, GitFileState, GitFileStatus, GitRemoteInfo } from './GitTypes';

const execFileAsync = promisify(execFile);

export class NodeGitAdapter implements GitAdapter {
  readonly capabilities = {
    supportsLocalRepo: true,
    supportsRemote: false,
  };

  constructor(private readonly cwd: string) {}

  private async runGit(args: string[]): Promise<string> {
    const { stdout } = await execFileAsync('git', args, {
      cwd: this.cwd,
      maxBuffer: 2 * 1024 * 1024,
    });
    return stdout.trimEnd();
  }

  async isRepository(): Promise<boolean> {
    try {
      const out = await this.runGit(['rev-parse', '--is-inside-work-tree']);
      return out.trim() === 'true';
    } catch {
      return false;
    }
  }

  async init(): Promise<void> {
    await this.runGit(['init']);
  }

  async getCurrentBranch(): Promise<string | null> {
    try {
      const out = await this.runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
      return out.trim() || null;
    } catch {
      return null;
    }
  }

  async listBranches(): Promise<string[]> {
    const out = await this.runGit(['branch', '--format=%(refname:short)']);
    return out
      .split(/\r?\n/)
      .map((b) => b.trim())
      .filter(Boolean);
  }

  async createBranch(name: string): Promise<void> {
    await this.runGit(['branch', name]);
  }

  async checkout(branch: string): Promise<void> {
    await this.runGit(['checkout', branch]);
  }

  async getStatus(): Promise<GitFileStatus[]> {
    const out = await this.runGit(['status', '--porcelain']);
    if (!out) return [];

    const results: GitFileStatus[] = [];
    for (const line of out.split(/\r?\n/)) {
      if (line.length < 4) continue;
      const x = line[0];
      const y = line[1];
      const filePath = line.slice(3).trim();

      const mapCode = (code: string): GitFileState => {
        if (code === 'A') return 'added';
        if (code === 'D') return 'deleted';
        if (code === 'R') return 'renamed';
        if (code === '?') return 'untracked';
        return 'modified';
      };

      if (x !== ' ' && x !== '?') {
        results.push({ path: filePath, state: mapCode(x), staged: true });
      }
      if (y !== ' ' || x === '?') {
        results.push({ path: filePath, state: mapCode(y === ' ' ? '?' : y), staged: false });
      }
    }
    return results;
  }

  async stage(path: string): Promise<void> {
    await this.runGit(['add', '--', path]);
  }

  async unstage(path: string): Promise<void> {
    await this.runGit(['reset', 'HEAD', '--', path]);
  }

  async getDiff(path: string, staged = false): Promise<string> {
    const args = staged ? ['diff', '--cached', '--', path] : ['diff', '--', path];
    return this.runGit(args);
  }

  async commit(message: string): Promise<GitCommitInfo> {
    await this.runGit(['commit', '-m', message]);
    const log = await this.getLog(1);
    return (
      log[0] ?? {
        hash: 'HEAD',
        message,
        author: 'unknown',
        date: new Date().toISOString(),
      }
    );
  }

  async getLog(limit = 20): Promise<GitCommitInfo[]> {
    try {
      const out = await this.runGit([
        'log',
        `-n`,
        String(limit),
        '--format=%H%x1f%s%x1f%an%x1f%aI',
      ]);
      if (!out) return [];
      return out.split(/\r?\n/).map((line) => {
        const [hash = '', message = '', author = '', date = ''] = line.split('\x1f');
        return { hash, message, author, date };
      });
    } catch {
      return [];
    }
  }

  async listRemotes(): Promise<GitRemoteInfo[]> {
    const out = await this.runGit(['remote', '-v']);
    if (!out) return [];
    const seen = new Set<string>();
    const remotes: GitRemoteInfo[] = [];
    for (const line of out.split(/\r?\n/)) {
      const parts = line.split(/\s+/);
      if (parts.length >= 2 && !seen.has(parts[0])) {
        seen.add(parts[0]);
        remotes.push({ name: parts[0], url: parts[1] });
      }
    }
    return remotes;
  }
}
