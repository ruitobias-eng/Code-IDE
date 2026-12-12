# CODE IDE

![Next.js](https://img.shields.io/badge/Next.js-15.4-000000?style=flat-square&logo=next.js)
![React](https://img.shields.io/badge/React-19.2-149ECA?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.1-06B6D4?style=flat-square&logo=tailwindcss)
![Monaco Editor](https://img.shields.io/badge/Monaco_Editor-Integrated-007ACC?style=flat-square)
![WebContainers](https://img.shields.io/badge/WebContainers-Integrated-1389FD?style=flat-square)
![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=flat-square)

**CODE IDE** is an open-source, browser-based Integrated Development Environment (IDE) built with Next.js, Monaco Editor, WebContainers, and AI assistance. Designed for speed, modularity, and accessibility, it brings a desktop-class coding experience directly to the browser — installable as a **Progressive Web App (PWA)**.

##![CODE IDE Workspace](public/assets/code-ide-preview.jpg)

---

## Key Features

### Modular Workspace & Docking System
- **Full IDE Layout:** Menu Bar, Activity Bar, Primary & Secondary Side Bars, Editor Area, Bottom Panel, and Status Bar.
- **Drag & Drop Docking (`Move To`):** Move any module between sidebars and the bottom panel without losing state.
- **Themes:** `Dark Modern`, `Light Modern`, and `High Contrast`.

### Monaco Editor & Multi-Language Execution
- **VS Code Engine (`@monaco-editor/react`):** Syntax highlighting, IntelliSense, minimap, split view, breadcrumbs, and **Inline Diff (`Keep` / `Undo`)**.
- **In-Browser Runtime (WebContainers):** Run Node.js, JavaScript, and TypeScript projects directly in the browser with `@xterm/xterm` and live port preview.
- **Remote Multi-Language Compiler (`/api/execute`):** Execute **20+ languages** (Python, C, C++, Java, C#, Rust, Go, Ruby, Swift, Kotlin, Dart, Perl, Scala, Julia, PHP, Bash, SQL, Verilog, etc.) via Piston API directly from the editor toolbar.
- **Live Preview:** Responsive `iframe` preview for HTML/CSS/JS and WebContainer dev servers.

### AI Assistant & Prompt Studio
- **Multi-Model AI:** Server-side integration with **Google Gemini** (`@google/genai`) plus local connectors for **Ollama** and **LM Studio**.
- **Agentic Tool Calling (`/api/ai/agent`):** Context-aware file reading, workspace search, JSON validation, and inline diff proposals with granular permission controls.
- **Prompt Engineering Studio:** Versioned prompt library, playground, and export to `Markdown`, `JSON`, `TypeScript`, or `cURL`.

### Link Sharing & Security
- **Instant Code Sharing (`/api/share`):** Generate shareable links for any snippet using Upstash Redis (with in-memory fallback for local development).
- **Authentication & Rate Limiting (`/api/auth/register`):** JWT signing, Have I Been Pwned password breach checks, and sliding-window rate limiting.

---

## Quick Start

### 1. Clone & Install
```bash
git clone https://github.com/your-org/code-ide.git
cd code-ide
npm install
```

### 2. Configure Environment
Copy `.env.example` to `.env.local` and fill in the keys you need (only `GEMINI_API_KEY` is required for AI features; remote execution and local sharing work out of the box):
```bash
cp .env.example .env.local
```

### 3. Run Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Run Tests
```bash
npm test          # Unit tests (Vitest)
npm run test:e2e  # End-to-end tests (Playwright)
```

---

## Contributing

Contributions are welcome! Whether it's fixing a bug, adding a new language runtime, improving accessibility, or refining the UI:

1. Fork the repository and create a feature branch (`git checkout -b feat/amazing-feature`).
2. Commit your changes with clear messages.
3. Run `npm test` and `npm run lint` to ensure everything passes.
4. Open a Pull Request describing your changes.

---

## License

This project is open-source and available under the [MIT License](LICENSE).
