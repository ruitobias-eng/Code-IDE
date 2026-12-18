# Git Operations — Implemented vs. Planned

> 🌐 **Language / Idioma:** **English** · [Português (BR)](../../git/operations.md) · [Español](../../es/git/operations.md)

This document lists strictly the real behavior verified in `features/source-control/SourceControlPanel.tsx`, `stores/git.store.ts`, `app/api/git/route.ts`, `services/git/GitManager.ts`, and `services/git/NodeGitAdapter.ts`.

---

## 1. Operations Matrix

| Operation | Status | Available Layers |
| :--- | :--- | :--- |
| `status` | **Implemented** | UI (`SourceControlPanel`) + Store + `GET /api/git` + `NodeGitAdapter` |
| `log` | **Implemented** | UI (`SourceControlPanel`, default `20`, max `50`) + Store + `GET /api/git` + `NodeGitAdapter` |
| `remotes` (sanitized read) | **Implemented** | UI (`SourceControlPanel`) + Store + `GET /api/git` + `NodeGitAdapter` |
| `diff` (staged / unstaged) | **Implemented** | UI (Monaco Inline Diff) + Store + `POST /api/git` (`action: "diff"`) + `NodeGitAdapter` |
| `stage` / `stageAll` | **Implemented** | UI + Store + `POST /api/git` (`stage` / `stageAll`) + `NodeGitAdapter` |
| `unstage` / `unstageAll` | **Implemented** | UI + Store + `POST /api/git` (`unstage` / `unstageAll`) + `NodeGitAdapter` |
| `commit` | **Implemented** | UI + Store + `POST /api/git` (`action: "commit"`) + `NodeGitAdapter` |
| `branch` (list / create) | **Implemented** | UI + Store + `GET /api/git` + `POST /api/git` (`createBranch`) + `NodeGitAdapter` |
| `checkout` | **Implemented** | UI + Store + `POST /api/git` (`action: "checkout"`) + `NodeGitAdapter` |
| `init` | **Partial (API/Backend)** | `POST /api/git` (`action: "init"`) + `GitManager` + `NodeGitAdapter` (**no UI/Store button**) |
| `push` | **`Planned / Not Implemented`** | Optional signature only in `GitTypes.ts` (`supportsRemote: false` throws in `GitManager.push`) |
| `pull` | **`Planned / Not Implemented`** | Optional signature only in `GitTypes.ts` (`supportsRemote: false` throws in `GitManager.pull`) |
| `fetch` | **`Planned / Not Implemented`** | Not implemented in any layer |
| `stash` | **`Planned / Not Implemented`** | Not implemented in any layer |
| `reset` (user) | **`Planned / Not Implemented`** | Not exposed in API/UI (used only internally in `unstage`/`unstageAll`) |
| `merge` / `rebase` | **`Planned / Not Implemented`** | Not implemented in any layer |

---

## 2. Implemented Operations (UI + API + Equivalent Server CLI)

### 2.1. `init` (Initialize Repository)
- **UI:** **Not exposed** in `SourceControlPanel.tsx` or `useGitStore`.
- **API:** `POST /api/git` with `{ "workspaceId": "ws_example", "action": "init" }`.
- **Equivalent Server CLI:**
  ```bash
  git init
  ```

### 2.2. `status`, `log`, and `remotes`
- **UI:** **Refresh** button (`SourceControlPanel`) or automatic sync when connecting/opening a Cloud Workspace. Displays current `branch`, **Staged Changes** and **Changes**, **Commits** history, and **Remotes** (credentials stripped via `sanitizeGitRemoteUrl`).
- **API:** `GET /api/git?workspaceId=ws_example&logLimit=20` (`logLimit` clamped between `1` and `50`).
- **Equivalent Server CLI:**
  ```bash
  git status --porcelain=v1 -uall
  git rev-parse --abbrev-ref HEAD
  git branch --format="%(refname:short)"
  git log -n 20 --format="%H%x1f%s%x1f%an%x1f%aI"
  git remote -v
  ```

### 2.3. `diff` (View Changes)
- **UI:** Click a file name or **View Diff** icon in **Staged Changes** or **Changes** to open inline comparison in Monaco Editor (or **Open in Diff Editor** in the summary card).
- **API:** `POST /api/git` with `{ "workspaceId": "ws_example", "action": "diff", "path": "src/App.tsx", "staged": false }`.
- **Real Behavior:**
  - Binary files return `isBinary: true` and empty strings.
  - File read capped at `512 KiB`; `originalContent`/`modifiedContent` truncated at `200,000` chars and `diff` at `50,000` chars (`truncated: true` when exceeded).
  - Leaf symlinks are rejected (`rejectLeafSymlink: true`).
