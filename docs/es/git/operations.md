# Operaciones Git — Implementadas vs. Planificadas

> 🌐 **Idioma / Language:** [English](../../en/git/operations.md) · [Português (BR)](../../git/operations.md) · **Español**

Este documento enumera exclusivamente el comportamiento real verificado en `features/source-control/SourceControlPanel.tsx`, `stores/git.store.ts`, `app/api/git/route.ts`, `services/git/GitManager.ts` y `services/git/NodeGitAdapter.ts`.

---

## 1. Matriz de Operaciones

| Operación | Estado | Capas Disponibles |
| :--- | :--- | :--- |
| `status` | **Implementado** | UI (`SourceControlPanel`) + Store + `GET /api/git` + `NodeGitAdapter` |
| `log` | **Implementado** | UI (`SourceControlPanel`, por defecto `20`, máx `50`) + Store + `GET /api/git` + `NodeGitAdapter` |
| `remotes` (lectura saneada) | **Implementado** | UI (`SourceControlPanel`) + Store + `GET /api/git` + `NodeGitAdapter` |
| `diff` (staged / unstaged) | **Implementado** | UI (Monaco Inline Diff) + Store + `POST /api/git` (`action: "diff"`) + `NodeGitAdapter` |
| `stage` / `stageAll` | **Implementado** | UI + Store + `POST /api/git` (`stage` / `stageAll`) + `NodeGitAdapter` |
| `unstage` / `unstageAll` | **Implementado** | UI + Store + `POST /api/git` (`unstage` / `unstageAll`) + `NodeGitAdapter` |
| `commit` | **Implementado** | UI + Store + `POST /api/git` (`action: "commit"`) + `NodeGitAdapter` |
| `branch` (listar / crear) | **Implementado** | UI + Store + `GET /api/git` + `POST /api/git` (`createBranch`) + `NodeGitAdapter` |
| `checkout` | **Implementado** | UI + Store + `POST /api/git` (`action: "checkout"`) + `NodeGitAdapter` |
| `init` | **Parcial (API/Backend)** | `POST /api/git` (`action: "init"`) + `GitManager` + `NodeGitAdapter` (**sin botón en UI/Store**) |
| `push` | **`Planificado / No implementado`** | Solo firma opcional en `GitTypes.ts` (`supportsRemote: false` lanza error en `GitManager.push`) |
| `pull` | **`Planificado / No implementado`** | Solo firma opcional en `GitTypes.ts` (`supportsRemote: false` lanza error en `GitManager.pull`) |
| `fetch` | **`Planificado / No implementado`** | No implementado en ninguna capa |
| `stash` | **`Planificado / No implementado`** | No implementado en ninguna capa |
| `reset` (usuario) | **`Planificado / No implementado`** | No expuesto en API/UI (usado solo internamente en `unstage`/`unstageAll`) |
| `merge` / `rebase` | **`Planificado / No implementado`** | No implementado en ninguna capa |

---

## 2. Operaciones Implementadas (UI + API + CLI Equivalente)

### 2.1. `init` (Inicializar Repositorio)
- **UI:** **No expuesto** en `SourceControlPanel.tsx` ni en `useGitStore`.
- **API:** `POST /api/git` con `{ "workspaceId": "ws_ejemplo", "action": "init" }`.
- **CLI equivalente en servidor:**
  ```bash
  git init
  ```

### 2.2. `status`, `log` y `remotes`
- **UI:** Botón **Refresh** (`SourceControlPanel`) o actualización automática al conectar/abrir un Cloud Workspace. Muestra la `branch` actual, archivos en **Staged Changes** y **Changes**, historial de **Commits** y **Remotes** (credenciales eliminadas vía `sanitizeGitRemoteUrl`).
- **API:** `GET /api/git?workspaceId=ws_ejemplo&logLimit=20` (`logLimit` limitado entre `1` y `50`).
- **CLI equivalente en servidor:**
  ```bash
  git status --porcelain=v1 -uall
  git rev-parse --abbrev-ref HEAD
  git branch --format="%(refname:short)"
  git log -n 20 --format="%H%x1f%s%x1f%an%x1f%aI"
  git remote -v
  ```

### 2.3. `diff` (Visualización de Cambios)
- **UI:** Haz clic en el nombre del archivo o en el icono **View Diff** en **Staged Changes** o **Changes** para abrir la comparación inline en Monaco Editor (o **Open in Diff Editor** en la tarjeta de resumen).
- **API:** `POST /api/git` con `{ "workspaceId": "ws_ejemplo", "action": "diff", "path": "src/App.tsx", "staged": false }`.
- **Comportamiento real:**
  - Los archivos binarios devuelven `isBinary: true` y contenido vacío.
  - Lectura limitada a `512 KiB` por archivo; `originalContent`/`modifiedContent` truncados a `200.000` caracteres y `diff` a `50.000` caracteres (`truncated: true` si excede).
  - Los leaf symlinks son rechazados (`rejectLeafSymlink: true`).
