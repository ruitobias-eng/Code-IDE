# Guia para Professores e Mentores — CODE IDE

> 🌐 **Idioma / Language:** [English](en/educator-guide.md) · **Português (BR)** · [Español](es/educator-guide.md)

Este guia orienta docentes, tutores de bootcamps, monitores e coordenadores de laboratório sobre como utilizar o **CODE IDE** com turmas e grupos de estudo de forma gratuita e transparente.

---

## 1. Cenários de Uso em Sala de Aula

### A) Laboratórios sem instalação (Zero Setup)
Em laboratórios onde os alunos não têm permissão administrativa para instalar compiladores (GCC, JDK, Python, Rust, Node.js):

- **Algoritmos e Estruturas de Dados (C, C++, Python, Java, Go, Rust, SQLite3):** Os alunos escrevem o código no Monaco Editor e executam diretamente via `/api/execute` (Piston API).
- **Desenvolvimento Web (HTML/CSS/JS, React, TypeScript):** Os alunos editam arquivos locais persistidos em `IndexedDB` e visualizam o resultado no **Live Preview** ou no runtime **WebContainers**.

### B) Distribuição de Exercícios via Link (`/api/share`)
1. Prepare o código-base de um exercício no editor.
2. Gere um link compartilhável (`/?share=<id>`).
3. Envie o link para a turma no LMS, chat da disciplina ou quadro.

> **Limitação importante:** Os snippets compartilhados têm validade padrão de **7 dias**. Para persistência entre reinícios do servidor em produção, configure `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN`. Sem Upstash Redis, o fallback armazena os snippets apenas em memória (`Map`).

### C) Projetos em Equipe com Cloud Workspaces (`/api/workspaces`)
Para projetos em grupo com controle de acesso no backend, o módulo de **Cloud Workspaces** (`services/workspace/`) oferece:

- **Papéis de Acesso (RBAC):**
  - `owner`: administração completa, renomear, arquivar, excluir/restaurar, gerenciar colaboradores e ler logs de auditoria.
  - `editor`: criar/editar/renomear/excluir arquivos, adquirir locks e criar snapshots.
  - `viewer`: acesso somente leitura (ideal para correção, revisão por pares ou observação).
- **Snapshots e Auditoria:**
  - Criação e restauração de snapshots (`/api/workspaces/[id]/snapshots`).
  - Trilha de auditoria append-only em JSONL (`/api/workspaces/[id]/audit`), legível pelo `owner` mesmo após exclusão do workspace (protegida por tombstone anti-ressurreição).
- **Segurança contra sobrescrita acidental:**
  - Optimistic Concurrency Control (`expectedRevision` baseado em SHA-256 retornando `409 Conflict`).
  - Locks explícitos com TTL (`/api/workspaces/[id]/locks`, retornando `423 Locked`).
  - Presença via heartbeat (`/api/workspaces/[id]/presence`).

---

## 2. Quotas Padrão de Cloud Workspaces

Definidas em `services/workspace/WorkspaceTypes.ts` e `WorkspaceManager.ts`:

- **Armazenamento do workspace:** `50 MB` (`52_428_800` bytes)
- **Quantidade máxima de arquivos:** `500` arquivos
- **Tamanho máximo por arquivo:** `5 MB` (`5_242_880` bytes)
- **Snapshots por workspace:** até `20` snapshots / `100 MB` (`104_857_600` bytes)

---

## 3. Requisitos para Hospedagem Institucional (Self-Hosting)

Se a sua escola, universidade ou projeto de extensão for hospedar uma instância própria do CODE IDE:

### Variáveis de Ambiente Principais (`.env.example`)
- `APP_URL`: URL pública da instância (usada na geração de links de compartilhamento).
- `JWT_SECRET`: Segredo para assinatura e verificação de tokens JWT (`/api/auth/register`, `/api/workspaces/*`, `/api/git`).
- `WORKSPACES_ROOT`: Diretório persistente no servidor onde os Cloud Workspaces são gravados pelo `LocalFileSystemStorageProvider`.
- `GEMINI_API_KEY`: Chave opcional de servidor para habilitar `/api/ai/chat` e `/api/ai/agent` (se não configurada, o servidor retorna `500` nessas rotas, enquanto o restante da IDE continua funcionando normalmente; alunos também podem usar modelos locais como Ollama/LM Studio se configurados localmente).
- `PISTON_API_URL`: Opcional — padrão `https://emkc.org/api/v2/piston`. Instituições com grande volume simultâneo podem apontar para uma instância própria do Piston para evitar limites públicos.
- `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN`: Opcionais — recomendados se a turma depender de links `/api/share` persistentes.

### Limitações Operacionais Conhecidas (Transparência)
1. **Disco persistente vs. Serverless:** O `LocalFileSystemStorageProvider` exige volume persistente em uma única instância Node.js (como VM, container com volume montado ou servidor dedicado). Em ambientes serverless efêmeros sem disco compartilhado, os arquivos de Cloud Workspaces não persistem entre reinicializações.
2. **Concorrência em processo único:** O mutex de escrita, os locks de arquivo em memória (`Map`), a presença em memória (`Map`) e o rate limit em memória (`lib/rate-limit.ts`) operam **por instância Node.js**. Não há edição simultânea caractere a caractere via CRDT/WebSockets implementada nesta fase.
3. **Execução remota e disponibilidade:** A compilação remota sem instância própria depende do serviço externo configurado em `PISTON_API_URL`.
4. **Registro de usuários (`/api/auth/register`):** Realiza checagem de vazamento de senha via Have I Been Pwned (`isPasswordPwned`) e exige senha mínima de 8 caracteres, emitindo JWT sem persistência de banco de usuários integrada por padrão.

---

## 4. Licença de Uso Educacional

Todo o código do CODE IDE está licenciado sob a [Licença MIT](../LICENSE), permitindo uso gratuito em escolas, universidades, cursos livres, projetos sociais e pesquisa acadêmica.
