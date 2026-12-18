# API REST Git (`/api/git`)

> 🌐 **Idioma / Language:** [English](../en/git/api.md) · **Português (BR)** · [Español](../es/git/api.md)

Contrato real implementado em `app/api/git/route.ts` e consumido por `services/git/git-client.ts`.

Todas as respostas incluem o header `Cache-Control: no-store` e exigem `Authorization: Bearer <jwt>`.

---

## 1. `GET /api/git` — Status, Branches, Log e Remotes

Requer papel mínimo **`viewer`** no workspace.

### Query Parameters
- `workspaceId` **(obrigatório):** ID alfanumérico (`^[a-zA-Z0-9_-]{1,64}$`).
- `logLimit` **(opcional):** inteiro entre `1` e `50` (padrão `20`).

### Exemplo de Requisição
```bash
curl -sS -H "Authorization: Bearer <SEU_JWT>" \
  "http://localhost:3000/api/git?workspaceId=ws_exemplo&logLimit=20"
```

### Resposta `200 OK` (quando é repositório Git)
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

### Resposta `200 OK` (quando ainda não foi inicializado)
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

## 2. `POST /api/git` — Ações Git

Requer papel mínimo **`viewer`** para `action: "diff"` e **`editor`** para todas as demais ações.

### 2.1. `init`
Inicializa um repositório Git na raiz do workspace.
```json
{ "workspaceId": "ws_exemplo", "action": "init" }
```
**Resposta `200 OK`:**
```json
{
  "ok": true,
  "isRepository": true,
  "branch": "main",
  "branches": [],
  "files": [{ "path": "package.json", "state": "untracked", "staged": false }]
}
```

### 2.2. `stage` e `stageAll`
```json
{ "workspaceId": "ws_exemplo", "action": "stage", "path": "src/App.tsx" }
```
```json
{ "workspaceId": "ws_exemplo", "action": "stageAll" }
```
**Resposta `200 OK`:** `{ "ok": true, "files": [ ...GitFileStatus ] }`

### 2.3. `unstage` e `unstageAll`
```json
{ "workspaceId": "ws_exemplo", "action": "unstage", "path": "src/App.tsx" }
```
```json
{ "workspaceId": "ws_exemplo", "action": "unstageAll" }
```
**Resposta `200 OK`:** `{ "ok": true, "files": [ ...GitFileStatus ] }`

### 2.4. `diff`
```json
{ "workspaceId": "ws_exemplo", "action": "diff", "path": "src/App.tsx", "staged": false }
```
**Resposta `200 OK`:**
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
`message` é obrigatória (não vazia, sem `\0`, máx. `4.000` caracteres).
```json
{ "workspaceId": "ws_exemplo", "action": "commit", "message": "feat: add handler" }
```
**Resposta `200 OK`:**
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

### 2.6. `createBranch` e `checkout`
`branch` validado por `isSafeBranchName()`.
```json
{ "workspaceId": "ws_exemplo", "action": "createBranch", "branch": "feat/new-branch" }
```
**Resposta `200 OK`:** `{ "ok": true, "branches": ["main", "feat/new-branch"] }`

```json
{ "workspaceId": "ws_exemplo", "action": "checkout", "branch": "feat/new-branch" }
```
**Resposta `200 OK`:** `{ "ok": true, "branch": "feat/new-branch" }`

---

## 3. Ações Não Disponíveis na API (`Planejado / Não implementado`)

As ações `push`, `pull`, `fetch`, `stash`, `reset`, `merge` e `rebase` **não** são aceitas por `POST /api/git` e retornam **`400 Bad Request`** com `{ "error": "Unsupported Git action" }`.
