# CODE IDE

![Next.js](https://img.shields.io/badge/Next.js-15.4-000000?style=flat-square&logo=next.js)
![React](https://img.shields.io/badge/React-19.2-149ECA?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.1-06B6D4?style=flat-square&logo=tailwindcss)
![Monaco Editor](https://img.shields.io/badge/Monaco_Editor-Integrated-007ACC?style=flat-square)
![WebContainers](https://img.shields.io/badge/WebContainers-Integrated-1389FD?style=flat-square)
![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=flat-square)

> 🌐 **Idioma / Language:** [English](README.md) · **Português (BR)** · [Español](README.es.md)

**CODE IDE** é um Ambiente de Desenvolvimento Integrado (IDE) open-source baseado em navegador, construído com Next.js, Monaco Editor, WebContainers e assistência de IA. Projetado para velocidade, modularidade e acessibilidade, traz uma experiência de programação de nível desktop diretamente para o navegador — instalável como **Progressive Web App (PWA)**.

![CODE IDE Workspace](public/assets/code-ide-preview.jpg)

---

## Principais Recursos

### Workspace Modular e Sistema de Docking
- **Layout Completo de IDE:** Menu Bar, Activity Bar, Barras Laterais Primária e Secundária, Área de Editor, Painel Inferior e Status Bar.
- **Docking Drag & Drop (`Move To`):** Mova qualquer módulo entre barras laterais e painel inferior sem perder estado.
- **Temas:** `Dark Modern`, `Light Modern` e `High Contrast`.

### Monaco Editor e Execução Multi-Linguagem
- **Motor do VS Code (`@monaco-editor/react`):** Destaque de sintaxe, IntelliSense, minimapa, visualização dividida (*Split View*), breadcrumbs e **Inline Diff (`Keep` / `Undo`)**.
- **Runtime no Navegador (WebContainers):** Execute projetos Node.js, JavaScript e TypeScript diretamente no navegador com `@xterm/xterm` e preview de portas ao vivo.
- **Compilador Remoto Multi-Linguagem (`/api/execute`):** Execute **20+ linguagens** (Python, C, C++, Java, C#, Rust, Go, Ruby, Swift, Kotlin, Dart, Perl, Scala, Julia, PHP, Bash, SQL, Verilog, etc.) via Piston API diretamente pela barra do editor.
- **Live Preview:** Preview responsivo em `iframe` para HTML/CSS/JS e servidores WebContainer.

### Assistente de IA e Prompt Studio
- **IA Multi-Modelo:** Integração server-side com **Google Gemini** (`@google/genai`), além de conectores locais para **Ollama** e **LM Studio**.
- **Tool Calling Agêntico (`/api/ai/agent`):** Leitura de arquivos consciente de contexto, busca no workspace, validação JSON e propostas de Inline Diff com controle granular de permissões.
- **Prompt Engineering Studio:** Biblioteca versionada de prompts, playground e exportação para `Markdown`, `JSON`, `TypeScript` ou `cURL`.

### Compartilhamento de Links e Segurança
- **Compartilhamento Instantâneo (`/api/share`):** Gere links compartilháveis para qualquer snippet usando Upstash Redis (com fallback em memória para desenvolvimento local).
- **Autenticação e Rate Limiting (`/api/auth/register`):** Assinatura JWT, checagem de vazamento de senhas via Have I Been Pwned e rate limiting por janela deslizante.

### Cloud Workspaces e Colaboração (`/api/workspaces`)
- **Workspace Engine Multi-Tenant (`services/workspace/`):** Provisionamento server-side, gestão de ciclo de vida, RBAC (`owner` = administrar/renomear/excluir/restaurar/colaboradores/auditoria; `editor` = edição de arquivos/locks/snapshots; `viewer` = somente leitura), quotas de armazenamento/arquivos/snapshots, exclusão em duas etapas idempotente com preservação de auditoria via tombstone e log JSONL append-only.
- **Contrato Independente de Storage (`IWorkspaceStorageProvider`):** Contratos de `read`, `write`, `rename`, `delete`, `list`, `stat`, `calculateUsage` e versionamento de snapshots. Inclui `LocalFileSystemStorageProvider` (mutex assíncrono em processo, escrita atômica + `renameSync` e confinamento pós-`realpathSync` contra symlink/traversal sob `WORKSPACES_ROOT`).
- **Concorrência e Colaboração:** Optimistic Concurrency Control baseado em SHA-256 (`expectedRevision`), locks explícitos com TTL (`/api/workspaces/[id]/locks`) e presença por heartbeat (`/api/workspaces/[id]/presence`).
- **Documentação do Motor Git:** Consulte [docs/git/overview.md](docs/git/overview.md) para arquitetura auditada, operações implementadas, contratos `/api/git`, autenticação/RBAC e catálogo de erros.

---

## Estrutura do Projeto

![CODE IDE Project Structure](public/assets/project-structure.jpg)

---

## Documentação (Estudantes, Professores e Contribuidores)

O CODE IDE é gratuito e open-source para estudantes, professores, grupos de estudo e autodidatas:

- **[Índice da Documentação](docs/README.md):** Central completa de guias e referências técnicas.
- **[Guia do Estudante](docs/student-guide.md):** Programação sem instalação no navegador, Monaco Editor, 20+ linguagens, WebContainers, compartilhamento (`/?share=...`), Git básico e aprendizado responsável com IA.
- **[Guia para Professores e Mentores](docs/educator-guide.md):** Fluxos de sala de aula, distribuição de exercícios, RBAC/quotas em Cloud Workspaces, requisitos de hospedagem e limitações operacionais.
- **[Arquitetura do Projeto](docs/architecture.md):** Sistema de docking, 9 stores Zustand, serviços de domínio, headers COOP/COEP, PWA e suítes de testes.
- **[Referência de APIs](docs/api-reference.md):** Endpoints REST em `/api/execute`, `/api/share`, `/api/auth/register`, `/api/ai/*` e `/api/workspaces/*`.
- **[Documentação do Módulo Git](docs/git/overview.md):** Arquitetura Git auditada, matriz de operações, RBAC/segurança, erros e contratos `/api/git`.

---

## Início Rápido

### 1. Clonar e Instalar
```bash
git clone https://github.com/ruitobias-eng/Code-IDE.git
cd Code-IDE
npm install
```

### 2. Configurar Variáveis de Ambiente
Copie `.env.example` para `.env.local` e preencha apenas o que precisar (somente `GEMINI_API_KEY` é necessária para recursos de IA no servidor; execução remota e compartilhamento local funcionam imediatamente):
```bash
cp .env.example .env.local
```

### 3. Executar Localmente
```bash
npm run dev
```
Acesse [http://localhost:3000](http://localhost:3000) no navegador.

### 4. Executar Testes
```bash
npm test          # Testes unitários e de integração (Vitest)
npm run test:e2e  # Testes ponta a ponta (Playwright)
```

---

## Contribuição

Contribuições são muito bem-vindas — inclusive primeiros Pull Requests de estudantes! Veja [CONTRIBUTING.pt-BR.md](CONTRIBUTING.pt-BR.md) para detalhes de ambiente e boas práticas:

1. Faça um fork do repositório e crie uma branch (`git checkout -b feat/sua-melhoria`).
2. Faça commits com mensagens claras.
3. Execute `npm test`, `npm run lint` e `npm run build` para garantir que tudo passa.
4. Abra um Pull Request descrevendo suas alterações.

---

## Licença

Este projeto é open-source e gratuito para estudantes, educadores e desenvolvedores sob a [Licença MIT](LICENSE).
