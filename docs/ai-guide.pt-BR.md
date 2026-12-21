# Guia Rápido: Como Usar a IA no CODE IDE de Graça

🌐 **Português (BR)** · [English](./en/ai-guide.md) · [Español](./es/ai-guide.md)

O **CODE IDE** é um ambiente de desenvolvimento online, livre, gratuito e aberto — feito especialmente para estudantes, professores e desenvolvedores aprenderem e criarem projetos sem burocracia. Assim que você abre o editor no navegador, a Inteligência Artificial integrada já está pronta para uso, sem precisar criar conta nem configurar nada.

---

## Comparativo Rápido

| Modo | Precisa de conta? | Custo | Velocidade / Cota | Ideal para |
| :--- | :---: | :---: | :--- | :--- |
| 🌍 **Modo Comunidade** (padrão) | Não | Gratuito | Cota compartilhada (sujeita a limites em horários de pico) | Dúvidas rápidas, primeiros passos e aulas |
| 🔑 **Sua Própria Chave (BYOK)** | Sim (gratuita) | Gratuito | Sem filas compartilhadas, usando sua própria cota | Projetos longos, estudos intensivos e uso do modo **AGENT** |

> 💡 **Dica:** Você também pode usar o preset **Kilo AI Gateway (Sem chave)** para testar rapidamente ou conectar modelos locais (**Ollama** e **LM Studio**) se preferir rodar tudo no seu computador.

---

## Opção 1: Usar Direto (Modo Comunidade — Zero Configuração)

Quer começar agora mesmo? Você não precisa ajustar nenhuma configuração:

1. Abra o painel do **AI Assistant** na barra lateral do editor.
2. Escolha o modo desejado:
   - **`ASK`** para tirar dúvidas e pedir explicações.
   - **`AGENT`**, **`EDIT`**, **`DEBUG`** ou **`REFACTOR`** para ler arquivos, validar JSON e sugerir alterações direto no editor com **`Inline Diff`**.
3. Digite sua pergunta ou pedido e pressione **`Ctrl+Enter`** (ou clique em **Send**).

> ⏳ **Sobre horários de pico:** Como o Modo Comunidade compartilha uma cota coletiva entre todos os usuários (com alternância automática entre provedores quando um deles atinge limite), pode haver limite temporário de requisições nos horários mais movimentados. Se isso acontecer, basta conectar sua própria chave gratuita na **Opção 2**.

---

## Opção 2: Conectar sua Própria Chave Gratuita (Uso Ilimitado e Privado)

Se você estiver desenvolvendo um projeto maior, estudando por várias horas ou usando bastante o agente de código, vale a pena criar uma chave gratuita (**BYOK — Bring Your Own Key**). Todos os 3 provedores abaixo oferecem acesso gratuito **sem exigir cartão de crédito**.

### 1. OpenRouter *(Recomendado para Nemotron e modelos `:free`)*

Excelente variedade de modelos gratuitos em uma única conta.

