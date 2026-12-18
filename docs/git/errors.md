# Catálogo de Erros — Módulo Git

> 🌐 **Idioma / Language:** [English](../en/git/errors.md) · **Português (BR)** · [Español](../es/git/errors.md)

Tabela consolidada com os erros reais emitidos por `app/api/git/route.ts`, `services/git/workspace-resolver.ts`, `services/git/GitManager.ts`, `services/git/NodeGitAdapter.ts` e `stores/git.store.ts`.

---

## 1. Erros de Autenticação, Autorização e Rate Limit

| HTTP | Mensagem Real Exibida (após sanitização) | Causa Raiz | Ação Recomendada |
| :--- | :--- | :--- | :--- |
| `401` | `Authentication required.` | Header `Authorization` ausente, sem prefixo `Bearer `, ou token vazio. | Informar um JWT válido em memória na conexão Git / Cloud Workspace. |
| `401` | `Invalid or expired authentication token.` | JWT malformado, algoritmo diferente de `HS256`, assinatura inválida, `exp` ausente/expirado ou `sub` fora de `^[a-zA-Z0-9_-]{1,64}$`. | Renovar o token de sessão (ou verificar se `JWT_SECRET` é consistente no servidor). |
| `401` | `Invalid user identity.` | `userId` vazio ou inválido ao resolver workspace. | Reautenticar com token contendo `sub` válido. |
| `403` | `Access denied for this workspace.` | Usuário não é membro do workspace ou possui apenas `viewer` tentando ação `editor`. | Solicitar permissão `editor`/`owner` ou usar apenas `GET /api/git` e `diff`. |
| `403` | `Forbidden workspace path.` | Diretório do workspace (ou pai) é symlink ou escapa de `rootDir` / `WORKSPACES_ROOT`. | Corrigir estrutura de diretórios do workspace no servidor (remover symlinks inválidos). |
| `403` | `Symlinks pointing outside or through directories are forbidden.` | Caminho do arquivo atravessa symlink intermediário ou symlink de folha bloqueado (`rejectLeafSymlink`). | Usar arquivos regulares dentro do repositório, sem symlinks. |
| `403` | `Broken or unresolved symlink is forbidden.` | Symlink quebrado no caminho consultado em `resolveContainedRepoPath`. | Remover ou corrigir o symlink quebrado no workspace. |
| `403` | `Forbidden path outside workspace.` | Caminho ou alvo de symlink resolve fora da raiz canônica do repositório. | Garantir que todos os caminhos permaneçam dentro do workspace. |
| `429` | `Too many Git requests. Please wait a moment.` | Mais de `300` requisições por usuário em janela de `60s` (`git:${userId}`). | Aguardar expiração da janela e reduzir chamadas repetidas de refresh. |

---

## 2. Erros de Validação e Estado do Repositório

| HTTP / Camada | Mensagem Real Exibida | Causa Raiz | Ação Recomendada |
| :--- | :--- | :--- | :--- |
| `400` | `Invalid workspaceId.` | `workspaceId` ausente ou fora do padrão `^[a-zA-Z0-9_-]{1,64}$`. | Fornecer um `workspaceId` alfanumérico válido (`_`, `-`). |
| `400` | `Invalid JSON request body.` / `Request body must be a JSON object.` | Corpo de `POST /api/git` inválido ou não é objeto JSON. | Enviar objeto JSON válido com `Content-Type: application/json`. |
| `400` | `Workspace is not a Git repository.` | Ação diferente de `init` executada quando `isRepository()` é `false` (ou `.git` pertence a pasta pai). | Executar `POST /api/git` com `action: "init"` antes das demais operações. |
| `400` | `Invalid path` | `path` ausente, absoluto, com `..`, `\`, drive Windows, controle ou segmento `.git`. | Enviar caminho relativo POSIX válido dentro do repositório. |
| `400` | `Invalid repository path: "<path>"` | Caminho rejeitado por `isSafeRepoPath` em `resolveContainedRepoPath` ou `GitManager`. | Normalizar para caminho relativo seguro sem `..` ou `.git`. |
| `400` | `Commit message is required` / `Commit message cannot be empty.` | `message` ausente ou composta apenas por espaços. | Preencher uma mensagem de `commit` não vazia. |
| `400` | `Commit message is invalid or exceeds maximum length.` | `message` contém `\0` ou excede `4.000` caracteres. | Remover caracteres nulos e reduzir mensagem para até `4.000` caracteres. |
| `400` | `Invalid branch name` / `Invalid branch name: "<branch>"` | Nome rejeitado por `isSafeBranchName` (ex.: `..`, `.lock`, `-`, espaços, `@{`, `//`, `> 128` chars). | Usar nome de `branch` compatível com as regras do Git (ex.: `feat/minha-feature`). |
| `400` | `Unsupported Git action` | `action` enviada em `POST /api/git` não corresponde às ações suportadas. | Usar apenas `init`, `stage`, `stageAll`, `unstage`, `unstageAll`, `diff`, `commit`, `createBranch`, `checkout`. |
| `404` | `Workspace not found.` / `Workspace storage directory not found.` | Workspace inexistente ou excluído sem diretório legado equivalente. | Selecionar um workspace existente ou criar novo Cloud Workspace. |
| `404` | `Branch "<branch>" does not exist.` | Tentativa de `checkout` para branch que não existe em `refs/heads/`. | Criar a branch antes (`createBranch`) ou selecionar uma existente. |
| `404` | `File not found in repository: "<path>"` | `action: "diff"` em arquivo inexistente no disco, no index e no `HEAD`. | Atualizar status (`refresh`) e selecionar um arquivo válido. |
| `500` | `Workspace metadata integrity error.` | Metadados `.json` e `.bak` do workspace corrompidos ou conflito de anti-ressurreição. | Inspecionar integridade de metadados/auditoria no servidor. |
| `500` | `Git operation failed` / mensagem sanitizada do `git` | Falha no processo `git` (ex.: timeout de `10s`, commit sem alterações staged ou sem `user.name`/`user.email`). | Verificar status staged e configuração local do repositório; caminhos e tokens são mascarados automaticamente. |
| Cliente (`GitManager`) | `Remote Git push is not supported in this browser environment.` / `Remote Git pull is not supported in this browser environment.` | Chamada direta a `GitManager.push()`/`pull()` quando `supportsRemote` é `false`. | Operação ainda **`Planejado / Não implementado`** no runtime atual. |
