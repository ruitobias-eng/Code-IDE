# Documentação Oficial — CODE IDE

> 🌐 **Idioma / Language:** [English](en/README.md) · **Português (BR)** · [Español](es/README.md)

Bem-vindo à documentação oficial do **CODE IDE**, um ambiente de desenvolvimento integrado (IDE) aberto e gratuito no navegador, projetado para facilitar o aprendizado de programação, prototipagem rápida, aulas em laboratório e colaboração em projetos reais.

---

## Para quem é esta documentação?

- **Estudantes e iniciantes:** Quer começar a programar sem precisar instalar compiladores pesados? Acesse o [Guia do Estudante](student-guide.md).
- **Professores, monitores e bootcamps:** Quer usar o CODE IDE em aulas, listas de exercícios e projetos em grupo? Veja o [Guia para Professores e Mentores](educator-guide.md).
- **Desenvolvedores e contribuidores:** Quer entender como o editor, o sistema de arquivos, o runtime e as APIs funcionam por baixo dos panos? Leia a [Arquitetura Técnica](architecture.md), a [Referência de APIs](api-reference.md) e o [Guia de Contribuição](../CONTRIBUTING.pt-BR.md).

---

## Índice Geral

| Documento | Público-alvo | Conteúdo principal |
| --- | --- | --- |
| [Guia do Estudante](student-guide.md) | Estudantes | Primeiro acesso, Monaco Editor, execução em 20+ linguagens, WebContainers, Terminal, Preview, Git, Compartilhamento e IA responsável |
| [Guia para Professores e Mentores](educator-guide.md) | Docentes / Turmas | Links de exercícios (`/?share=...`), Cloud Workspaces, papéis (`owner`/`editor`/`viewer`), quotas, hospedagem e limitações conhecidas |
| [Arquitetura do Projeto](architecture.md) | Contribuidores | Docking modular, 9 stores Zustand, 7 camadas de `services/`, headers COOP/COEP, PWA e suíte de testes |
| [Referência de APIs](api-reference.md) | Contribuidores / Integradores | Rotas reais em `/api/execute`, `/api/share`, `/api/auth/register`, `/api/ai/*` e `/api/workspaces/*` |
| [Documentação do Módulo Git](git/overview.md) | Todos | Arquitetura end-to-end de controle de versão, RBAC, operações suportadas vs. planejadas e catálogo de erros |
| [Guia de Contribuição](../CONTRIBUTING.pt-BR.md) | Contribuidores | Setup local, scripts (`lint`, `test`, `build`, `test:e2e`) e boas práticas de PR |
| [Licença MIT](../LICENSE) | Todos | Termos de uso livre para estudo, ensino, modificação e distribuição |

---

## Documentação Específica do Módulo Git

A documentação auditada do módulo Git encontra-se organizada em `docs/git/`:

- [Visão Geral e Arquitetura Git](git/overview.md)
- [Matriz de Operações Git](git/operations.md)
- [Autenticação, RBAC e Segurança Git](git/auth.md)
- [Catálogo de Erros Git](git/errors.md)
- [Contratos da API `/api/git`](git/api.md)
