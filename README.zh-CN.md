# Obsidian-Vault-Viz

[![English](https://img.shields.io/badge/Language-English-blue)](README.md)

将任意 Obsidian Vault 转换为交互式知识图谱静态网站。

## 演示

<p align="center">
  <img src="screenshots/demo-2d.png" alt="2D 图谱视图" width="48%" />
  <img src="screenshots/demo-3d.png" alt="3D 图谱视图" width="48%" />
</p>

## 特性

- **纯静态输出**：无需服务器，可直接部署到 GitHub Pages、Cloudflare Pages、Vercel 等任意静态托管平台
- **力导向图谱**：基于 D3.js 的交互式节点网络，支持拖拽、缩放、悬停高亮
- **3D 星系视图**：一键切换 3D 力导向图，探索节点空间关系
- **语义着色**：自动根据目录结构（`sources/`、`entities/`、`concepts/` 等）为节点着色
- **双向链接**：在笔记阅读面板中显示当前笔记的出链（正向链接）与反链（被引用）
- **实时搜索**：前端模糊搜索，快速定位笔记
- **标签过滤**：按标签筛选节点，支持多选/全选/清空
- **目录聚类**：2D 视图下可开启目录聚类引力，同一文件夹的笔记自动团成簇
- **时间生长动画**：通过时间轴回放，观看知识网络随时间的演化过程
- **明暗主题切换**：自动保存用户偏好到本地存储

## 环境要求

| 项目 | 最低版本 | 说明 |
|------|---------|------|
| Python | 3.10+ | 核心构建脚本依赖标准库，无需额外 pip 包；可选但推荐使用 uv |
| 操作系统 | 全平台 | 支持 Linux、macOS、Windows |
| 浏览器 | 现代浏览器 | 推荐 Chrome / Edge / Firefox / Safari 最新版 |

### 检查 Python 版本

```bash
python3 --version
# 或
python --version
```

如果系统中同时存在 `python` 和 `python3`，请优先使用 `python3`。

### 可选：创建独立虚拟环境（推荐）

#### 使用 uv（最快，推荐）

如果你已安装 [uv](https://docs.astral.sh/uv/)：

```bash
cd /home/smith/Project/Obsidian-Vault-Viz

# 一键创建虚拟环境并安装
uv venv
uv pip install -e .
```

#### 使用 venv + pip（标准方式）

为避免与系统 Python 环境冲突，可以在项目目录下创建虚拟环境：

```bash
cd /home/smith/Project/Obsidian-Vault-Viz

# Linux / macOS
python3 -m venv .venv
source .venv/bin/activate

# Windows
python -m venv .venv
.venv\Scripts\activate
```

## 安装

本项目为纯 Python 工具，无需 Node.js 或任何第三方 pip 依赖包。

```bash
# 克隆仓库
git clone https://github.com/<your-username>/Obsidian-Vault-Viz.git
cd Obsidian-Vault-Viz

# 方式一：使用 uv 安装（最快，推荐）
uv pip install -e .

# 方式二：使用 pip 安装为可调用命令
pip install -e .

# 安装后可直接使用命令行入口
vault-viz /path/to/your/vault -o ./dist

# 方式三：不安装，直接运行模块
python3 -m vault_viz /path/to/your/vault -o ./dist
```

> **注意**：`pyproject.toml` 中未声明任何运行时依赖。如果未来扩展了可选功能（如图片处理、PDF 导出），会在此处补充说明。

## 使用方式

### 基本用法

```bash
# 构建本地预览
python3 -m vault_viz /path/to/your/vault -o ./dist

# 示例：构建 writer_cc 的 wiki
python3 -m vault_viz /home/smith/Project/writer_cc/05-System/wiki -o ./dist
```

构建完成后，通过本地 HTTP 服务器预览（避免浏览器 CORS 限制）：

```bash
cd ./dist && python3 -m http.server 8080
# 打开 http://localhost:8080
```

> **注意**：由于使用 ES modules 和 `fetch` 加载本地 JSON，直接双击 `index.html` 可能受浏览器 CORS 限制，建议始终通过 HTTP 服务器访问。

### CLI 参数

| 参数 | 说明 | 默认值 |
|------|------|--------|
| `vault` | Obsidian Vault 的本地路径 | - |
| `-o, --output` | 静态站点输出目录 | `./dist` |
| `--base-url` | 资源基础路径，部署到子目录时需要指定 | `.` |

### 子目录部署（如 GitHub Pages）

如果你的站点不是部署在域名根目录，而是类似 `https://username.github.io/repo-name/`，请使用 `--base-url` 参数：

```bash
python3 -m vault_viz /path/to/your/vault -o ./dist --base-url "/repo-name/"
```

这会在生成的 `index.html` 中自动注入 `<base href="/repo-name/">`，确保 `./data/` 与 `./assets/` 的相对请求路径正确解析。

## 部署到 GitHub Pages

GitHub Pages 是免费的静态站点托管服务，适合部署个人知识库。以下是推荐流程：

### 方案 A：通过 `gh-pages` 分支部署（推荐）

1. **构建站点**（假设你的仓库名为 `Obsidian-Vault-Viz`，要部署到子路径）
   ```bash
   python3 -m vault_viz /path/to/your/vault -o ./dist --base-url "/Obsidian-Vault-Viz/"
   ```

2. **推送到 `gh-pages` 分支**
   ```bash
   # 安装 gh-pages 工具（可选，也可手动）
   npx gh-pages -d dist
   ```

   或者使用 Git 命令手动推送：
   ```bash
   cd dist
   git init
   git add .
   git commit -m "Deploy to GitHub Pages"
   git branch -M gh-pages
   git push -f https://github.com/<your-username>/Obsidian-Vault-Viz.git gh-pages
   ```

3. **启用 Pages**
   - 进入仓库的 **Settings > Pages**
   - **Source** 选择 **Deploy from a branch**
   - 选择 `gh-pages` 分支并保存

4. **访问站点**
   - 几分钟后即可通过 `https://<your-username>.github.io/Obsidian-Vault-Viz/` 访问

### 方案 B：通过 GitHub Actions 自动部署

在仓库中创建 `.github/workflows/deploy.yml`：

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

> 推送代码后会自动构建并部署，无需手动维护 `gh-pages` 分支。

### 自定义域名（根域名部署）

若使用自定义域名（如 `https://wiki.yourdomain.com`），`--base-url` 使用默认值 `.` 即可，无需额外配置。仅当部署到 **子路径** 时才需要修改 `base-url`。

## 输出结构

```
dist/
├── index.html              # 单页应用入口
├── assets/
│   ├── style.css           # 主题与布局样式
│   └── app.js              # 前端交互逻辑
└── data/
    ├── graph.json          # 节点与边数据
    ├── search-index.json   # 搜索索引
    └── pages/
        ├── <slug>.json     # 每篇笔记的独立数据
        └── ...
```

## 技术栈

- **Python 3.10+**：扫描目录、解析 Markdown（Frontmatter + WikiLinks）、生成 JSON 数据
- **D3.js v7**：2D 力导向图渲染与交互
- **3d-force-graph + Three.js**：3D 星系视图
- **marked.js**：客户端 Markdown → HTML 渲染
- **原生 JS / CSS**：单页应用（SPA），无额外构建步骤

## 路线图

- [x] 标签过滤
- [x] 时间轴生长动画
- [x] 支持 Obsidian Callouts 与更多语法渲染
- [x] 键盘快捷导航
- [x] 目录聚类（不同目录产生聚类引力）
- [ ] 导出为单文件 HTML（完全离线可用）

## License

MIT
