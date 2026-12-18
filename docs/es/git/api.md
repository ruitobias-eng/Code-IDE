# API REST Git (`/api/git`)

> 🌐 **Idioma / Language:** [English](../../en/git/api.md) · [Português (BR)](../../git/api.md) · **Español**

Contrato real implementado en `app/api/git/route.ts` y consumido por `services/git/git-client.ts`.

Todas las respuestas incluyen la cabecera `Cache-Control: no-store` y exigen `Authorization: Bearer <jwt>`.

---

## 1. `GET /api/git` — Estado, Ramas, Log y Remotes

Requiere rol mínimo **`viewer`** en el workspace.

### Parámetros de Consulta (Query Parameters)
- `workspaceId` **(obligatorio):** ID alfanumérico (`^[a-zA-Z0-9_-]{1,64}$`).
- `logLimit` **(opcional):** entero entre `1` y `50` (por defecto `20`).

### Ejemplo de Solicitud
```bash
curl -sS -H "Authorization: Bearer <TU_JWT>" \
  "http://localhost:3000/api/git?workspaceId=ws_ejemplo&logLimit=20"
```

### Respuesta `200 OK` (repositorio Git inicializado)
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

### Respuesta `200 OK` (aún no inicializado)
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

## 2. `POST /api/git` — Acciones Git

Requiere rol mínimo **`viewer`** para `action: "diff"` y **`editor`** para todas las demás acciones.

### 2.1. `init`
Inicializa un repositorio Git en la raíz del workspace.
```json
{ "workspaceId": "ws_ejemplo", "action": "init" }
```
**Respuesta `200 OK`:**
```json
{
  "ok": true,
  "isRepository": true,
  "branch": "main",
  "branches": [],
  "files": [{ "path": "package.json", "state": "untracked", "staged": false }]
}
```

### 2.2. `stage` y `stageAll`
```json
{ "workspaceId": "ws_ejemplo", "action": "stage", "path": "src/App.tsx" }
```
```json
{ "workspaceId": "ws_ejemplo", "action": "stageAll" }
```
**Respuesta `200 OK`:** `{ "ok": true, "files": [ ...GitFileStatus ] }`

### 2.3. `unstage` y `unstageAll`
```json
{ "workspaceId": "ws_ejemplo", "action": "unstage", "path": "src/App.tsx" }
```
```json
{ "workspaceId": "ws_ejemplo", "action": "unstageAll" }
```
**Respuesta `200 OK`:** `{ "ok": true, "files": [ ...GitFileStatus ] }`

### 2.4. `diff`
```json
{ "workspaceId": "ws_ejemplo", "action": "diff", "path": "src/App.tsx", "staged": false }
```
**Respuesta `200 OK`:**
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
`message` es obligatorio (no vacío, sin `\0`, máx. `4.000` caracteres).
```json
{ "workspaceId": "ws_ejemplo", "action": "commit", "message": "feat: add handler" }
```
**Respuesta `200 OK`:**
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

### 2.6. `createBranch` y `checkout`
`branch` validado por `isSafeBranchName()`.
```json
{ "workspaceId": "ws_ejemplo", "action": "createBranch", "branch": "feat/new-branch" }
```
**Respuesta `200 OK`:** `{ "ok": true, "branches": ["main", "feat/new-branch"] }`

```json
{ "workspaceId": "ws_ejemplo", "action": "checkout", "branch": "feat/new-branch" }
```
**Respuesta `200 OK`:** `{ "ok": true, "branch": "feat/new-branch" }`

---

## 3. Acciones No Disponibles en la API (`Planificado / No implementado`)

Las acciones `push`, `pull`, `fetch`, `stash`, `reset`, `merge` y `rebase` **no** son aceptadas por `POST /api/git` y devuelven **`400 Bad Request`** con `{ "error": "Unsupported Git action" }`.
