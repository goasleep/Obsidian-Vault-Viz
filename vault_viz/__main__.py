"""CLI entry point for Obsidian-Vault-Viz."""

import argparse
import sys
from pathlib import Path

from .builder import build_site


def main() -> None:
    parser = argparse.ArgumentParser(description="Turn an Obsidian Vault into a knowledge graph site.")
    parser.add_argument("vault", help="Path to the Obsidian Vault directory")
    parser.add_argument("-o", "--output", default="./dist", help="Output directory (default: ./dist)")
    parser.add_argument("--base-url", default=".", help="Base URL for assets and data (default: '.', use '/repo-name/' for GitHub Pages subpath)")
    args = parser.parse_args()

    vault_path = Path(args.vault).expanduser().resolve()
    output_path = Path(args.output).expanduser().resolve()

    if not vault_path.exists():
        print(f"Error: vault path does not exist: {vault_path}", file=sys.stderr)
        sys.exit(1)

    build_site(vault_path, output_path, base_url=args.base_url)


if __name__ == "__main__":
    main()
