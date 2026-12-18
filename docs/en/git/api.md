# Git REST API (`/api/git`)

> 🌐 **Language / Idioma:** **English** · [Português (BR)](../../git/api.md) · [Español](../../es/git/api.md)

Real contract implemented in `app/api/git/route.ts` and consumed by `services/git/git-client.ts`.

All responses set `Cache-Control: no-store` and require `Authorization: Bearer <jwt>`.

---

## 1. `GET /api/git` — Status, Branches, Log & Remotes

Requires minimum role **`viewer`** on the workspace.

### Query Parameters
- `workspaceId` **(required):** Alphanumeric ID (`^[a-zA-Z0-9_-]{1,64}$`).
- `logLimit` **(optional):** Integer between `1` and `50` (default `20`).

### Example Request
```bash
curl -sS -H "Authorization: Bearer <YOUR_JWT>" \
  "http://localhost:3000/api/git?workspaceId=ws_example&logLimit=20"
```

### Response `200 OK` (Git repository initialized)
```json
{
  "isRepository": true,
  "branch": "main",
  "branches": ["main", "feat/ui"],
  "files": [
    { "path": "src/App.tsx", "state": "modified", "staged": false },
    { "path": "README.md", "state": "added", "staged": true }
  ],
  "log": [
    {
      "hash": "0123456789abcdef0123456789abcdef01234567",
      "message": "feat: initial setup",
      "author": "Developer",
      "date": "2026-12-16T12:00:00+00:00"
    }
  ],
  "remotes": [
    { "name": "origin", "url": "https://github.com/org/repo.git" }
  ]
}
```

### Response `200 OK` (not initialized yet)
```json
{
  "isRepository": false,
  "branch": null,
  "branches": [],
  "files": [],
  "log": [],
  "remotes": []
}
```

---

## 2. `POST /api/git` — Git Actions

Requires minimum role **`viewer`** for `action: "diff"` and **`editor`** for all other actions.

### 2.1. `init`
Initializes a Git repository at the workspace root.
```json
{ "workspaceId": "ws_example", "action": "init" }
```
**Response `200 OK`:**
```json
{
  "ok": true,
  "isRepository": true,
  "branch": "main",
  "branches": [],
  "files": [{ "path": "package.json", "state": "untracked", "staged": false }]
}
```

### 2.2. `stage` & `stageAll`
```json
{ "workspaceId": "ws_example", "action": "stage", "path": "src/App.tsx" }
```
```json
{ "workspaceId": "ws_example", "action": "stageAll" }
```
**Response `200 OK`:** `{ "ok": true, "files": [ ...GitFileStatus ] }`

### 2.3. `unstage` & `unstageAll`
```json
{ "workspaceId": "ws_example", "action": "unstage", "path": "src/App.tsx" }
```
```json
{ "workspaceId": "ws_example", "action": "unstageAll" }
```
**Response `200 OK`:** `{ "ok": true, "files": [ ...GitFileStatus ] }`

### 2.4. `diff`
```json
{ "workspaceId": "ws_example", "action": "diff", "path": "src/App.tsx", "staged": false }
```
**Response `200 OK`:**
```json
{
  "path": "src/App.tsx",
  "staged": false,
  "diff": "diff --git a/src/App.tsx b/src/App.tsx\n...",
  "originalContent": "export const a = 1;\n",
  "modifiedContent": "export const a = 2;\n",
  "originalLabel": "Index",
  "modifiedLabel": "Working Tree",
  "isBinary": false,
  "truncated": false
}
```

### 2.5. `commit`
`message` is required (non-empty, no `\0`, max `4,000` chars).
```json
{ "workspaceId": "ws_example", "action": "commit", "message": "feat: add handler" }
```
**Response `200 OK`:**
```json
{
  "ok": true,
  "commit": {
    "hash": "0123456789abcdef0123456789abcdef01234567",
    "message": "feat: add handler",
    "author": "Developer",
    "date": "2026-12-16T12:05:00+00:00"
  }
}
```

### 2.6. `createBranch` & `checkout`
`branch` validated by `isSafeBranchName()`.
```json
{ "workspaceId": "ws_example", "action": "createBranch", "branch": "feat/new-branch" }
```
**Response `200 OK`:** `{ "ok": true, "branches": ["main", "feat/new-branch"] }`

```json
{ "workspaceId": "ws_example", "action": "checkout", "branch": "feat/new-branch" }
```
**Response `200 OK`:** `{ "ok": true, "branch": "feat/new-branch" }`

---

## 3. Actions Not Available on the API (`Planned / Not Implemented`)

`push`, `pull`, `fetch`, `stash`, `reset`, `merge`, and `rebase` are **not** accepted by `POST /api/git` and return **`400 Bad Request`** with `{ "error": "Unsupported Git action" }`.
