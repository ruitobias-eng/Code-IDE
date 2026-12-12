# CODE IDE

![Next.js](https://img.shields.io/badge/Next.js-15.4-000000?style=flat-square&logo=next.js)
![React](https://img.shields.io/badge/React-19.2-149ECA?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.1-06B6D4?style=flat-square&logo=tailwindcss)
![Monaco Editor](https://img.shields.io/badge/Monaco_Editor-Integrated-007ACC?style=flat-square)
![WebContainers](https://img.shields.io/badge/WebContainers-Integrated-1389FD?style=flat-square)
![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=flat-square)

**CODE IDE** é um ambiente de desenvolvimento integrado (IDE) modular executado no navegador e instalável como **Progressive Web App (PWA)**, inspirado na experiência desktop do Visual Studio Code (tema *Dark Modern*), com sistema de docking dinâmico, editor Monaco, terminal integrado com WebContainers, persistência real em IndexedDB e inteligência artificial multi-modelo com tool calling integrado como camada assistiva.

![CODE IDE Workspace](public/assets/aistudio/image_e7be05bd.png)

---

## Principais Recursos

### Interface Modular e Docking System
- **Regiões completas da IDE:** Menu Bar (`File · Edit · Selection · View · Go · Run · Terminal · Help`), Activity Bar reordenável, Primary Side Bar, Editor Area, Secondary Side Bar, Bottom Panel e Status Bar fixa.
- **Movimentação real de módulos (`Move To`):** clique com o botão direito em qualquer aba ou cabeçalho de módulo para movê-lo imediatamente entre **Primary Side Bar**, **Secondary Side Bar** e **Bottom Panel**, sem duplicatas e preservando o estado.
- **Redimensionamento e persistência:** divisores interativos para largura das barras laterais e altura do painel inferior, com estado persistido via `zustand/middleware` (`localStorage`) e comando **Reset Layout**.
- **Temas integrados:** `Dark Modern`, `Light Modern` e `High Contrast`.

### Editor Central (Monaco Editor)
- **Edição avançada (`@monaco-editor/react`):** syntax highlighting, IntelliSense, minimap, numeração de linhas, word wrap, auto save e formatação.
- **Gerenciamento de abas e Split View:** arrastar e reordenar abas, fixar (`Pin`), modo somente leitura (`Read-Only`), reabrir aba fechada, breadcrumbs navegáveis e divisão horizontal/vertical.
- **Inline Diff (`Keep` / `Undo`):** alterações sugeridas pela IA são exibidas em comparação lado a lado antes de modificar o arquivo salvo.
- **Live Preview responsivo:** visualização de servidores locais do WebContainer (`server-ready` com seletor de porta) ou fallback isolado em `iframe` (`srcDoc`) para HTML/CSS/JS com presets `Desktop`, `Tablet`, `Mobile` e largura `Custom`.

### Sistema de Arquivos Híbrido e Explorer
- **Virtual File System em IndexedDB (`idb`):** criação, renomeação, duplicação, movimentação por drag-and-drop e exclusão de arquivos e pastas persistidos localmente entre sessões.
- **File System Access API:** suporte à abertura de diretórios reais do computador nos navegadores compatíveis.
- **Outline & Timeline:** extração de símbolos do arquivo ativo (funções, classes, interfaces, types e constantes) com salto direto para a linha e histórico de snapshots salvos com restauração em um clique.

### Terminal Integrado, WebContainers e Diagnósticos
- **Terminal (`@xterm/xterm` + `@xterm/addon-fit`):** múltiplas sessões, abas independentes, split de terminal e shell integrado ao VFS do IndexedDB (`ls`, `cd`, `pwd`, `cat`, `touch`, `mkdir`, `rm`, `open`, `preview`, `git status`, `env`, `clear`).
- **WebContainers Runtime (`@webcontainer/api`):** inicialização sob demanda via **Boot WebContainer** com shell real `jsh`, cabeçalhos `COOP`/`COEP` configurados em `next.config.ts`, sincronização de arquivos salvos (`Ctrl+S` / Diff `Keep`) e detecção automática de portas `server-ready` para o painel `Ports` e `Live Preview`. Em ambientes sem isolamento `crossOriginIsolated` (como iframes sem cabeçalhos do host), informa a limitação sem simular comandos.
- **Painéis operacionais:** `Problems` (navegação direta para o arquivo/linha), `Output` (logs por canal), `Debug Console`, `Ports` e `Source Control` (branch switcher, stage/unstage e commits locais).
- **Search & Replace global:** busca por texto ou expressão regular em todo o workspace com substituição em lote.

### Inteligência Artificial Multi-Modelo e Tool Calling
- **Chat contextualizado:** suporte a menções autorizadas (`@arquivo`, `@project`, `@problems`), estimativa de tokens e custo antes do envio e histórico de etapas operacionais em tempo real.
- **Tool Calling multi-etapas (`/api/ai/agent`):** ferramentas tipadas (`readFile`, `searchWorkspace`, `proposeDiff`, `validateJson`) executadas sob demanda pelo agente, respeitando estritamente as permissões configuradas em `Settings` e aplicando sugestões via **Inline Diff (`Keep` / `Undo`)**.
- **Modos de operação:** `ASK`, `AGENT`, `EDIT`, `PLAN`, `DEBUG`, `REVIEW`, `REFACTOR`, `EXPLAIN`, `GENERATE`, `TEST` e `DOCUMENT`.
- **Provedores Cloud e Locais:** rotas server-side `/api/ai/chat` e `/api/ai/agent` com `@google/genai` (modelos Gemini 4) e conectores diretos para servidores locais (**Ollama** e **LM Studio**) com teste de conectividade no `Model Manager`.
- **Prompt Engineering Studio:** biblioteca de prompts versionados, playground para testes e exportação para `Markdown`, `JSON`, `TypeScript` e `cURL`.
- **Controle de permissões:** granularidade individual para `Read Files`, `Edit Files`, `Delete Files`, `Run Commands`, `Install Packages`, `Access Network` e `Git Operations`.

### Progressive Web App (PWA)
- Manifesto Web App em `app/manifest.ts`, ícones PNG (`192x192`, `512x512`, `maskable`, `apple-touch-icon`), Service Worker (`public/sw.js`) e botão de instalação in-app + indicador Online/Offline na Status Bar.

---

## Stack Tecnológica

| Camada | Tecnologia |
| :--- | :--- |
| Framework | Next.js 15 (App Router), React 19, TypeScript 5 |
| Estilização e Ícones | Tailwind CSS 4, Lucide React |
| Estado Global | Zustand (`persist` para layout, configurações e prompts) |
| Editor de Código | `@monaco-editor/react` |
| Terminal e Runtime | `@xterm/xterm`, `@xterm/addon-fit`, `@webcontainer/api` |
| Persistência Local | IndexedDB (`idb`) + File System Access API |
| Inteligência Artificial | `@google/genai` (server-side com tool calling) + Ollama / LM Studio |
| Testes Automatizados | `vitest` (unitário/stores) + `@playwright/test` (E2E) |

---

## Estrutura de Pastas

```text
├── app/
│   ├── api/ai/
│   │   ├── agent/route.ts         # Endpoint server-side multi-etapas com Function Calling
│   │   └── chat/route.ts          # Endpoint server-side Gemini (@google/genai)
│   ├── globals.css                # Tokens de tema (Dark Modern, Light, High Contrast)
│   ├── layout.tsx                 # RootLayout, fontes e metadados PWA
│   ├── manifest.ts                # Web App Manifest
│   └── page.tsx                   # Ponto de entrada da CODE IDE
├── components/
│   ├── common/FileIcon.tsx        # Ícones por extensão de arquivo
│   ├── layout/                    # MenuBar, ActivityBar, StatusBar, CodeIdeShell
│   └── menus/ContextMenu.tsx      # Menu contextual com submenu Move To
├── core/
│   ├── agent/tools.ts             # Ferramentas tipadas (readFile, searchWorkspace, proposeDiff, validateJson)
│   └── docking/                   # DockRegionHost e ModuleRenderer
├── features/
│   ├── ai-assistant/              # Chat contextual, loop agêntico e Inline Diff
│   ├── debugger/                  # Run & Debug e Debug Console
│   ├── editor/                    # EditorWorkspace (Monaco, abas, split, diff, sync)
│   ├── explorer/                  # Árvore de arquivos, Outline e Timeline
│   ├── extensions/                # Gerenciador modular de extensões
│   ├── model-manager/             # Catálogo Cloud/Local e consumo de tokens
│   ├── output/                    # Logs por canal
│   ├── ports/                     # Gerenciamento de portas e preview
│   ├── preview/                   # LivePreviewPane responsivo (WebContainer + HTML estático)
│   ├── problems/                  # Diagnósticos do workspace
│   ├── project-manager/           # Criação, troca, arquivo e exportação de projetos
│   ├── prompt-engineering/        # Biblioteca e Playground de prompts
│   ├── search/                    # Busca e substituição global
│   ├── settings/                  # Aparência, editor e permissões do agente
│   ├── source-control/            # Branches, stage e commits locais
│   └── terminal/                  # Sessões xterm.js + WebContainer jsh / code-sh
├── hooks/
│   ├── use-mobile.ts
│   └── use-pwa.ts                 # Hooks de instalação PWA e status online/offline
├── services/
│   ├── filesystem/                # File System Access API e seed inicial
│   ├── storage/indexeddb.ts       # Camada IndexedDB (projetos, arquivos, timeline)
│   └── webcontainer/runtime.ts    # Singleton WebContainers, árvore de arquivos e spawn jsh
├── stores/                        # Stores independentes em Zustand
├── tests/                         # Suítes unitárias e de stores (Vitest)
├── e2e/                           # Testes E2E de layout, docking e persistência (Playwright)
├── types/ide.ts                   # Tipagens TypeScript da IDE
├── next.config.ts                 # Headers COOP/COEP (credentialless) e config Next.js
├── vitest.config.ts
├── playwright.config.ts
└── public/                        # Ícones PWA e Service Worker (sw.js)
```

---

## Como Executar Localmente

### 1. Pré-requisitos
- Node.js 20+
- `npm` (ou `bun`)

### 2. Instalação
```bash
git clone <url-do-repositorio>
cd <pasta-do-projeto>
npm install
```

### 3. Variáveis de Ambiente
Crie um arquivo `.env.local` a partir do `.env.example`:

```env
GEMINI_API_KEY="sua-chave-gemini"
APP_URL="http://localhost:3000"
```

> A variável `GEMINI_API_KEY` é utilizada exclusivamente no servidor (`app/api/ai/chat/route.ts` e `app/api/ai/agent/route.ts`) e nunca é exposta ao navegador.

### 4. Executar em Desenvolvimento
```bash
npm run dev
```
Acesse `http://localhost:3000` no navegador.

### 5. Build de Produção, Typecheck e Lint
```bash
npx tsc --noEmit
npm run lint
npm run build
npm run start
```

### 6. Testes Automatizados
```bash
# Testes unitários e de stores (Vitest)
npm test

# Testes End-to-End (Playwright — requer navegador Chromium instalado)
npx playwright install chromium
npm run test:e2e
```

---

## Atalhos Principais

| Atalho | Ação |
| :--- | :--- |
| `Ctrl + S` | Salvar arquivo ativo no IndexedDB (e sincronizar com WebContainer) |
| `Ctrl + P` | Quick Open (Ir para arquivo) |
| `Ctrl + B` | Alternar Primary Side Bar |
| `Ctrl + J` | Alternar Bottom Panel |
| `Ctrl + Enter` | Enviar prompt no AI Assistant |

---

## Limitações Atuais e Próximos Passos

- **Contexto isolado para WebContainers:** `next.config.ts` envia `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: credentialless`. O boot do WebContainer (`npm`/`node`/`jsh`) funciona em janela principal do navegador ou PWA instalada; quando aberta dentro de um iframe sem isolamento no host pai (`crossOriginIsolated === false`), a IDE informa a restrição e opera via `code-sh` sobre o IndexedDB, sem simular execuções.
- **Desenvolvimento Mobile:** a IDE oferece organização de projetos mobile e visualização responsiva em viewport, sem iniciar emuladores nativos (Android Studio / Xcode) diretamente a partir do navegador.
- **Roadmap:** suporte completo a `isomorphic-git` para repositórios remotos (clone/push/pull), inferência local via WebGPU (`WebLLM`) e painel de analytics de produtividade.
