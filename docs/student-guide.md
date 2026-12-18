# Guia do Estudante — CODE IDE

> 🌐 **Idioma / Language:** [English](en/student-guide.md) · **Português (BR)** · [Español](es/student-guide.md)

O **CODE IDE** permite aprender programação, testar algoritmos e desenvolver projetos web diretamente no navegador, gratuitamente e sob a [Licença MIT](../LICENSE).

---

## 1. Começando em Segundos

Ao abrir o CODE IDE pela primeira vez:

1. Um projeto inicial (`code-ide-starter`, baseado em TypeScript + React + Vite) é carregado automaticamente e salvo no seu navegador via **IndexedDB**.
2. Você não precisa criar conta para editar arquivos locais, executar algoritmos ou testar páginas web.
3. Se quiser trabalhar offline ou ter um atalho na área de trabalho, você pode instalar o aplicativo como **PWA** (Progressive Web App) pelo ícone de instalação do navegador.

### Abrindo pastas do seu computador
Além do projeto virtual no navegador, você pode usar a integração com o sistema de arquivos local (`services/filesystem/local-fs.ts`) em navegadores compatíveis para abrir e editar pastas diretamente da sua máquina.

---

## 2. Conhecendo a Interface

A interface segue o padrão de IDEs profissionais com painéis acopláveis (*docking*):

- **Barra de Menu e Atividades (Activity Bar):** Alterna rapidamente entre Explorador, Busca, Controle de Código-Fonte (Git), Depurador, Extensões, Assistente de IA, Engenharia de Prompts, Gerenciador de Projetos, Modelos e Configurações.
- **Editor Principal (Monaco Editor):** Mesmo motor do VS Code, com destaque de sintaxe, IntelliSense, minimapa, visualização dividida (*Split View*), breadcrumbs e **Inline Diff (`Keep` / `Undo`)** para revisar alterações sugeridas.
- **Painel Inferior:** Agrupa **Problems**, **Output**, **Debug Console**, **Terminal** (`@xterm/xterm`) e **Ports**.
- **Temas Disponíveis:** `Dark Modern`, `Light Modern` e `High Contrast` (útil para acessibilidade e leitura em projetores).
- **Docking Flexível (`Move To`):** Você pode mover painéis entre a barra lateral esquerda, direita e o painel inferior sem perder o estado aberto.

---

## 3. Executando Código em 20+ Linguagens

Você tem duas formas principais de executar código no CODE IDE:

### A) Execução Remota Multi-Linguagem (`/api/execute`)
Ideal para exercícios de lógica, estruturas de dados, programação competitiva e listas de faculdade sem precisar instalar compiladores locais. O editor identifica a extensão do arquivo automaticamente (`lib/languages.ts`) e envia para execução via **Piston API** (`POST /api/execute`), suportando entrada padrão (`stdin`):

- **C / C++:** C (`GCC 10.2.0`, `.c`), C++ (`G++ 10.2.0`, `.cpp`)
- **Python / Scripts:** Python 3 (`3.10.0`, `.py`), Bash (`5.2.0`, `.sh`), Perl (`5.36.0`, `.pl`), Ruby (`3.0.1`, `.rb`), PHP (`8.2.3`, `.php`)
- **Web / Tipadas:** JavaScript Node (`18.15.0`, `.js`), TypeScript (`5.0.3`, `.ts`)
- **JVM / .NET / Mobile:** Java (`15.0.2`, `.java`), C# (`6.12.0`, `.cs`), Kotlin (`1.8.20`, `.kt`), Scala (`3.2.2`, `.scala`), Swift (`5.3.3`, `.swift`), Dart (`2.19.6`, `.dart`)
- **Sistemas & Ciência de Dados:** Rust (`1.68.2`, `.rs`), Go (`1.16.2`, `.go`), Julia (`1.8.5`, `.jl`)
- **Banco de Dados & Hardware:** SQLite3 (`3.36.0`, `.sql`), Verilog (`11.0.0`, `.v`)

### B) Runtime Node.js no Navegador (WebContainers)
Para projetos JavaScript/TypeScript/React com `package.json`:

- O CODE IDE executa um ambiente Node.js dentro do próprio navegador usando **WebContainers** (`@webcontainer/api`) integrado ao **Terminal** (`@xterm/xterm`).
- Quando um servidor local sobe (ex.: `npm run dev` com Vite), o painel **Ports** e o **Live Preview** exibem a aplicação rodando em tempo real.
- **Requisito do navegador:** WebContainers dependem de isolamento cross-origin (`Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: credentialless`, já configurados em `next.config.ts`). Use navegadores modernos baseados em Chromium ou Firefox atualizados.

---

## 4. Salvando e Compartilhando Código (`/?share=...`)

Precisa mostrar um código para um colega, monitor ou professor?

1. Gere um link de compartilhamento pela interface (usa `POST /api/share`).
2. O sistema cria um identificador curto de 8 caracteres e gera uma URL no formato `/?share=<id>`.
3. Qualquer pessoa com o link consegue abrir o trecho no CODE IDE.
4. **Atenção ao prazo:** Links compartilhados expiram automaticamente após **7 dias**. Se o servidor não estiver configurado com Upstash Redis, os links ficam apenas na memória do servidor e são perdidos caso o servidor reinicie.

---

## 5. Aprendendo Git com Segurança

O painel **Source Control** permite praticar conceitos reais de controle de versão quando conectado a um workspace com repositório Git:

- Visualizar alterações (`status`), diferenças (`diff` staged e unstaged) e histórico (`log`).
- Preparar arquivos (`stage` / `stageAll`), desfazer preparação (`unstage` / `unstageAll`) e registrar versões (`commit`).
- Criar e alternar entre branches (`createBranch`, `checkout`).

> **Importante:** Operações remotas como `push`, `pull`, `fetch`, `stash`, `merge` e `rebase` estão documentadas como **Planejado / Não implementado** na versão atual do módulo servidor. Além disso, em projetos apenas locais (sem workspace cloud conectado), as ações da store local simulam flags na `IndexedDB` e não executam comandos Git reais. Leia todos os detalhes em [docs/git/overview.md](git/overview.md).

---

## 6. Usando o Assistente de IA para Aprender Melhor

O CODE IDE oferece suporte a modelos **Google Gemini** (`@google/genai` via servidor) e conectores locais (**Ollama** e **LM Studio** configuráveis no cliente).

Dicas para aprender sem prejudicar sua evolução:

- **Modo `ASK`:** Use para pedir explicações linha a linha, entender mensagens de erro do compilador, comparar complexidade de algoritmos ou revisar conceitos.
- **Modo `AGENT`:** O agente possui ferramentas controladas por permissões (`readFile`, `searchWorkspace`, `validateJson` e `proposeDiff`). Toda alteração proposta abre um **Inline Diff (`Keep` / `Undo`)** — leia a mudança antes de clicar em **Keep**.
- **Prompt Engineering Studio:** Experimente estruturar prompts, versionar rascunhos e exportar exemplos para `Markdown`, `JSON`, `TypeScript` ou `cURL`.

---

## 7. Próximos Passos

- Quer entender a estrutura interna do projeto? Veja a [Arquitetura](architecture.md).
- Quer ajudar a melhorar o CODE IDE? Veja o [Guia de Contribuição](../CONTRIBUTING.md).