- **CLI equivalente en servidor:**
  ```bash
  # staged = true
  git diff --cached --no-ext-diff -- src/App.tsx

  # staged = false (rastreado en el índice)
  git diff --no-ext-diff -- src/App.tsx

  # staged = false (untracked)
  git diff --no-index --no-ext-diff -- /dev/null src/App.tsx
  ```

### 2.4. `stage` y `stageAll`
- **UI:** Icono **`+` (Stage)** en cada archivo de **Changes** o botón **Stage All**.
- **API:** `POST /api/git` con `action: "stage"` (exige `path` validado por `isSafeRepoPath`) o `action: "stageAll"`.
- **CLI equivalente en servidor:**
  ```bash
  git add -- src/App.tsx
  git add -A
  ```

### 2.5. `unstage` y `unstageAll`
- **UI:** Icono **`-` (Unstage)** en cada archivo de **Staged Changes** o botón **Unstage All**.
- **API:** `POST /api/git` con `action: "unstage"` (exige `path` válido) o `action: "unstageAll"`.
- **Comportamiento sin commits previos (unborn `HEAD`):** cuando `git rev-parse --verify --quiet HEAD` falla, `NodeGitAdapter` usa `git rm --cached` en lugar de `git reset`.
- **CLI equivalente en servidor:**
  ```bash
  # Cuando existe HEAD
  git reset HEAD -- src/App.tsx
  git reset --

  # Cuando aún no hay commit (unborn HEAD)
  git rm --cached --ignore-unmatch -- src/App.tsx
  git rm -r --cached --ignore-unmatch -- .
  ```

### 2.6. `commit`
- **UI:** Completar **Commit message** y pulsar **Commit Staged (N)** (deshabilitado si el mensaje está vacío o no hay archivos staged).
- **API:** `POST /api/git` con `{ "workspaceId": "ws_ejemplo", "action": "commit", "message": "feat: add module" }`.
- **Restricciones:** `message` no puede estar vacío tras `trim()`, contener byte nulo (`\0`) ni superar `4.000` caracteres.
- **CLI equivalente en servidor:**
  ```bash
  git commit -m "feat: add module"
  ```

### 2.7. `branch` (Crear Rama) y `checkout` (Cambiar de Rama)
- **UI:** Campo `feat/new-branch` + **Create Branch**; selector de rama + **Checkout**.
- **API:**
  - `POST /api/git` con `{ "workspaceId": "ws_ejemplo", "action": "createBranch", "branch": "feat/new-branch" }`.
  - `POST /api/git` con `{ "workspaceId": "ws_ejemplo", "action": "checkout", "branch": "feat/new-branch" }`.
- **Validación (`isSafeBranchName`):** rechaza vacío, longitud `> 128`, `@`, inicio/fin con `/` o `.`, inicio con `-`, sufijo `.lock`, `..`, `@{`, `//`, espacios, `\`, caracteres de control o `~^:?*[`. En `checkout`, comprueba primero si existe `refs/heads/<branch>` (HTTP `404` si falta).
- **CLI equivalente en servidor:**
  ```bash
  git branch -- feat/new-branch
  git show-ref --verify --quiet refs/heads/feat/new-branch && git checkout feat/new-branch
  ```

---

## 3. Operaciones `Planificado / No implementado`

| Operación | Estado Verificado en el Código | Comportamiento Actual |
| :--- | :--- | :--- |
| **`push`** | `Planificado / No implementado` | `NodeGitAdapter.capabilities.supportsRemote` es `false`. Llamadas directas a `GitManager.push()` lanzan `"Remote Git push is not supported in this browser environment."`. Sin ruta en `/api/git`. |
| **`pull`** | `Planificado / No implementado` | `NodeGitAdapter.capabilities.supportsRemote` es `false`. Llamadas directas a `GitManager.pull()` lanzan `"Remote Git pull is not supported in this browser environment."`. Sin ruta en `/api/git`. |
| **`fetch`** | `Planificado / No implementado` | Inexistente en `GitTypes`, `GitManager`, `NodeGitAdapter`, `/api/git` y UI. |
| **`stash`** | `Planificado / No implementado` | Inexistente en `GitTypes`, `GitManager`, `NodeGitAdapter`, `/api/git` y UI. |
| **`reset` (usuario)** | `Planificado / No implementado` | No existe acción `reset` en API ni UI; `git reset` solo se usa internamente en `unstage` y `unstageAll`. |
| **`merge`** | `Planificado / No implementado` | Inexistente en `GitTypes`, `GitManager`, `NodeGitAdapter`, `/api/git` y UI. |
| **`rebase`** | `Planificado / No implementado` | Inexistente en `GitTypes`, `GitManager`, `NodeGitAdapter`, `/api/git` y UI. |
