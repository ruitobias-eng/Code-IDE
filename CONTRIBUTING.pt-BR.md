# Como Contribuir com o CODE IDE

> 🌐 **Idioma / Language:** [English](CONTRIBUTING.md) · **Português (BR)** · [Español](CONTRIBUTING.es.md)

Obrigado por ajudar a tornar o **CODE IDE** ainda melhor para estudantes, professores e desenvolvedores! Seja este o seu primeiro Pull Request em open-source ou uma melhoria de arquitetura, este guia explica como o repositório funciona e como testar alterações localmente.

---

## 1. Pré-requisitos

- **Node.js** 20+ (compatível com Next.js 15 e React 19)
- **npm** (ou `bun` — os arquivos `package-lock.json` e `bun.lock` já estão presentes)
- **Git** (opcional para recursos client-side; necessário no servidor ao usar o motor `/api/git`)

---

## 2. Configuração Local

```bash
git clone https://github.com/ruitobias-eng/Code-IDE.git
cd Code-IDE
npm install
cp .env.example .env.local
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000).

> **Dica para estudantes:** Você **não** precisa preencher todas as variáveis de `.env.example` para desenvolver.
> - Monaco Editor, workspace inicial em IndexedDB, WebContainers e execução remota via Piston (`https://emkc.org/api/v2/piston`) funcionam sem chaves extras.
> - Adicione `GEMINI_API_KEY` em `.env.local` se quiser testar `/api/ai/chat` ou `/api/ai/agent`.
> - Adicione `JWT_SECRET` (e opcionalmente `WORKSPACES_ROOT`) ao testar `/api/auth/register`, `/api/workspaces` ou `/api/git`.

---

## 3. Mapa do Repositório

| Diretório | Responsabilidade |
| --- | --- |
| `app/` | Entrada do Next.js App Router (`page.tsx`, `layout.tsx`, `manifest.ts`) e APIs REST (`app/api/*`) |
| `features/` | 16 painéis modulares da IDE (`editor`, `explorer`, `source-control`, `terminal`, `ai-assistant`, `prompt-engineering`, `debugger`, `preview`, `project-manager`, `model-manager`, `problems`, `output`, `ports`, `search`, `settings`, `extensions`) |
| `components/` | Componentes compartilhados (`common/`), estrutura da interface (`layout/`) e menus (`menus/`) |
| `core/` | Motor de docking (`core/docking/`) e ferramentas do agente de IA (`core/agent/`) |
| `stores/` | 9 stores Zustand (`editor`, `filesystem`, `git`, `workspace`, `ai`, `layout`, `prompt`, `settings`, `terminal`) |
| `services/` | Motores de domínio (`workspace`, `git`, `runtime`, `webcontainer`, `debugger`, `filesystem`, `storage`) |
| `lib/` | Utilitários compartilhados (`auth-utils.ts`, `rate-limit.ts`, `languages.ts`, `share-store.ts`, `utils.ts`) |
| `docs/` | Documentação técnica, estudantil, docente, de API e do módulo Git (PT-BR, EN e ES) |
| `tests/` e `e2e/` | Suítes unitárias/segurança/integração (Vitest) e testes ponta a ponta (Playwright) |

---

## 4. Scripts e Verificações de Qualidade

Execute antes de abrir um Pull Request:

```bash
npm run lint      # ESLint em todo o projeto (eslint .)
npm test          # Testes unitários, de segurança e integração (vitest run)
npm run build     # Build de produção e checagem TypeScript (next build)
npm run test:e2e  # Testes de navegador com Playwright (playwright test)
```

---

## 5. Boas Práticas de Pull Request

1. **Crie uma branch focada** a partir da `main` (ex.: `feat/student-template`, `fix/editor-shortcut`, `docs/runtime-guide`).
2. **Mantenha alterações objetivas:** Não refatore módulos sem relação e nunca envie segredos ou arquivos `.env.local`.
3. **Atualize testes e documentação quando o comportamento mudar:** Nunca documente recursos não implementados como existentes.
4. **Valide os checks:** Confirme que `npm run lint`, `npm test` e `npm run build` passam antes de solicitar revisão.

---

## 6. Ideias para Primeiras Contribuições de Estudantes

- Adicionar novos testes unitários em `tests/` ou expandir cenários em `e2e/code-ide.spec.ts`
- Melhorar acessibilidade (`aria-*`, navegação por teclado, refinamentos no tema `High Contrast`)
- Aprimorar guias educacionais em `docs/` (PT-BR, EN ou ES)
- Reportar bugs reproduzíveis com passos claros, comportamento esperado e logs do console
