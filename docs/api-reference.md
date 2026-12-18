# Referência de APIs — CODE IDE

> 🌐 **Idioma / Language:** [English](en/api-reference.md) · **Português (BR)** · [Español](es/api-reference.md)

Esta página resume todos os endpoints REST implementados em `app/api/`. Para o contrato detalhado do módulo Git (`/api/git`), consulte [docs/git/api.md](git/api.md).

---

## 1. Execução Remota de Código — `POST /api/execute`

Arquivo: `app/api/execute/route.ts`

Executa trechos de código em 20 linguagens configuradas em `lib/languages.ts` utilizando o serviço Piston (`PISTON_API_URL`, padrão `https://emkc.org/api/v2/piston`).

**Body (JSON):**
```json
{
  "language": "python",
  "code": "print('Hello, student!')",
  "stdin": ""
}
```

**IDs suportados em `language`:**
`python`, `javascript`, `typescript`, `c`, `cpp`, `java`, `csharp`, `rust`, `go`, `ruby`, `swift`, `kotlin`, `dart`, `perl`, `scala`, `julia`, `php`, `bash`, `sql`, `verilog`.

**Respostas:**
- `200 OK`: `{ stdout, stderr, exitCode, language, version, executionTimeMs }`
- `400 Bad Request`: Campos obrigatórios ausentes ou linguagem não suportada.
- `502 Bad Gateway`: Falha retornada pelo serviço Piston remoto.
- `500 Internal Server Error`: Erro inesperado de rede ou execução.

---

## 2. Compartilhamento de Snippets — `/api/share`

Arquivos: `app/api/share/route.ts`, `app/api/share/[id]/route.ts`, `lib/share-store.ts`

Armazena snippets com expiração de **7 dias** (`604800` segundos) no Upstash Redis (se `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` estiverem configurados) ou em `Map` em memória no fallback local.

- **`POST /api/share`**
  - Body: `{ "language": "typescript", "code": "...", "title": "opcional" }`
  - Resposta `200`: `{ "id": "<8-chars>", "url": "<APP_URL|origin>/?share=<id>", "expiresAt": "<ISO>" }`
- **`GET /api/share/[id]`**
  - Resposta `200`: `{ id, title, language, code, createdAt, expiresAt }`
  - Resposta `404`: Snippet não encontrado ou expirado.
- **`DELETE /api/share/[id]`**
  - Resposta `200`: `{ deleted: true, id }` (ou `404` se inexistente).

---

## 3. Registro e Token JWT — `POST /api/auth/register`

Arquivo: `app/api/auth/register/route.ts`

- Aplica rate limit por IP (`10` requisições / `60s`).
- Valida e-mail e senha mínima de **8 caracteres**.
- Verifica se a senha apareceu em vazamentos públicos usando `isPasswordPwned` (Have I Been Pwned k-anonymity).
- Retorna `201 Created` com `{ token, user }` (JWT assinado com `JWT_SECRET`).

---

## 4. Assistente de IA — `/api/ai/chat` e `/api/ai/agent`

Arquivos: `app/api/ai/chat/route.ts`, `app/api/ai/agent/route.ts`

Ambos exigem `GEMINI_API_KEY` configurada no servidor (retornam `500` se ausente) e aceitam os modelos permitidos: `gemini-4-hydrogen` (padrão), `gemini-4-neon`, `gemini-4-carbon` e `gemini-3.5-flash-lite`.

- **`POST /api/ai/chat`**
  - Body: `{ prompt, model?, mode?, context?, activeFilePath?, requestCodeEdit? }`
  - Quando `requestCodeEdit: true` com `activeFilePath`, usa schema JSON estruturado para devolver `proposedEdit: { filePath, content }` compatível com o **Inline Diff** do editor.
- **`POST /api/ai/agent`**
  - Body: `{ contents, model?, mode?, permissions?, workspaceFiles?, activeFilePath? }`
  - Expõe declarações de ferramentas conforme `permissions`:
    - `readFiles !== false`: `readFile`, `searchWorkspace`, `validateJson`
    - `editFiles !== false`: `proposeDiff`
  - Retorna `{ status: 'tool_calls' | 'final', text, functionCalls, modelContent, usage }`.

---

## 5. Cloud Workspaces — `/api/workspaces/*`

Arquivos em `app/api/workspaces/` (todos exigem `Authorization: Bearer <token>` validado via `authenticateRequest`):

| Rota | Métodos | Finalidade |
| --- | --- | --- |
| `/api/workspaces` | `GET`, `POST` | Listar workspaces do usuário (`300 req/60s`) e criar workspace (`100 req/60s`) |
| `/api/workspaces/[id]` | `GET`, `PATCH`, `DELETE` | Consultar metadados, atualizar/arquivar e excluir workspace (com confirmação de nome) |
| `/api/workspaces/[id]/files` | `GET`, `PUT`, `POST`, `DELETE` | Ler/listar, salvar com OCC (`expectedRevision`) / lock token, renomear e remover arquivos |
| `/api/workspaces/[id]/collaborators` | `GET`, `POST`, `DELETE` | Listar, adicionar/atualizar role (`editor`/`viewer`) e remover colaboradores (`owner`) |
| `/api/workspaces/[id]/locks` | `GET`, `POST`, `DELETE` | Consultar, adquirir/renovar e liberar locks explícitos de arquivo |
| `/api/workspaces/[id]/presence` | `GET`, `POST` | Consultar presença ativa e enviar heartbeats |
| `/api/workspaces/[id]/snapshots` | `GET`, `POST` | Listar e criar snapshots do workspace |
| `/api/workspaces/[id]/snapshots/[snapshotId]/restore` | `POST` | Restaurar snapshot |
| `/api/workspaces/[id]/audit` | `GET` | Consultar log append-only JSONL e diagnósticos (`owner`) |

---

## 6. Controle de Versão Git — `/api/git`

Documentado integralmente em [docs/git/api.md](git/api.md).
