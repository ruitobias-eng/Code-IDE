# Operações Git — Implementadas vs. Planejadas

> 🌐 **Idioma / Language:** [English](../en/git/operations.md) · **Português (BR)** · [Español](../es/git/operations.md)

Este documento lista exclusivamente o comportamento real verificado em `features/source-control/SourceControlPanel.tsx`, `stores/git.store.ts`, `app/api/git/route.ts`, `services/git/GitManager.ts` e `services/git/NodeGitAdapter.ts`.

---

## 1. Matriz de Operações

| Operação | Status | Camadas Disponíveis |
| :--- | :--- | :--- |
| `status` | **Implementado** | UI (`SourceControlPanel`) + Store + `GET /api/git` + `NodeGitAdapter` |
| `log` | **Implementado** | UI (`SourceControlPanel`, padrão `20`, máx `50`) + Store + `GET /api/git` + `NodeGitAdapter` |
| `remotes` (leitura sanitizada) | **Implementado** | UI (`SourceControlPanel`) + Store + `GET /api/git` + `NodeGitAdapter` |
| `diff` (staged / unstaged) | **Implementado** | UI (Monaco Inline Diff) + Store + `POST /api/git` (`action: "diff"`) + `NodeGitAdapter` |
| `stage` / `stageAll` | **Implementado** | UI + Store + `POST /api/git` (`stage` / `stageAll`) + `NodeGitAdapter` |
| `unstage` / `unstageAll` | **Implementado** | UI + Store + `POST /api/git` (`unstage` / `unstageAll`) + `NodeGitAdapter` |
| `commit` | **Implementado** | UI + Store + `POST /api/git` (`action: "commit"`) + `NodeGitAdapter` |
| `branch` (listar / criar) | **Implementado** | UI + Store + `GET /api/git` + `POST /api/git` (`createBranch`) + `NodeGitAdapter` |
| `checkout` | **Implementado** | UI + Store + `POST /api/git` (`action: "checkout"`) + `NodeGitAdapter` |
| `init` | **Parcial (API/Backend)** | `POST /api/git` (`action: "init"`) + `GitManager` + `NodeGitAdapter` (**sem botão na UI/Store**) |
| `push` | **`Planejado / Não implementado`** | Apenas assinatura opcional em `GitTypes.ts` (`supportsRemote: false` lança erro em `GitManager.push`) |
| `pull` | **`Planejado / Não implementado`** | Apenas assinatura opcional em `GitTypes.ts` (`supportsRemote: false` lança erro em `GitManager.pull`) |
| `fetch` | **`Planejado / Não implementado`** | Não implementado em nenhuma camada |
| `stash` | **`Planejado / Não implementado`** | Não implementado em nenhuma camada |
| `reset` (usuário) | **`Planejado / Não implementado`** | Não exposto na API/UI (usado apenas internamente em `unstage`/`unstageAll`) |
| `merge` / `rebase` | **`Planejado / Não implementado`** | Não implementado em nenhuma camada |

---

## 2. Operações Implementadas (UI + API + CLI Equivalente)

### 2.1. `init` (Inicializar Repositório)
- **UI:** **Não exposto** em `SourceControlPanel.tsx` nem em `useGitStore`.
- **API:** `POST /api/git` com `{ "workspaceId": "ws_exemplo", "action": "init" }`.
- **CLI equivalente no servidor:**
  ```bash
  git init
  ```

### 2.2. `status`, `log` e `remotes`
- **UI:** Botão **Refresh** (`SourceControlPanel`) ou atualização automática ao conectar/abrir um Cloud Workspace. Exibe `branch` atual, arquivos em **Staged Changes** e **Changes**, histórico de **Commits** e lista de **Remotes** (credenciais removidas via `sanitizeGitRemoteUrl`).
- **API:** `GET /api/git?workspaceId=ws_exemplo&logLimit=20` (`logLimit` limitado entre `1` e `50`).
- **CLI equivalente no servidor:**
  ```bash
  git status --porcelain=v1 -uall
  git rev-parse --abbrev-ref HEAD
  git branch --format="%(refname:short)"
  git log -n 20 --format="%H%x1f%s%x1f%an%x1f%aI"
  git remote -v
  ```

### 2.3. `diff` (Visualização de Alterações)
- **UI:** Clique no nome do arquivo ou no ícone **View Diff** em **Staged Changes** ou **Changes** para abrir a comparação inline no Monaco Editor (ou clique em **Open in Diff Editor** no card de resumo).
- **API:** `POST /api/git` com `{ "workspaceId": "ws_exemplo", "action": "diff", "path": "src/App.tsx", "staged": false }`.
- **Comportamento real:**
  - Arquivos binários retornam `isBinary: true` e conteúdos vazios.
  - Leitura limitada a `512 KiB` por arquivo; `originalContent`/`modifiedContent` truncados em `200.000` caracteres e `diff` em `50.000` caracteres (`truncated: true` quando exceder).
  - Leaf symlinks são rejeitados (`rejectLeafSymlink: true`).