1. Acesse [`openrouter.ai/keys`](https://openrouter.ai/keys) e crie sua conta gratuita.
2. Clique em **Create Key**, dê um nome (ex.: `CODE IDE`) e copie a chave gerada.
3. Modelos gratuitos recomendados (clique para copiar):

```text
nvidia/nemotron-3-ultra-550b-a55b:free
```

```text
openrouter/free
```

*(Você também pode testar `nvidia/nemotron-3.5-super-vl:free` na lista de sugestões do preset.)*

---

### 2. Groq *(Recomendado para velocidade instantânea)*

Ideal quando você quer respostas quase imediatas durante estudos e depuração.

1. Acesse [`https://groq.com`](https://groq.com) e crie sua conta gratuita.
2. Abra a área de **API Keys**, clique em **Create API Key** e copie sua chave.
3. Modelo gratuito recomendado:

```text
openai/gpt-oss-120b
```

*(Outra ótima opção disponível no preset: `qwen/qwen3.8-27b`.)*

---

### 3. NVIDIA NIM *(Recomendado para DeepSeek e Nemotron oficiais)*

Ótima escolha para acessar os endpoints oficiais da família Nemotron e DeepSeek.

1. Acesse [`https://nvidia.com`](https://nvidia.com) e entre na área gratuita de desenvolvedores (**NVIDIA Build / NIM**).
2. Gere sua API Key pessoal e copie o valor exibido.
3. Modelos recomendados:

```text
nvidia/nemotron-3-ultra-550b-a55b
```

```text
deepseek-ai/deepseek-v4.1-flash
```

---

## Como Ativar no CODE IDE (3 Passos)

1. **Abra as configurações:** clique no ícone de **Configurações (⚙️)** no topo do painel do **AI Assistant** *(ou clique em **Configure** na barra de resumo logo abaixo do cabeçalho)*.
2. **Escolha o Provedor:** selecione o **Provedor / Preset** desejado na lista — por exemplo, **OpenRouter Free**, **Groq Free** ou **NVIDIA NIM**. Se quiser, clique em uma das sugestões de **Model ID** ou digite qualquer outro modelo compatível.
3. **Cole sua API Key e salve:** cole sua chave no campo **API Key (Opcional - BYOK)** — ela é salva automaticamente no seu navegador *(para remover depois, clique em **Limpar**).*

> 🔒 **Privacidade garantida:** *"Sua chave fica salva apenas no seu navegador (`localStorage`) e nunca é armazenada nos nossos servidores."*  
> Você também pode gerenciar essas mesmas opções pelo painel **Model Manager**.

---

## Dicas Práticas de Uso no IDE (Exemplos Reais)

Aqui estão 4 formas práticas de aproveitar a IA no seu dia a dia dentro do **CODE IDE**:

### 1. 📚 Explicar código *(ótimo para estudantes)*
Abra qualquer arquivo no editor, mantenha o contexto `@arquivo` ativo no chat e use o modo **`ASK`** ou **`EXPLAIN`**:

> *"Explique linha por linha o que este arquivo faz"*

A IA analisa apenas os arquivos autorizados no contexto e explica cada bloco em linguagem clara.

### 2. 🛠️ Corrigir bugs com Inline Diff
Selecione um modo com ferramentas (como **`DEBUG`**, **`EDIT`** ou **`AGENT`**) e peça:

> *"Encontre o erro nesta função e sugira a correção"*

A alteração proposta abre em uma comparação lado a lado (**Inline Diff**) no Monaco Editor:
- Clique em **`Keep`** para aceitar e salvar a mudança no arquivo.
- Clique em **`Undo`** para descartar sem alterar seu código original.

### 3. 🚀 Criar projetos do zero
No modo **`AGENT`** ou **`GENERATE`**, peça um projeto completo:

> *"Crie uma página HTML/CSS/JS responsiva de calculadora"*

Depois de revisar e aceitar os arquivos com **`Keep`**, abra o **Live Preview** (ícone de olho na barra do editor) ou inicie o terminal com **WebContainers** para testar e executar sua aplicação direto no navegador.

### 4. ✨ Prompt Studio *(prompts reutilizáveis)*
Abra o módulo **Prompt Engineering (Prompts)** na Barra de Atividades para:
- **Criar e salvar** seus prompts favoritos (como revisores de código, geradores de testes ou tutores de estudo).
- **Usar variáveis** para reutilizar o mesmo prompt em diferentes arquivos e exercícios.
- **Versionar e testar** variações de *system prompt* até encontrar o melhor estilo de resposta para sua turma ou projeto.

---

## Dúvidas Rápidas

- **Posso voltar para o Modo Comunidade a qualquer momento?**  
  Sim! Basta clicar em **Limpar** no campo **API Key** (ou no ícone de restaurar padrão) que o CODE IDE volta a usar automaticamente o modo compartilhado.
- **Minha chave funciona em outro computador?**  
  Como ela fica salva apenas no `localStorage` do navegador atual por privacidade, basta colá-la novamente se abrir o IDE em outro dispositivo ou aba anônima.
- **Posso usar o código de graça mesmo em projetos comerciais ou escolares?**  
  Sim. O CODE IDE é um projeto aberto e gratuito — lembre-se apenas de conferir os termos de uso do provedor de IA escolhido ao gerar sua chave.
