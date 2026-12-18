# Official Documentation — CODE IDE

> 🌐 **Language / Idioma:** **English** · [Português (BR)](../README.md) · [Español](../es/README.md)

Welcome to the official documentation for **CODE IDE**, a free, open-source browser-based Integrated Development Environment designed for learning programming, rapid prototyping, classroom labs, and team collaboration.

---

## Who Is This Documentation For?

- **Students & Beginners:** Want to start coding right away without installing heavy compilers? Open the [Student Guide](student-guide.md).
- **Educators, TAs & Bootcamps:** Want to use CODE IDE for labs, exercises, or student projects? See the [Educator & Mentor Guide](educator-guide.md).
- **Developers & Contributors:** Want to understand how the editor, filesystem, runtime, and APIs work under the hood? Read [Project Architecture](architecture.md), [API Reference](api-reference.md), and [Contributing](../../CONTRIBUTING.md).

---

## Documentation Index

| Document | Audience | Key Topics |
| --- | --- | --- |
| [Student Guide](student-guide.md) | Students | First launch, Monaco Editor, 20+ languages, WebContainers, Terminal, Preview, Git, Sharing, and responsible AI use |
| [Educator & Mentor Guide](educator-guide.md) | Teachers / Labs | Exercise share links (`/?share=...`), Cloud Workspaces, RBAC (`owner`/`editor`/`viewer`), quotas, self-hosting, and caveats |
| [Project Architecture](architecture.md) | Contributors | Modular docking, 9 Zustand stores, 7 `services/` layers, COOP/COEP headers, PWA, and test suites |
| [API Reference](api-reference.md) | Contributors / Integrators | Live REST routes in `/api/execute`, `/api/share`, `/api/auth/register`, `/api/ai/*`, and `/api/workspaces/*` |
| [Git Module Documentation](git/overview.md) | Everyone | Audited end-to-end Git architecture, RBAC, implemented vs. planned operations, and error catalog |
| [Contributing Guide](../../CONTRIBUTING.md) | Contributors | Local setup, scripts (`lint`, `test`, `build`, `test:e2e`), and PR guidelines |
| [MIT License](../../LICENSE) | Everyone | Free-to-use terms for learning, teaching, modification, and distribution |

---

## Git Module Guides

The audited documentation for the server-side Git module is organized under `docs/en/git/`:

- [Git Overview & Architecture](git/overview.md)
- [Git Operations Matrix](git/operations.md)
- [Git Authentication, RBAC & Security](git/auth.md)
- [Git Error Catalog](git/errors.md)
- [`/api/git` REST Contract](git/api.md)
