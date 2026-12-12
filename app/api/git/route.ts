import { NextRequest, NextResponse } from 'next/server';
import { GitManager, isSafeRepoPath } from '@/services/git/GitManager';
import { NodeGitAdapter } from '@/services/git/NodeGitAdapter';

const MAX_DIFF_CHARS = 50_000;
const MAX_LOG_LIMIT = 50;

function getServerGitManager(): GitManager {
  return new GitManager(new NodeGitAdapter(process.cwd()));
}

export async function GET() {
  try {
    const git = getServerGitManager();
    const isRepo = await git.isRepository();
    if (!isRepo) {
      return NextResponse.json({
        isRepository: false,
        branch: null,
        branches: [],
        files: [],
        log: [],
        remotes: [],
      });
    }

    const [branch, branches, files, log, remotes] = await Promise.all([
      git.getCurrentBranch(),
      git.listBranches(),
      git.refreshStatus(),
      git.getLog(20),
      git.listRemotes(),
    ]);

    return NextResponse.json({
      isRepository: true,
      branch,
      branches,
      files,
      log: log.slice(0, MAX_LOG_LIMIT),
      remotes,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Git status failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: string;
      path?: string;
      message?: string;
      branch?: string;
      staged?: boolean;
    };

    const git = getServerGitManager();

    switch (body.action) {
      case 'stage': {
        if (!body.path || !isSafeRepoPath(body.path)) {
          return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
        }
        await git.stage(body.path);
        return NextResponse.json({ ok: true, files: await git.refreshStatus() });
      }
      case 'unstage': {
        if (!body.path || !isSafeRepoPath(body.path)) {
          return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
        }
        await git.unstage(body.path);
        return NextResponse.json({ ok: true, files: await git.refreshStatus() });
      }
      case 'diff': {
        if (!body.path || !isSafeRepoPath(body.path)) {
          return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
        }
        const rawDiff = await git.getDiff(body.path, Boolean(body.staged));
        return NextResponse.json({
          diff: rawDiff.slice(0, MAX_DIFF_CHARS),
          truncated: rawDiff.length > MAX_DIFF_CHARS,
        });
      }
      case 'commit': {
        if (!body.message || !body.message.trim()) {
          return NextResponse.json({ error: 'Commit message is required' }, { status: 400 });
        }
        const commit = await git.commit(body.message);
        return NextResponse.json({ ok: true, commit });
      }
      case 'createBranch': {
        if (!body.branch) {
          return NextResponse.json({ error: 'Branch name is required' }, { status: 400 });
        }
        await git.createBranch(body.branch);
        return NextResponse.json({ ok: true, branches: await git.listBranches() });
      }
      case 'checkout': {
        if (!body.branch) {
          return NextResponse.json({ error: 'Branch name is required' }, { status: 400 });
        }
        await git.checkout(body.branch);
        return NextResponse.json({ ok: true, branch: await git.getCurrentBranch() });
      }
      default:
        return NextResponse.json({ error: 'Unsupported Git action' }, { status: 400 });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Git operation failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
