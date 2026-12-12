# JINJI - A friendly feline frontend for Ollama LLMs.

JINJI is an intuitive chat interface designed to seamlessly interact with both cloud-based and locally installed LLMs powered by [Ollama](https://ollama.com/).

---

## Features

- Chat interface with a clean and interactive UI
- Fully local execution with no external API calls
- Support for both locally installed and cloud-based LLMs with [Ollama](https://ollama.com/)
- Easy model switching depending on the task
- Context length control (4096–40960 tokens) with persistent settings
- Remembers your last selected model between sessions
- Dark/Light theme toggle with persistent preference (defaults to light)
- Live markdown rendering with syntax highlighting and copy-to-clipboard code blocks
- Automatic Ollama lifecycle management (starts Ollama if needed, stops it on exit if it owns it)
- Electron desktop app

---

## UI Preview

<p align="center">
  <img src="frontend/assets/images/ui.png" alt="JINJI UI" width="1000"/>
</p>

---

## Tech Stack

- **Frontend:** HTML, CSS, JavaScript
- **Backend:** Python (FastAPI, Uvicorn)
- **LLM Runtime:** Ollama
- **Architecture:** Local-first, offline AI system
- **Desktop Application:** Electron

---

## Requirements

- [Ollama](https://ollama.com/) & downloaded LLMs or cloud models
- Python 3.13
- Node.js and npm (for Electron app)

---

## Configuration

JINJI's settings are split across two configuration files:

- **`backend/config.py`** — server host/port, Ollama URL and port, startup timeout, debug logging flag.
- **`frontend/js/config.js`** — backend API base URL, default context length, system prompt.

All other constants (ports, URLs, model commands) derive from these, so a customization only needs to happen in one place.

User preferences (last selected model, context length, theme) are stored in the browser's `localStorage` and survive restarts; clearing browser data resets them to defaults.

---

## Installation

1. Clone the repository:

```bash
git clone
cd <repo-directory>
```
2. Create a virtual Python environment named .venv in the root directory: (required)

```bash
python3 -m venv .venv
```

3. Install Python dependencies:

```bash
source .venv/bin/activate
pip install -r requirements.txt
```

4. Ensure Ollama is installed and models are downloaded:

```bash
ollama pull <model-name>
```

5. Set up the Electron App in the root directory:

```bash
npm install
```

---

## Usage

1. To run the application as a standalone Electron desktop app:

```bash
npm start
```

The launcher will:

- Start Ollama if it is not already running
- Launch the FastAPI backend (uvicorn)
- Open the Electron desktop window pointing to the local server (http://localhost:8000).
- Automatically handle backend startup, waiting for readiness, and shutdown when the window is closed.

2. Alternatively, run the backend directly (e.g. in a browser tab):

```bash
source .venv/bin/activate
python backend/run.py
```

Then open http://localhost:8000 in your browser.

3. Adjust settings at runtime

- Pick a model in the sidebar — the choice is remembered for the next session.
- Tune the context length with the slider — the value is remembered and sent to Ollama as `num_ctx`.
- Switch between light and dark theme using the toggle at the top left of the chat area.
- Set your preferred system prompt by editing `frontend/js/config.js`.

---

## Licensing

**JINJI** © [Thomas Edward Ash](https://github.com/T-Ash-90). This software is released under the [MIT License](./LICENSE).

### Included Third-Party Content

License texts for all bundled third-party components are included in the [vendor-licenses](./vendor-licenses) directory.

- **marked** (v15.0.12) — © 2011–2025 Christopher Jeffrey and MarkedJS, MIT Licensed. [GitHub repo](https://github.com/markedjs/marked). Used for parsing Markdown.
- **DOMPurify** (v3.3.3) — © Cure53 and other contributors, released under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) and [Mozilla Public License 2.0](https://www.mozilla.org/en-US/MPL/2.0/). Used for safe sanitization of HTML/Markdown.  
- **Highlight.js** (v11.9.0) — © 2006 Ivan Sagalaev and other contributors, BSD-3-Clause Licensed. [GitHub repo](https://github.com/highlightjs/highlight.js). Used for syntax highlighting in code blocks.  
- **Atom One Dark Theme** (for Highlight.js) — theme by Alexander Gugel, BSD-3-Clause Licensed via the [Highlight.js repository](https://github.com/highlightjs/highlight.js/tree/main/src/styles). Used as the code block styling theme.

> ⚠️ Note: This project is intended for learning and personal use. It is not associated with any company or product.

---
