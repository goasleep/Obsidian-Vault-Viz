"""Vault scanner: recursively read markdown files and extract metadata, links, tags."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Set

WIKILINK_RE = re.compile(r"\[\[(.*?)\]\]")
TAG_RE = re.compile(r"#([a-zA-Z0-9_\-/]+)")
FRONTMATTER_RE = re.compile(r"^---\s*\n(.*?)\n---\s*\n", re.DOTALL)


@dataclass
class VaultPage:
    id: str
    title: str
    path: str
    content: str
    frontmatter: dict = field(default_factory=dict)
    links: List[str] = field(default_factory=list)
    backlinks: List[str] = field(default_factory=list)
    tags: List[str] = field(default_factory=list)


def slugify(title: str) -> str:
    """Create a URL-safe slug from a title."""
    s = title.strip().replace(" ", "-")
    for ch in "\/:*?\"<>|":
        s = s.replace(ch, "-")
    return s


def parse_frontmatter(text: str) -> tuple[dict, str]:
    m = FRONTMATTER_RE.match(text)
    if not m:
        return {}, text
    raw = m.group(1)
    fm: dict[str, object] = {}
    for line in raw.splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            fm[k.strip()] = v.strip().strip('"').strip("'")
    return fm, text[m.end() :]


def extract_wikilinks(content: str) -> List[str]:
    return [m.group(1).split("|")[0].strip() for m in WIKILINK_RE.finditer(content)]


def extract_tags(content: str) -> List[str]:
    return [m.group(1) for m in TAG_RE.finditer(content)]


def scan_vault(vault_path: Path) -> Dict[str, VaultPage]:
    """Scan a vault directory and return a mapping of page id -> VaultPage."""
    pages: Dict[str, VaultPage] = {}
    md_files = list(vault_path.rglob("*.md"))

    for fp in md_files:
        rel = fp.relative_to(vault_path).as_posix()
        title = fp.stem
        raw_text = fp.read_text(encoding="utf-8")
        fm, body = parse_frontmatter(raw_text)
        links = extract_wikilinks(body)
        content_tags = extract_tags(body)
        fm_tags = fm.get("tags", "")
        if isinstance(fm_tags, str):
            fm_tags = [t.strip() for t in fm_tags.split(",") if t.strip()]
        tags = list(dict.fromkeys(content_tags + fm_tags))
        page_id = slugify(title)
        # avoid collision by appending directory prefix
        counter = 0
        unique_id = page_id
        while unique_id in pages:
            counter += 1
            unique_id = f"{page_id}-{counter}"
        pages[unique_id] = VaultPage(
            id=unique_id,
            title=title,
            path=rel,
            content=body,
            frontmatter=fm,
            links=links,
            tags=tags,
        )

    # Resolve backlinks
    title_to_id = {p.title: p.id for p in pages.values()}
    for p in pages.values():
        seen = set()
        resolved = []
        for link in p.links:
            lid = title_to_id.get(link)
            if lid and lid != p.id and lid not in seen:
                seen.add(lid)
                resolved.append(lid)
                if p.id not in pages[lid].backlinks:
                    pages[lid].backlinks.append(p.id)
        p.links = resolved

    # Try to infer created date from frontmatter or file stat
    for p in pages.values():
        fm = p.frontmatter
        created = fm.get("created") or fm.get("date") or fm.get("published_date") or fm.get("collected_at")
        if not created:
            import datetime as dt
            mtime = Path(vault_path / p.path).stat().st_mtime
            created = dt.datetime.fromtimestamp(mtime, tz=dt.timezone.utc).strftime("%Y-%m-%d")
        p.frontmatter["_inferred_created"] = created

    return pages
