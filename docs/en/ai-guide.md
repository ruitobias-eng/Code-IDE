# Quick Guide: How to Use AI in CODE IDE for Free

🌐 [Português (BR)](../ai-guide.pt-BR.md) · **English** · [Español](../es/ai-guide.md)

**CODE IDE** is a free, open, browser-based development environment built especially for students, educators, and developers to learn and build without friction. As soon as you open the editor, the built-in AI assistant is ready to use — no account or setup required.

---

## Quick Comparison

| Mode | Account required? | Cost | Speed / Quota | Best for |
| :--- | :---: | :---: | :--- | :--- |
| 🌍 **Community Mode** (default) | No | Free | Shared quota (may hit limits during peak hours) | Quick questions, first steps, and classroom use |
| 🔑 **Bring Your Own Key (BYOK)** | Yes (free) | Free | No shared queues, using your own quota | Long projects, intensive study, and **AGENT** mode |

> 💡 **Tip:** You can also choose the **Kilo AI Gateway (Sem chave / Keyless)** preset for quick key-free testing, or connect local models (**Ollama** and **LM Studio**) if you prefer running everything on your own machine.

---

## Option 1: Use It Right Away (Community Mode — Zero Setup)

Want to start immediately? You don't need to configure anything:

1. Open the **AI Assistant** panel in the editor sidebar.
2. Pick your mode:
   - **`ASK`** to ask questions and get explanations.
   - **`AGENT`**, **`EDIT`**, **`DEBUG`**, or **`REFACTOR`** to read files, validate JSON, and propose edits directly in the editor via **`Inline Diff`**.
3. Type your question or request and press **`Ctrl+Enter`** (or click **Send**).

> ⏳ **About peak hours:** Because Community Mode shares a collective quota across all users (with automatic provider fallback whenever one hits a limit), temporary rate limits may occur during busy periods. If that happens, simply connect your own free key in **Option 2**.

---

## Option 2: Connect Your Own Free Key (Unlimited & Private)

If you're working on a larger project, studying for several hours, or relying heavily on the coding agent, creating a free personal key (**BYOK — Bring Your Own Key**) takes less than a minute. All 3 providers below offer free access **without requiring a credit card**.

### 1. OpenRouter *(Recommended for Nemotron and `:free` models)*

Great variety of free models under a single account.

1. Visit [`openrouter.ai/keys`](https://openrouter.ai/keys) and create a free account.
2. Click **Create Key**, give it a name (e.g., `CODE IDE`), and copy the generated key.
3. Recommended free models (click to copy):

```text
nvidia/nemotron-3-ultra-550b-a55b:free
```

```text
openrouter/free
```

*(You can also try `nvidia/nemotron-3.5-super-vl:free` from the preset suggestions.)*

---

### 2. Groq *(Recommended for instant speed)*

Ideal when you want near-instant responses while learning and debugging.

1. Visit [`https://groq.com`](https://groq.com) and create a free account.
2. Go to **API Keys**, click **Create API Key**, and copy your key.
3. Recommended free model:

```text
openai/gpt-oss-120b
```

*(Another great option included in the preset: `qwen/qwen3.8-27b`.)*

---

### 3. NVIDIA NIM *(Recommended for official DeepSeek and Nemotron)*

A strong choice for accessing official Nemotron and DeepSeek endpoints.

1. Visit [`https://nvidia.com`](https://nvidia.com) and open the free developer portal (**NVIDIA Build / NIM**).
2. Generate your personal API key and copy it.
3. Recommended models:

```text
nvidia/nemotron-3-ultra-550b-a55b
```

```text
deepseek-ai/deepseek-v4.1-flash
```

---

## How to Activate It in CODE IDE (3 Steps)

1. **Open settings:** click the **Settings (⚙️)** icon at the top of the **AI Assistant** panel *(or click **Configure** on the summary bar right below the header)*.
2. **Choose a provider:** select your **Provider / Preset** from the dropdown — for example, **OpenRouter Free**, **Groq Free**, or **NVIDIA NIM**. Click any suggested **Model ID** chip or type any compatible model manually.
3. **Paste your API key:** paste your key into the **API Key (Opcional - BYOK)** field — it is saved automatically in your browser *(click **Limpar / Clear** anytime to remove it).*

> 🔒 **Privacy guaranteed:** *"Your key is stored only in your browser (`localStorage`) and is never stored on our servers."*  
> You can also manage these exact same settings in the **Model Manager** panel.

---

## Practical Tips Inside the IDE (Real Examples)

Here are 4 practical ways to get the most out of AI inside **CODE IDE**:

### 1. 📚 Explain code *(great for students)*
Open any file in the editor, keep the `@file` context chip active in chat, and switch to **`ASK`** or **`EXPLAIN`**:

> *"Explain line by line what this file does"*

The AI analyzes only the files authorized in your context and walks through each block in plain language.

### 2. 🛠️ Fix bugs with Inline Diff
Pick a tool-enabled mode (such as **`DEBUG`**, **`EDIT`**, or **`AGENT`**) and ask:

> *"Find the bug in this function and suggest a fix"*

The proposed change opens in a side-by-side **Inline Diff** inside the Monaco Editor:
- Click **`Keep`** to accept and save the change to your file.
- Click **`Undo`** to discard it without touching your original code.

### 3. 🚀 Build projects from scratch
In **`AGENT`** or **`GENERATE`** mode, ask for a complete starter project:

> *"Create a responsive HTML/CSS/JS calculator page"*

After reviewing and accepting the files with **`Keep`**, open **Live Preview** (eye icon in the editor toolbar) or boot the terminal with **WebContainers** to run and test your app directly in the browser.

### 4. ✨ Prompt Studio *(reusable prompts)*
Open the **Prompt Engineering (Prompts)** module in the Activity Bar to:
- **Create and save** your favorite prompts (such as code reviewers, test generators, or study tutors).
- **Use variables** to reuse the same prompt across different files and exercises.
- **Version and test** variations of a *system prompt* until you find the best response style for your class or project.

---

## Quick FAQ

- **Can I switch back to Community Mode anytime?**  
  Yes! Just click **Clear / Limpar** next to the **API Key** field (or use the reset button) and CODE IDE automatically returns to shared Community Mode.
- **Will my key carry over to another computer?**  
  Because it stays solely inside your current browser's `localStorage` for privacy, simply paste it again if you open the IDE on another device or in a private window.
- **Can I use CODE IDE for free in school or commercial projects?**  
  Yes. CODE IDE is free and open-source — just remember to review the terms of the AI provider you selected when creating your key.
