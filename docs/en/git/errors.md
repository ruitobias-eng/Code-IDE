# Git Error Catalog

> 🌐 **Language / Idioma:** **English** · [Português (BR)](../../git/errors.md) · [Español](../../es/git/errors.md)

Consolidated table of real errors emitted by `app/api/git/route.ts`, `services/git/workspace-resolver.ts`, `services/git/GitManager.ts`, `services/git/NodeGitAdapter.ts`, and `stores/git.store.ts`.

---

## 1. Authentication, Authorization & Rate Limit Errors

| HTTP | Displayed Message (Sanitized) | Root Cause | Recommended Action |
| :--- | :--- | :--- | :--- |
| `401` | `Authentication required.` | Missing `Authorization` header, missing `Bearer ` prefix, or empty token. | Provide a valid in-memory JWT on the Git / Cloud Workspace connection. |
| `401` | `Invalid or expired authentication token.` | Malformed JWT, non-`HS256` algorithm, invalid signature, missing/expired `exp`, or `sub` outside `^[a-zA-Z0-9_-]{1,64}$`. | Refresh the session token (or ensure `JWT_SECRET` matches across server processes). |
| `401` | `Invalid user identity.` | Empty or invalid `userId` while resolving workspace. | Re-authenticate with a token carrying a valid `sub`. |
| `403` | `Access denied for this workspace.` | User is not a member of the workspace or holds `viewer` role while attempting an `editor` mutation. | Request `editor`/`owner` access or restrict usage to `GET /api/git` and `diff`. |
| `403` | `Forbidden workspace path.` | Workspace directory (or parent) is a symlink or resolves outside `rootDir` / `WORKSPACES_ROOT`. | Fix server workspace directory structure (remove invalid symlinks). |
| `403` | `Symlinks pointing outside or through directories are forbidden.` | File path traverses an intermediate symlink or hits a blocked leaf symlink (`rejectLeafSymlink`). | Use regular files inside the repository without symlinks. |
| `403` | `Broken or unresolved symlink is forbidden.` | Broken symlink encountered in `resolveContainedRepoPath`. | Remove or repair the broken symlink inside the workspace. |
| `403` | `Forbidden path outside workspace.` | Path or symlink target resolves outside the canonical repository root. | Ensure all paths stay inside the workspace root. |
| `429` | `Too many Git requests. Please wait a moment.` | Exceeded `300` requests per user in a `60s` window (`git:${userId}`). | Wait for the window reset and reduce repeated refresh calls. |

---

## 2. Validation & Repository State Errors

| HTTP / Layer | Displayed Message | Root Cause | Recommended Action |
| :--- | :--- | :--- | :--- |
| `400` | `Invalid workspaceId.` | Missing `workspaceId` or outside `^[a-zA-Z0-9_-]{1,64}$`. | Provide a valid alphanumeric `workspaceId` (`_`, `-`). |
| `400` | `Invalid JSON request body.` / `Request body must be a JSON object.` | Invalid JSON or non-object body on `POST /api/git`. | Send a valid JSON object with `Content-Type: application/json`. |
| `400` | `Workspace is not a Git repository.` | Action other than `init` executed when `isRepository()` is `false` (or `.git` belongs to a parent folder). | Run `POST /api/git` with `action: "init"` before other operations. |
| `400` | `Invalid path` | Missing `path`, leading `/`, `..`, `\`, Windows drive, control char, or `.git` segment. | Send a valid POSIX relative path inside the repository. |
| `400` | `Invalid repository path: "<path>"` | Path rejected by `isSafeRepoPath` in `resolveContainedRepoPath` or `GitManager`. | Normalize to a safe relative path without `..` or `.git`. |
| `400` | `Commit message is required` / `Commit message cannot be empty.` | Missing `message` or whitespace-only string. | Enter a non-empty `commit` message. |
| `400` | `Commit message is invalid or exceeds maximum length.` | `message` contains `\0` or exceeds `4,000` characters. | Strip null bytes and keep message under `4,000` characters. |
| `400` | `Invalid branch name` / `Invalid branch name: "<branch>"` | Name rejected by `isSafeBranchName` (e.g. `..`, `.lock`, `-`, spaces, `@{`, `//`, `> 128` chars). | Use a valid Git branch name (e.g. `feat/my-feature`). |
| `400` | `Unsupported Git action` | `action` on `POST /api/git` is not supported. | Use only `init`, `stage`, `stageAll`, `unstage`, `unstageAll`, `diff`, `commit`, `createBranch`, `checkout`. |
| `404` | `Workspace not found.` / `Workspace storage directory not found.` | Missing or deleted workspace without a matching legacy directory. | Pick an existing workspace or create a new Cloud Workspace. |
| `404` | `Branch "<branch>" does not exist.` | Attempted `checkout` to a branch absent from `refs/heads/`. | Create the branch first (`createBranch`) or select an existing branch. |
| `404` | `File not found in repository: "<path>"` | `action: "diff"` targeting a file missing from disk, index, and `HEAD`. | Refresh status and select an existing file. |
| `500` | `Workspace metadata integrity error.` | Corrupted workspace `.json`/`.bak` metadata or anti-resurrection conflict. | Inspect workspace metadata/audit logs on the server. |
| `500` | `Git operation failed` / sanitized `git` message | `git` subprocess failure (e.g. `10s` timeout, empty commit, or missing `user.name`/`user.email`). | Check staged status and local repository config; paths/tokens are masked automatically. |
| Client (`GitManager`) | `Remote Git push is not supported in this browser environment.` / `Remote Git pull is not supported in this browser environment.` | Direct call to `GitManager.push()`/`pull()` while `supportsRemote` is `false`. | Operation remains **`Planned / Not Implemented`** in this runtime. |
