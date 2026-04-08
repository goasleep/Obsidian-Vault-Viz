# Obsidian-Vault-Viz

[![中文](https://img.shields.io/badge/语言-中文-orange)](README.zh-CN.md)

Turn any Obsidian Vault into an interactive knowledge graph static website.

## Demo

<p align="center">
  <img src="screenshots/demo-2d.png" alt="2D graph view" width="48%" />
  <img src="screenshots/demo-3d.png" alt="3D graph view" width="48%" />
</p>

## Features

- **Pure static output**: no server required, deploy directly to GitHub Pages, Cloudflare Pages, Vercel, or any static host
- **Force-directed graph**: D3.js-powered interactive node network with drag, zoom, and hover highlight
- **3D galaxy view**: one-click switch to 3D force-directed graph to explore spatial relationships
- **Semantic coloring**: automatic node coloring based on directory structure (`sources/`, `entities/`, `concepts/`, etc.)
- **Bidirectional links**: outgoing and back links shown in the note reading panel
- **Real-time search**: frontend fuzzy search to quickly locate notes
- **Tag filtering**: filter nodes by tags, supporting multi-select / select-all / clear
- **Folder clustering**: in 2D view, enable folder clustering gravity so notes in the same folder form clusters
- **Temporal growth animation**: replay the evolution of your knowledge network over time
- **Light / dark theme toggle**: user preference is auto-saved to localStorage

## Requirements

| Item | Minimum | Notes |
|------|---------|-------|
| Python | 3.10+ | Core build script relies on the standard library only, no extra pip packages; `uv` is optional but recommended |
| OS | All platforms | Linux, macOS, Windows |
| Browser | Modern browsers | Latest Chrome / Edge / Firefox / Safari recommended |

### Check Python version

```bash
python3 --version
# or
python --version
```

If both `python` and `python3` exist, prefer `python3`.

### Optional: create an isolated virtual environment (recommended)

#### Using `uv` (fastest, recommended)

If you have [uv](https://docs.astral.sh/uv/) installed:

```bash
cd /home/smith/Project/Obsidian-Vault-Viz

# Create a virtual environment and install in one go
uv venv
uv pip install -e .
```

#### Using `venv` + `pip` (standard)

To avoid conflicts with the system Python environment:

```bash
cd /home/smith/Project/Obsidian-Vault-Viz

# Linux / macOS
python3 -m venv .venv
source .venv/bin/activate

# Windows
python -m venv .venv
.venv\Scripts\activate
```

## Installation

This project is a pure-Python tool; no Node.js or third-party pip dependencies are required.

```bash
# Clone the repo
git clone https://github.com/<your-username>/Obsidian-Vault-Viz.git
cd Obsidian-Vault-Viz

# Option 1: install via uv (fastest, recommended)
uv pip install -e .

# Option 2: install via pip as a callable command
pip install -e .

# After installation, use the CLI entrypoint directly
vault-viz /path/to/your/vault -o ./dist

# Option 3: run as a module without installing
python3 -m vault_viz /path/to/your/vault -o ./dist
```

> **Note**: `pyproject.toml` does not declare any runtime dependencies. If optional features are added in the future (e.g. image processing, PDF export), they will be documented here.

## Usage

### Basic usage

```bash
# Build a local preview
python3 -m vault_viz /path/to/your/vault -o ./dist

# Example: build writer_cc’s wiki
python3 -m vault_viz /home/smith/Project/writer_cc/05-System/wiki -o ./dist
```

After building, preview via a local HTTP server (to avoid browser CORS restrictions):

```bash
cd ./dist && python3 -m http.server 8080
# Open http://localhost:8080
```

> **Note**: Because ES modules and `fetch` are used to load local JSON, opening `index.html` directly may be blocked by browser CORS. Always serve via an HTTP server.

### CLI parameters

| Parameter | Description | Default |
|-----------|-------------|---------|
| `vault` | Local path to the Obsidian Vault | - |
| `-o, --output` | Static site output directory | `./dist` |
| `--base-url` | Base URL for assets; set this when deploying to a subpath | `.` |

### Subpath deployment (e.g. GitHub Pages)

If your site is not deployed at the domain root but at something like `https://username.github.io/repo-name/`, use the `--base-url` parameter:

```bash
python3 -m vault_viz /path/to/your/vault -o ./dist --base-url "/repo-name/"
```

This automatically injects `<base href="/repo-name/">` into the generated `index.html`, ensuring that relative requests to `./data/` and `./assets/` resolve correctly.

## Deploy to GitHub Pages

GitHub Pages is a free static hosting service ideal for personal knowledge bases. Here are the recommended workflows:

### Plan A: deploy via the `gh-pages` branch (recommended)

1. **Build the site** (assuming your repo is named `Obsidian-Vault-Viz` and you want a subpath)
   ```bash
   python3 -m vault_viz /path/to/your/vault -o ./dist --base-url "/Obsidian-Vault-Viz/"
   ```

2. **Push to the `gh-pages` branch**
   ```bash
   # Optional: use the gh-pages tool (or do it manually)
   npx gh-pages -d dist
   ```

   Or push manually with Git:
   ```bash
   cd dist
   git init
   git add .
   git commit -m "Deploy to GitHub Pages"
   git branch -M gh-pages
   git push -f https://github.com/<your-username>/Obsidian-Vault-Viz.git gh-pages
   ```

3. **Enable Pages**
   - Go to the repo’s **Settings > Pages**
   - Under **Source**, choose **Deploy from a branch**
   - Select the `gh-pages` branch and save

4. **Visit the site**
   - After a few minutes, it will be available at `https://<your-username>.github.io/Obsidian-Vault-Viz/`

### Plan B: automatic deployment via GitHub Actions

Create `.github/workflows/deploy.yml` in the repo:

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.11'
      - name: Install dependencies
        run: uv pip install -e .
      - name: Build site
        run: python3 -m vault_viz ./example-vault -o ./dist --base-url "/${{ github.event.repository.name }}/"
      - name: Upload artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: ./dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

> Pushing code will trigger automatic build and deployment; no need to maintain the `gh-pages` branch manually.

### Custom domain (root deployment)

If you use a custom domain (e.g. `https://wiki.yourdomain.com`), the default `--base-url` value `.` is sufficient; no extra configuration is needed. Only change `base-url` when deploying to a **subpath**.

## Output structure

```
dist/
├── index.html              # Single-page app entry
├── assets/
│   ├── style.css           # Theme and layout styles
│   └── app.js              # Frontend interaction logic
└── data/
    ├── graph.json          # Node and edge data
    ├── search-index.json   # Search index
    └── pages/
        ├── <slug>.json     # Independent data per note
        └── ...
```

## Tech stack

- **Python 3.10+**: directory scanning, Markdown parsing (Frontmatter + WikiLinks), JSON generation
- **D3.js v7**: 2D force-directed graph rendering and interaction
- **3d-force-graph + Three.js**: 3D galaxy view
- **marked.js**: client-side Markdown → HTML rendering
- **Vanilla JS / CSS**: single-page app (SPA) with no extra build steps

## Roadmap

- [x] Tag filtering
- [x] Timeline growth animation
- [x] Obsidian Callouts and more syntax rendering
- [x] Keyboard shortcut navigation
- [x] Folder clustering (different directories produce clustering gravity)
- [ ] Export as single-file HTML (fully offline capable)

## License

MIT
