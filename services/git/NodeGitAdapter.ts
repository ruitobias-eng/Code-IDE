import { execFile } from 'node:child_process';
import { close, existsSync, lstatSync, open, read, realpathSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  GitAdapter,
  GitCommitInfo,
  GitDiffContent,
  GitFileState,
  GitFileStatus,
  GitRemoteInfo,
} from './GitTypes';
import { WorkspaceAuthError, resolveContainedRepoPath } from './workspace-resolver';

const execFileAsync = promisify(execFile);
const openAsync = promisify(open);
const readAsync = promisify(read);
const closeAsync = promisify(close);

const GIT_TIMEOUT_MS = 10_000;
const GIT_MAX_BUFFER_BYTES = 2 * 1024 * 1024;
const MAX_FILE_READ_BYTES = 512 * 1024;
export const MAX_DIFF_CHARS = 50_000;
export const MAX_DIFF_CONTENT_CHARS = 200_000;
const BINARY_SNIFF_BYTES = 8_000;

function bufferLooksBinary(buf: Buffer): boolean {
  const len = Math.min(buf.length, BINARY_SNIFF_BYTES);
  for (let i = 0; i < len; i += 1) {
    if (buf[i] === 0) return true;
  }
  return false;
}

async function readBoundedFile(filePath: string): Promise<{ buffer: Buffer; truncated: boolean }> {
  const stat = lstatSync(filePath);
  if (!stat.isFile()) {
    return { buffer: Buffer.alloc(0), truncated: false };
  }
  const toRead = Math.min(stat.size, MAX_FILE_READ_BYTES);
  const truncated = stat.size > MAX_FILE_READ_BYTES;
  if (toRead === 0) {
    return { buffer: Buffer.alloc(0), truncated };
  }
  const fd = await openAsync(filePath, 'r');
  try {
    const buffer = Buffer.allocUnsafe(toRead);
    const { bytesRead } = await readAsync(fd, buffer, 0, toRead, 0);
    return { buffer: buffer.subarray(0, bytesRead), truncated };
  } finally {
    await closeAsync(fd).catch(() => undefined);
  }
}

function truncateUtf8(buf: Buffer, maxChars: number): { text: string; truncated: boolean } {
  const text = buf.toString('utf8');
  if (text.length > maxChars) {
    return { text: text.slice(0, maxChars), truncated: true };
  }
  return { text, truncated: false };
}

export class NodeGitAdapter implements GitAdapter {
  readonly capabilities = {
    supportsLocalRepo: true,
    supportsRemote: false,
  };

  private readonly rootDir: string;

  constructor(cwd: string) {
    this.rootDir = existsSync(cwd) ? realpathSync(cwd) : path.resolve(cwd);
  }

  private buildGitEnv(): NodeJS.ProcessEnv {
    return {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CEILING_DIRECTORIES: path.dirname(this.rootDir),
    };
  }

  private async runGit(args: string[]): Promise<string> {
    const { stdout } = await execFileAsync('git', ['-c', 'core.quotepath=false', ...args], {
      cwd: this.rootDir,
      env: this.buildGitEnv(),
      maxBuffer: GIT_MAX_BUFFER_BYTES,
      timeout: GIT_TIMEOUT_MS,
    });
    return stdout.trimEnd();
  }