- **Equivalent Server CLI:**
  ```bash
  # staged = true
  git diff --cached --no-ext-diff -- src/App.tsx

  # staged = false (tracked in index)
  git diff --no-ext-diff -- src/App.tsx

  # staged = false (untracked)
  git diff --no-index --no-ext-diff -- /dev/null src/App.tsx
  ```

### 2.4. `stage` and `stageAll`
- **UI:** **`+` (Stage)** icon on each file in **Changes** or **Stage All** button.
- **API:** `POST /api/git` with `action: "stage"` (requires `path` validated by `isSafeRepoPath`) or `action: "stageAll"`.
- **Equivalent Server CLI:**
  ```bash
  git add -- src/App.tsx
  git add -A
  ```

### 2.5. `unstage` and `unstageAll`
- **UI:** **`-` (Unstage)** icon on each file in **Staged Changes** or **Unstage All** button.
- **API:** `POST /api/git` with `action: "unstage"` (requires valid `path`) or `action: "unstageAll"`.
- **Unborn `HEAD` behavior:** When `git rev-parse --verify --quiet HEAD` fails, `NodeGitAdapter` uses `git rm --cached` instead of `git reset`.
- **Equivalent Server CLI:**
  ```bash
  # When HEAD exists
  git reset HEAD -- src/App.tsx
  git reset --

  # When no commit exists yet (unborn HEAD)
  git rm --cached --ignore-unmatch -- src/App.tsx
  git rm -r --cached --ignore-unmatch -- .
  ```

### 2.6. `commit`
- **UI:** Enter **Commit message** and click **Commit Staged (N)** (disabled if message is blank or no staged files exist).
- **API:** `POST /api/git` with `{ "workspaceId": "ws_example", "action": "commit", "message": "feat: add module" }`.
- **Constraints:** `message` cannot be empty after `trim()`, contain null bytes (`\0`), or exceed `4,000` characters.
- **Equivalent Server CLI:**
  ```bash
  git commit -m "feat: add module"
  ```

### 2.7. `branch` (Create Branch) and `checkout` (Switch Branch)
- **UI:** Branch name input `feat/new-branch` + **Create Branch**; branch dropdown + **Checkout**.
- **API:**
  - `POST /api/git` with `{ "workspaceId": "ws_example", "action": "createBranch", "branch": "feat/new-branch" }`.
  - `POST /api/git` with `{ "workspaceId": "ws_example", "action": "checkout", "branch": "feat/new-branch" }`.
- **Validation (`isSafeBranchName`):** rejects empty, length `> 128`, `@`, leading/trailing `/` or `.`, leading `-`, `.lock` suffix, `..`, `@{`, `//`, whitespace, `\`, control chars, or `~^:?*[`. `checkout` checks `refs/heads/<branch>` first (`404` if missing).
- **Equivalent Server CLI:**
  ```bash
  git branch -- feat/new-branch
  git show-ref --verify --quiet refs/heads/feat/new-branch && git checkout feat/new-branch
  ```

---

## 3. `Planned / Not Implemented` Operations

| Operation | Verified Code State | Current Behavior |
| :--- | :--- | :--- |
| **`push`** | `Planned / Not Implemented` | `NodeGitAdapter.capabilities.supportsRemote` is `false`. Direct calls to `GitManager.push()` throw `"Remote Git push is not supported in this browser environment."`. No `/api/git` handler. |
| **`pull`** | `Planned / Not Implemented` | `NodeGitAdapter.capabilities.supportsRemote` is `false`. Direct calls to `GitManager.pull()` throw `"Remote Git pull is not supported in this browser environment."`. No `/api/git` handler. |
| **`fetch`** | `Planned / Not Implemented` | Absent across `GitTypes`, `GitManager`, `NodeGitAdapter`, `/api/git`, and UI. |
| **`stash`** | `Planned / Not Implemented` | Absent across `GitTypes`, `GitManager`, `NodeGitAdapter`, `/api/git`, and UI. |
| **`reset` (user)** | `Planned / Not Implemented` | No `reset` action in API or UI; `git reset` is used internally only by `unstage` and `unstageAll`. |
| **`merge`** | `Planned / Not Implemented` | Absent across `GitTypes`, `GitManager`, `NodeGitAdapter`, `/api/git`, and UI. |
| **`rebase`** | `Planned / Not Implemented` | Absent across `GitTypes`, `GitManager`, `NodeGitAdapter`, `/api/git`, and UI. |
