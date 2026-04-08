"""Static site builder: generate SPA from scanned vault pages."""

from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Dict

from .scanner import VaultPage, slugify


THEME_COLORS = {
    "source": "#f59e0b",      # amber
    "entity": "#22d3ee",      # cyan
    "concept": "#a78bfa",     # violet
    "query": "#fb923c",       # orange
    "synthesis": "#34d399",   # emerald
    "default": "#94a3b8",     # slate
}


def infer_node_type(page: VaultPage) -> str:
    path_lower = page.path.lower()
    if "/sources/" in path_lower:
        return "source"
    if "/entities/" in path_lower:
        return "entity"
    if "/concepts/" in path_lower:
        return "concept"
    if "/queries/" in path_lower:
        return "query"
    if "/syntheses/" in path_lower:
        return "synthesis"
    fm_type = str(page.frontmatter.get("type", "")).lower()
    if fm_type in THEME_COLORS:
        return fm_type
    return "default"


def strip_wikilinks(content: str) -> str:
    """Replace [[Title]] with plain Title for JSON export."""
    import re
    return re.sub(r"\[\[(.*?)\]\]", lambda m: m.group(1).split("|")[0].strip(), content)


def build_site(vault_path: Path, output_path: Path, base_url: str = ".") -> None:
    """Build the static SPA into output_path."""
    from .scanner import scan_vault

    pages = scan_vault(vault_path)
    output_path.mkdir(parents=True, exist_ok=True)
    data_dir = output_path / "data"
    pages_dir = data_dir / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)

    nodes = []
    links = []
    search_index = []

    for p in pages.values():
        node_type = infer_node_type(p)
        nodes.append({
            "id": p.id,
            "title": p.title,
            "type": node_type,
            "color": THEME_COLORS.get(node_type, THEME_COLORS["default"]),
            "path": p.path,
            "folder": Path(p.path).parent.as_posix(),
            "created": p.frontmatter.get("_inferred_created", ""),
            "tags": p.tags,
        })
        seen_links = set()
        for target_id in p.links:
            key = (p.id, target_id)
            if key not in seen_links:
                seen_links.add(key)
                links.append({"source": p.id, "target": target_id})

        page_json = {
            "id": p.id,
            "title": p.title,
            "content": strip_wikilinks(p.content),
            "frontmatter": p.frontmatter,
            "links": p.links,
            "backlinks": p.backlinks,
            "tags": p.tags,
            "type": node_type,
            "created": p.frontmatter.get("_inferred_created", ""),
        }
        (pages_dir / f"{p.id}.json").write_text(
            json.dumps(page_json, ensure_ascii=False, indent=2), encoding="utf-8"
        )

        search_index.append({
            "id": p.id,
            "title": p.title,
            "content": p.content[:500],
            "tags": p.tags,
        })

    graph = {"nodes": nodes, "links": links}
    (data_dir / "graph.json").write_text(
        json.dumps(graph, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (data_dir / "search-index.json").write_text(
        json.dumps(search_index, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    # Copy template assets
    template_dir = Path(__file__).with_name("template")
    if not template_dir.exists():
        template_dir = Path(__file__).parent.parent / "template"
    for item in template_dir.iterdir():
        dest = output_path / item.name
        if item.is_dir():
            shutil.copytree(item, dest, dirs_exist_ok=True)
        else:
            shutil.copy2(item, dest)

    # Inject base URL into index.html for subpath deployments (e.g. GitHub Pages)
    index_html = output_path / "index.html"
    if index_html.exists():
        html = index_html.read_text(encoding="utf-8")
        base_tag = f'<base href="{base_url}">'
        if "<base" not in html:
            html = html.replace("</head>", f"  {base_tag}\n</head>")
        else:
            html = re.sub(r'<base[^>]*>', base_tag, html)
        index_html.write_text(html, encoding="utf-8")

    print(f"Built vault site: {output_path}")
    print(f"  Pages: {len(pages)}")
    print(f"  Nodes: {len(nodes)}")
    print(f"  Links: {len(links)}")
