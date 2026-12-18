# Autenticação, Permissões e Segurança do Módulo Git

> 🌐 **Idioma / Language:** [English](../en/git/auth.md) · **Português (BR)** · [Español](../es/git/auth.md)

Este documento detalha o modelo real de autenticação, autorização (RBAC), rate limiting e confinamento de sistema de arquivos aplicado a `/api/git`.

---

## 1. Fluxo de Autenticação (JWT Bearer)

1. **Armazenamento no cliente (`stores/git.store.ts` e `features/source-control/SourceControlPanel.tsx`):**
   - O token é mantido **exclusivamente em memória** na aba (`connection.token`), nunca em `localStorage` ou `sessionStorage`.
   - Ao abrir um Cloud Workspace via `useWorkspaceStore.openWorkspace()`, o `workspaceId` e o token em memória são propagados automaticamente para `useGitStore.setConnection()`.
2. **Validação no servidor (`services/git/workspace-resolver.ts` -> `authenticateRequest`):**
   - Exige header `Authorization: Bearer <token>`.
   - Valida o token via `verifyJwt()` (`lib/auth-utils.ts`):
     - Algoritmo obrigatório no header: `HS256`.
     - Assinatura verificada com `timingSafeEqual` sobre HMAC-SHA256.
     - Exige claim `exp` numérica finita e não expirada (`exp > now`).
     - Exige `payload.sub` string compatível com `SAFE_ID_REGEX` (`^[a-zA-Z0-9_-]{1,64}$`).
3. **Configuração de `JWT_SECRET` (Limitação conhecida na base `5ccbc06`):**
   - Em `lib/auth-utils.ts`, quando `process.env.JWT_SECRET` está ausente/vazio, `getJwtSecret()` gera um segredo efêmero em `globalThis`. Em ambientes com reinicializações ou múltiplas instâncias, isso invalida sessões entre processos — recomenda-se definir `JWT_SECRET` forte no ambiente de execução.

---

## 2. Autorização por Papel (RBAC) e Multi-Tenancy

A resolução de caminho em `app/api/git/route.ts` chama `resolveAuthorizedWorkspacePath(userId, workspaceId, requiredRole)`:

| Operação | Papel Mínimo Exigido | Observação |
| :--- | :--- | :--- |
| `GET /api/git` | `viewer` | Leitura de status, branches, log e remotes. |
| `POST /api/git` (`action: "diff"`) | `viewer` | Leitura de diff de arquivo. |
| `POST /api/git` (`init`, `stage`, `stageAll`, `unstage`, `unstageAll`, `commit`, `createBranch`, `checkout`) | `editor` | Qualquer mutação no índice, working tree ou branches exige `editor` ou `owner`. |

### Ordem de resolução do workspace (`resolveAuthorizedWorkspacePath`)
1. **Cloud Workspace Manager (FASE 1.6):**
   - Verifica `WorkspaceManager.getPhysicalRoot(userId, workspaceId, requiredRole)` contra o registro de metadados e tombstones.
   - Percorre cada segmento do caminho verificando `lstatSync` (proíbe symlinks e não-diretórios) e confirma confinamento pós-`realpathSync` dentro de `manager.rootDir`.
2. **Fallback legado (FASE 1.5):**
   - Acionado **somente** quando `WorkspaceManager` lança `WorkspaceNotFoundError` (erros `WorkspaceAccessDeniedError` e `WorkspaceCorruptedError` interrompem imediatamente sem fallback).
   - Resolve `WORKSPACES_ROOT/<userId>/<workspaceId>`, repetindo as checagens de `lstatSync` e confinamento pós-`realpathSync`.

> **Atenção:** Como um Cloud Workspace excluído (`status === 'deleted'`) também lança `WorkspaceNotFoundError`, a Fase 2 prevê endurecimento específico para impedir qualquer queda para diretório legado homônimo após deleção.

---

## 3. Rate Limiting

- Aplicado no início de `GET /api/git` e `POST /api/git` em `app/api/git/route.ts` via `checkRateLimit(\`git:${userId}\`, 300, 60_000)`:
  - Limite: **300 requisições por usuário a cada 60 segundos**.
  - Ao exceder, retorna **HTTP `429`** (`Too many Git requests. Please wait a moment.`).
  - **Limitação atual (`lib/rate-limit.ts`):** usa `Map` em memória de processo único (best-effort; não compartilhado entre múltiplas instâncias serverless/container).

---

## 4. Proteções de Execução e Sistema de Arquivos (`NodeGitAdapter`)

- **Sem invocação de shell:** todos os comandos usam `execFile('git', ...)` com array de argumentos e `--` antes de caminhos/branches dinâmicos.
- **Ambiente isolado (`buildGitEnv`):**
  - `GIT_TERMINAL_PROMPT=0` (impede bloqueio interativo aguardando credenciais).
  - `GIT_CONFIG_NOSYSTEM=1` (ignora configuração global de sistema).
  - `GIT_CEILING_DIRECTORIES=path.dirname(this.rootDir)` (impede que o Git suba para um repositório pai fora do workspace).
- **Limites de execução:** timeout de `10.000 ms` e `maxBuffer` de `2 MiB`.
- **Validação estrita de caminhos (`isSafeRepoPath` + `resolveContainedRepoPath`):**
  - Rejeita paths vazios, absolutos (`/`), `..`, `\`, drives Windows (`C:`), caracteres de controle (`\x00-\x1f`, `\x7f`) e segmento `.git`.
  - Percorre todos os segmentos do path no disco rejeitando symlinks intermediários, symlinks apontando para fora da raiz real do repositório e broken symlinks. Em `getFileDiff`, também rejeita symlink na folha (`rejectLeafSymlink: true`).
- **Sanitização de segredos e caminhos internos (`sanitizeGitRemoteUrl`, `sanitizeGitErrorMessage`):**
  - Credenciais em URLs (`https://user:pass@...`, `ssh://user:pass@...`) são removidas antes de retornar `remotes` ou mensagens de erro.
  - Caminhos físicos do servidor (`workspacePath`, `WORKSPACES_ROOT`) são substituídos por `<workspace>` e `<workspaces>`, e prefixos `Command failed: git...` são removidos.