- **CLI equivalente no servidor:**
  ```bash
  # staged = true
  git diff --cached --no-ext-diff -- src/App.tsx

  # staged = false (rastreado no index)
  git diff --no-ext-diff -- src/App.tsx

  # staged = false (untracked)
  git diff --no-index --no-ext-diff -- /dev/null src/App.tsx
  ```

### 2.4. `stage` e `stageAll`
- **UI:** Ícone **`+` (Stage)** em cada arquivo de **Changes** ou botão **Stage All**.
- **API:** `POST /api/git` com `action: "stage"` (exige `path` validado por `isSafeRepoPath`) ou `action: "stageAll"`.
- **CLI equivalente no servidor:**
  ```bash
  git add -- src/App.tsx
  git add -A
  ```

### 2.5. `unstage` e `unstageAll`
- **UI:** Ícone **`-` (Unstage)** em cada arquivo de **Staged Changes** ou botão **Unstage All**.
- **API:** `POST /api/git` com `action: "unstage"` (exige `path` válido) ou `action: "unstageAll"`.
- **Comportamento em repositório sem commits (unborn `HEAD`):** quando `git rev-parse --verify --quiet HEAD` falha, `NodeGitAdapter` usa `git rm --cached` em vez de `git reset`.
- **CLI equivalente no servidor:**
  ```bash
  # Quando existe HEAD
  git reset HEAD -- src/App.tsx
  git reset --

  # Quando ainda não existe commit (unborn HEAD)
  git rm --cached --ignore-unmatch -- src/App.tsx
  git rm -r --cached --ignore-unmatch -- .
  ```

### 2.6. `commit`
- **UI:** Preencher o campo **Commit message** e clicar em **Commit Staged (N)** (desabilitado se mensagem vazia ou nenhum arquivo em stage).
- **API:** `POST /api/git` com `{ "workspaceId": "ws_exemplo", "action": "commit", "message": "feat: add module" }`.
- **Restrições:** `message` não pode ser vazia após `trim()`, não pode conter byte nulo (`\0`) nem ultrapassar `4.000` caracteres.
- **CLI equivalente no servidor:**
  ```bash
  git commit -m "feat: add module"
  ```

### 2.7. `branch` (Criar Branch) e `checkout` (Trocar Branch)
- **UI:** Campo `feat/new-branch` + botão **Create Branch**; seletor de branch + botão **Checkout**.
- **API:**
  - `POST /api/git` com `{ "workspaceId": "ws_exemplo", "action": "createBranch", "branch": "feat/new-branch" }`.
  - `POST /api/git` com `{ "workspaceId": "ws_exemplo", "action": "checkout", "branch": "feat/new-branch" }`.
- **Validação (`isSafeBranchName`):** rejeita vazio, comprimento `> 128`, `@`, início/fim com `/` ou `.`, início com `-`, sufixo `.lock`, `..`, `@{`, `//`, espaços, `\`, caracteres de controle ou `~^:?*[`. Em `checkout`, verifica antes se `refs/heads/<branch>` existe (senão HTTP `404`).
- **CLI equivalente no servidor:**
  ```bash
  git branch -- feat/new-branch
  git show-ref --verify --quiet refs/heads/feat/new-branch && git checkout feat/new-branch
  ```

---

## 3. Operações `Planejado / Não implementado`

| Operação | Estado Verificado no Código | Comportamento Atual |
| :--- | :--- | :--- |
| **`push`** | `Planejado / Não implementado` | `NodeGitAdapter.capabilities.supportsRemote` é `false`. Chamadas internas a `GitManager.push()` lançam `"Remote Git push is not supported in this browser environment."`. Sem rota em `/api/git`. |
| **`pull`** | `Planejado / Não implementado` | `NodeGitAdapter.capabilities.supportsRemote` é `false`. Chamadas internas a `GitManager.pull()` lançam `"Remote Git pull is not supported in this browser environment."`. Sem rota em `/api/git`. |
| **`fetch`** | `Planejado / Não implementado` | Inexistente em `GitTypes`, `GitManager`, `NodeGitAdapter`, `/api/git` e UI. |
| **`stash`** | `Planejado / Não implementado` | Inexistente em `GitTypes`, `GitManager`, `NodeGitAdapter`, `/api/git` e UI. |
| **`reset` (usuário)** | `Planejado / Não implementado` | Não existe ação `reset` na API ou UI; `git reset` é usado apenas internamente por `unstage` e `unstageAll`. |
| **`merge`** | `Planejado / Não implementado` | Inexistente em `GitTypes`, `GitManager`, `NodeGitAdapter`, `/api/git` e UI. |
| **`rebase`** | `Planejado / Não implementado` | Inexistente em `GitTypes`, `GitManager`, `NodeGitAdapter`, `/api/git` e UI. |