  private async runGitBuffer(args: string[]): Promise<Buffer> {
    const { stdout } = await execFileAsync('git', ['-c', 'core.quotepath=false', ...args], {
      cwd: this.rootDir,
      env: this.buildGitEnv(),
      maxBuffer: GIT_MAX_BUFFER_BYTES,
      timeout: GIT_TIMEOUT_MS,
      encoding: 'buffer',
    });
    return Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout);
  }

  private async hasHeadCommit(): Promise<boolean> {
    try {
      await this.runGit(['rev-parse', '--verify', '--quiet', 'HEAD']);
      return true;
    } catch {
      return false;
    }
  }

  private async isTrackedInIndex(filePath: string): Promise<boolean> {
    try {
      const out = await this.runGit(['ls-files', '--', filePath]);
      return out.length > 0;
    } catch {
      return false;
    }
  }

  private async existsInHead(filePath: string): Promise<boolean> {
    try {
      await this.runGit(['cat-file', '-e', `HEAD:${filePath}`]);
      return true;
    } catch {
      return false;
    }
  }

  private async readGitObject(spec: string): Promise<{ buffer: Buffer; truncated: boolean }> {
    try {
      const buf = await this.runGitBuffer(['show', spec]);
      if (buf.length > MAX_FILE_READ_BYTES) {
        return { buffer: buf.subarray(0, MAX_FILE_READ_BYTES), truncated: true };
      }
      return { buffer: buf, truncated: false };
    } catch {
      return { buffer: Buffer.alloc(0), truncated: false };
    }
  }

  private async runGitDiffAllowExitOne(args: string[]): Promise<string> {
    try {
      return await this.runGit(args);
    } catch (err) {
      const execErr = err as { code?: number; stdout?: string | Buffer };
      if (execErr.code === 1 && execErr.stdout !== undefined) {
        return (Buffer.isBuffer(execErr.stdout)
          ? execErr.stdout.toString('utf8')
          : execErr.stdout
        ).trimEnd();
      }
      throw err;
    }
  }

  private assertSafePath(filePath: string, rejectLeafSymlink = false): string {
    return resolveContainedRepoPath(this.rootDir, filePath, { rejectLeafSymlink });
  }

  async isRepository(): Promise<boolean> {
    try {
      const topLevel = await this.runGit(['rev-parse', '--show-toplevel']);
      if (!topLevel) return false;
      const realTopLevel = realpathSync(topLevel.trim());
      const realRoot = realpathSync(this.rootDir);
      return realTopLevel === realRoot;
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
      if (out.trim()) return out.trim();
    } catch {
      // Unborn HEAD (repository with zero commits yet)
    }
    try {
      const symbolic = await this.runGit(['symbolic-ref', '--short', 'HEAD']);
      return symbolic.trim() || null;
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
    await this.runGit(['branch', '--', name]);
  }

  async checkout(branch: string): Promise<void> {
    try {
      await this.runGit(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]);
    } catch {
      throw new WorkspaceAuthError(`Branch "${branch}" does not exist.`, 404);
    }
    await this.runGit(['checkout', branch]);
  }

  async getStatus(): Promise<GitFileStatus[]> {
    const out = await this.runGit(['status', '--porcelain=v1', '-uall']);
    if (!out) return [];

    const mapCode = (code: string): GitFileState => {
      if (code === 'A') return 'added';
      if (code === 'D') return 'deleted';
      if (code === 'R') return 'renamed';
      if (code === '?') return 'untracked';
      return 'modified';
    };

    const results: GitFileStatus[] = [];
    for (const line of out.split(/\r?\n/)) {
      if (line.length < 4) continue;
      const x = line[0];
      const y = line[1];
      let rawPath = line.slice(3);
      if ((x === 'R' || y === 'R' || x === 'C' || y === 'C') && rawPath.includes(' -> ')) {
        rawPath = rawPath.split(' -> ').pop() ?? rawPath;
      }
      const filePath = rawPath;

      if (x !== ' ' && x !== '?') {
        results.push({ path: filePath, state: mapCode(x), staged: true });
      }
      if (y !== ' ' || x === '?') {
        results.push({ path: filePath, state: mapCode(y === ' ' ? '?' : y), staged: false });
      }
    }
    return results;
  }

  async stage(filePath: string): Promise<void> {
    this.assertSafePath(filePath);
    await this.runGit(['add', '--', filePath]);
  }

  async stageAll(): Promise<void> {
    await this.runGit(['add', '-A']);
  }

  async unstage(filePath: string): Promise<void> {
    this.assertSafePath(filePath);
    if (await this.hasHeadCommit()) {
      await this.runGit(['reset', 'HEAD', '--', filePath]);
    } else {
      await this.runGit(['rm', '--cached', '--ignore-unmatch', '--', filePath]);
    }
  }

  async unstageAll(): Promise<void> {
    if (await this.hasHeadCommit()) {
      await this.runGit(['reset', '--']);
    } else {
      await this.runGit(['rm', '-r', '--cached', '--ignore-unmatch', '--', '.']);
    }
  }

  async getDiff(filePath: string, staged = false): Promise<string> {
    const resolved = this.assertSafePath(filePath);
    if (staged) {
      return this.runGit(['diff', '--cached', '--no-ext-diff', '--', filePath]);
    }
    const tracked = await this.isTrackedInIndex(filePath);
    if (!tracked && existsSync(resolved)) {
      return this.runGitDiffAllowExitOne([
        'diff',
        '--no-index',
        '--no-ext-diff',
        '--',
        '/dev/null',
        resolved,
      ]);
    }
    return this.runGit(['diff', '--no-ext-diff', '--', filePath]);
  }

  async getFileDiff(filePath: string, staged = false): Promise<GitDiffContent> {
    const resolved = this.assertSafePath(filePath, true);
    const existsOnDisk = (() => {
      try {
        lstatSync(resolved);
        return true;
      } catch {
        return false;
      }
    })();
    const [trackedInIndex, inHead] = await Promise.all([
      this.isTrackedInIndex(filePath),
      this.existsInHead(filePath),
    ]);

    if (!existsOnDisk && !trackedInIndex && !inHead) {
      throw new WorkspaceAuthError(`File not found in repository: "${filePath}"`, 404);
    }

    let originalBuf: { buffer: Buffer; truncated: boolean };
    let modifiedBuf: { buffer: Buffer; truncated: boolean };
    let originalLabel: string;
    let modifiedLabel: string;
    let numstat = '';
    let rawDiff = '';

    if (staged) {
      originalLabel = inHead ? 'HEAD' : 'HEAD (not present)';
      modifiedLabel = trackedInIndex ? 'Index (Staged)' : 'Index (deleted)';
      originalBuf = inHead
        ? await this.readGitObject(`HEAD:${filePath}`)
        : { buffer: Buffer.alloc(0), truncated: false };
      modifiedBuf = trackedInIndex
        ? await this.readGitObject(`:${filePath}`)
        : { buffer: Buffer.alloc(0), truncated: false };
      numstat = await this.runGit(['diff', '--cached', '--numstat', '--', filePath]).catch(() => '');
      rawDiff = await this.runGit(['diff', '--cached', '--no-ext-diff', '--', filePath]).catch(() => '');
    } else if (trackedInIndex) {
      originalLabel = 'Index';
      modifiedLabel = existsOnDisk ? 'Working Tree' : 'Working Tree (deleted)';
      originalBuf = await this.readGitObject(`:${filePath}`);
      modifiedBuf = existsOnDisk
        ? await readBoundedFile(resolved)
        : { buffer: Buffer.alloc(0), truncated: false };
      numstat = await this.runGit(['diff', '--numstat', '--', filePath]).catch(() => '');
      rawDiff = await this.runGit(['diff', '--no-ext-diff', '--', filePath]).catch(() => '');
    } else {
      originalLabel = 'Untracked (empty)';
      modifiedLabel = 'Working Tree';
      originalBuf = { buffer: Buffer.alloc(0), truncated: false };
      modifiedBuf = existsOnDisk
        ? await readBoundedFile(resolved)
        : { buffer: Buffer.alloc(0), truncated: false };
      numstat = await this.runGitDiffAllowExitOne([
        'diff',
        '--no-index',
        '--numstat',
        '--',
        '/dev/null',
        resolved,
      ]).catch(() => '');
      rawDiff = await this.runGitDiffAllowExitOne([
        'diff',
        '--no-index',
        '--no-ext-diff',
        '--',
        '/dev/null',
        resolved,
      ]).catch(() => '');
    }

    const isBinary =
      numstat.startsWith('-\t-\t') ||
      bufferLooksBinary(originalBuf.buffer) ||
      bufferLooksBinary(modifiedBuf.buffer);

    if (isBinary) {
      return {
        path: filePath,
        staged,
        diff: rawDiff.slice(0, MAX_DIFF_CHARS) || `Binary file: ${filePath}`,
        originalContent: '',
        modifiedContent: '',
        originalLabel,
        modifiedLabel,
        isBinary: true,
        truncated: false,
      };
    }

    const origText = truncateUtf8(originalBuf.buffer, MAX_DIFF_CONTENT_CHARS);
    const modText = truncateUtf8(modifiedBuf.buffer, MAX_DIFF_CONTENT_CHARS);
    const diffTruncated = rawDiff.length > MAX_DIFF_CHARS;

    return {
      path: filePath,
      staged,
      diff: diffTruncated ? rawDiff.slice(0, MAX_DIFF_CHARS) : rawDiff,
      originalContent: origText.text,
      modifiedContent: modText.text,
      originalLabel,
      modifiedLabel,
      isBinary: false,
      truncated:
        originalBuf.truncated ||
        modifiedBuf.truncated ||
        origText.truncated ||
        modText.truncated ||
        diffTruncated,
    };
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
    const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 50);
    try {
      const out = await this.runGit([
        'log',
        '-n',
        String(safeLimit),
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
