# Student Guide — CODE IDE

> 🌐 **Language / Idioma:** **English** · [Português (BR)](../student-guide.md) · [Español](../es/student-guide.md)

**CODE IDE** lets you learn programming, test algorithms, and build web projects directly in your browser — completely free under the [MIT License](../../LICENSE).

---

## 1. Getting Started in Seconds

When you open CODE IDE for the first time:

1. A starter workspace (`code-ide-starter`, powered by TypeScript + React + Vite) loads automatically and persists locally in your browser using **IndexedDB**.
2. You do not need an account to edit local files, run algorithms, or test web pages.
3. For offline convenience or a desktop shortcut, you can install the app as a **PWA** (Progressive Web App) from your browser's install icon.

### Opening Local Folders on Your Computer
In addition to the browser-virtual project, supported browsers can open and edit local folders from disk via `services/filesystem/local-fs.ts`.

---

## 2. Exploring the Interface

The workspace follows a professional IDE layout with dockable panels:

- **Menu Bar & Activity Bar:** Switch quickly between Explorer, Search, Source Control (Git), Debugger, Extensions, AI Assistant, Prompt Engineering, Project Manager, Model Manager, and Settings.
- **Main Editor (Monaco Editor):** Powered by the same core editor as VS Code, featuring syntax highlighting, IntelliSense, minimap, Split View, breadcrumbs, and **Inline Diff (`Keep` / `Undo`)** to review edits.
- **Bottom Panel:** Groups **Problems**, **Output**, **Debug Console**, **Terminal** (`@xterm/xterm`), and **Ports**.
- **Themes:** `Dark Modern`, `Light Modern`, and `High Contrast` (helpful for accessibility and classroom projectors).
- **Flexible Docking (`Move To`):** Move any module between the left sidebar, right sidebar, and bottom panel without losing state.

---

## 3. Running Code in 20+ Languages

You have two primary ways to execute code in CODE IDE:

### A) Remote Multi-Language Execution (`/api/execute`)
Ideal for algorithms, data structures, competitive programming, and coursework without installing local compilers. The editor detects the file extension (`lib/languages.ts`) and runs code via the **Piston API** (`POST /api/execute`) with optional `stdin`:

- **C / C++:** C (`GCC 10.2.0`, `.c`), C++ (`G++ 10.2.0`, `.cpp`)
- **Python & Scripting:** Python 3 (`3.10.0`, `.py`), Bash (`5.2.0`, `.sh`), Perl (`5.36.0`, `.pl`), Ruby (`3.0.1`, `.rb`), PHP (`8.2.3`, `.php`)
- **Web & Typed:** JavaScript Node (`18.15.0`, `.js`), TypeScript (`5.0.3`, `.ts`)
- **JVM / .NET / Mobile:** Java (`15.0.2`, `.java`), C# (`6.12.0`, `.cs`), Kotlin (`1.8.20`, `.kt`), Scala (`3.2.2`, `.scala`), Swift (`5.3.3`, `.swift`), Dart (`2.19.6`, `.dart`)
- **Systems & Scientific:** Rust (`1.68.2`, `.rs`), Go (`1.16.2`, `.go`), Julia (`1.8.5`, `.jl`)
- **Databases & Hardware:** SQLite3 (`3.36.0`, `.sql`), Verilog (`11.0.0`, `.v`)

### B) In-Browser Node.js Runtime (WebContainers)
For JavaScript/TypeScript/React projects containing a `package.json`:

- CODE IDE boots an in-browser Node.js runtime using **WebContainers** (`@webcontainer/api`) wired into **Terminal** (`@xterm/xterm`).
- When a dev server starts (e.g. `npm run dev` with Vite), **Ports** and **Live Preview** display your app live.
- **Browser Requirement:** WebContainers require cross-origin isolation (`Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless`, already configured in `next.config.ts`). Use a modern Chromium or Firefox browser.

---

## 4. Saving and Sharing Code (`/?share=...`)

Need to share code with a classmate, TA, or instructor?

1. Generate a share link from the editor toolbar (`POST /api/share`).
2. The server generates an 8-character ID and a URL like `/?share=<id>`.
3. Anyone with that URL can load the snippet inside CODE IDE.
4. **Expiration Notice:** Shared snippets expire automatically after **7 days**. Unless Upstash Redis is configured on the server, snippets live in server memory and clear on restart.

---

## 5. Learning Git Safely

The **Source Control** panel lets you practice real Git workflows when connected to a workspace repository:

- Inspect changes (`status`), diffs (`diff` staged/unstaged), and commit history (`log`).
- Stage (`stage` / `stageAll`), unstage (`unstage` / `unstageAll`), and create commits (`commit`).
- Create and switch branches (`createBranch`, `checkout`).

> **Note:** Remote operations (`push`, `pull`, `fetch`) as well as `stash`, `merge`, and `rebase` are currently **`Planned / Not Implemented`** in the server Git module. Furthermore, in local-only virtual IndexedDB projects without a connected workspace, `filesystem.store.ts` only toggles UI status flags and does not run real Git commands. See [Git Overview](git/overview.md) for full details.

---

## 6. Using the AI Assistant Responsibly

CODE IDE supports server-side **Google Gemini** (`@google/genai`) as well as client-side local connectors (**Ollama** and **LM Studio**).

Study tips:

- **`ASK` Mode:** Ask for line-by-line explanations, compiler error breakdowns, complexity analysis, or concept comparisons.
- **`AGENT` Mode:** Uses permission-gated tools (`readFile`, `searchWorkspace`, `validateJson`, `proposeDiff`). Proposed edits always open an **Inline Diff (`Keep` / `Undo`)** so you can inspect every change before accepting.
- **Prompt Engineering Studio:** Draft structured prompts, track versions, and export to `Markdown`, `JSON`, `TypeScript`, or `cURL`.

---

## 7. Next Steps

- Curious how the IDE works internally? Read [Project Architecture](architecture.md).
- Want to make your first open-source contribution? Check [Contributing](../../CONTRIBUTING.md).
