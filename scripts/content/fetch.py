"""Pull published content from Supabase into the static build.

    uv run --project scripts/content python scripts/content/fetch.py

Reads SUPABASE_URL and SUPABASE_ANON_KEY. The anon key only sees visible rows (row-level
security), so hidden drafts cannot leak into the build even through a bug here.

Writes content/site.json and downloads every file it references under /media/ into
public/media/.

- Not configured (no URL/key) or not seeded yet: keeps the committed content/site.json with a
  warning, so the site builds before Supabase is set up.
- Configured but failing (unreachable, paused, invalid content, a missing media file): exits 1,
  so the build fails and GitHub Pages keeps serving the current site. Falling back here would
  silently publish the older committed copy, bringing back hidden or deleted content.

--strict also fails when not configured or not seeded.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import httpx
from pydantic import ValidationError

import rows
import supa
from schema import SECTION_KEYS, validate

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUT = ROOT / "content" / "site.json"
DEFAULT_PUBLIC = ROOT / "public"


class NotSeeded(RuntimeError):
    """The project has no content yet (sections table empty)."""


def warn(message: str) -> None:
    prefix = "::warning title=Content::" if os.environ.get("GITHUB_ACTIONS") else "warning: "
    print(prefix + message, file=sys.stderr)


def fail(message: str) -> None:
    prefix = "::error title=Content::" if os.environ.get("GITHUB_ACTIONS") else "error: "
    print(prefix + message, file=sys.stderr)


def build_content(c: httpx.Client, fallback: dict[str, Any]) -> dict[str, Any]:
    """Assemble site.json from the database. Sections missing from the database keep the
    committed value; lists are taken from the database as they are (empty means empty)."""
    sections = rows.sections_from_rows(supa.select(c, "sections"))
    if not sections:
        raise NotSeeded("the sections table is empty; run seed.py first")

    order = {"order": "sort_order.asc,created_at.asc", "visible": "eq.true"}
    content: dict[str, Any] = {key: sections.get(key, fallback.get(key)) for key in SECTION_KEYS}
    for key, (table, _) in rows.LIST_TABLES.items():
        content[key] = rows.list_from_rows(key, supa.select(c, table, **order))
    content["skillGroups"] = rows.skill_groups_from_rows(
        supa.select(c, "skill_groups", **order), supa.select(c, "skills", **order)
    )
    return validate(content)


def media_paths(value: Any) -> Iterator[str]:
    """Every "/media/…" string anywhere in the content."""
    if isinstance(value, str):
        if value.startswith("/media/"):
            yield value
    elif isinstance(value, dict):
        for v in value.values():
            yield from media_paths(v)
    elif isinstance(value, list):
        for v in value:
            yield from media_paths(v)


def local_media_path(public_dir: Path, path: str) -> Path:
    target = (public_dir / path.lstrip("/")).resolve()
    media_root = (public_dir / "media").resolve()
    if media_root not in target.parents:
        raise ValueError(f"media path escapes public/media: {path!r}")
    return target


def download_media(c: httpx.Client, content: dict[str, Any], public_dir: Path) -> int:
    count = 0
    for path in sorted(set(media_paths(content))):
        target = local_media_path(public_dir, path)
        response = c.get(supa.public_media_url(path))
        response.raise_for_status()
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(response.content)
        count += 1
    return count


def write_json(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def missing_media(content: dict[str, Any], public_dir: Path) -> list[str]:
    paths = sorted(set(media_paths(content)))
    return [p for p in paths if not local_media_path(public_dir, p).exists()]


def run(
    out: Path,
    public_dir: Path,
    *,
    strict: bool = False,
    transport: httpx.BaseTransport | None = None,
) -> int:
    fallback = json.loads(out.read_text(encoding="utf-8"))
    try:
        url = os.environ.get("SUPABASE_URL") or supa.env("NEXT_PUBLIC_SUPABASE_URL")
        key = os.environ.get("SUPABASE_ANON_KEY") or supa.env("NEXT_PUBLIC_SUPABASE_ANON_KEY")
    except supa.ConfigError as error:
        return _fallback(f"Supabase is not configured ({error})", fallback, public_dir, strict)
    try:
        with supa.client(url, key, transport) as c:
            content = build_content(c, fallback)
            files = download_media(c, content, public_dir)
        write_json(out, content)
        print(
            f"content: wrote {out.relative_to(ROOT) if out.is_relative_to(ROOT) else out} "
            f"from Supabase ({files} media file(s))"
        )
        return 0
    except NotSeeded as error:
        return _fallback(str(error), fallback, public_dir, strict)
    except (httpx.HTTPError, ValidationError, ValueError) as error:
        reason = f"{type(error).__name__}: {error}".splitlines()[0]
        fail(f"content fetch failed, not deploying stale content: {reason}")
        return 1


def _fallback(reason: str, fallback: dict[str, Any], public_dir: Path, strict: bool) -> int:
    if strict:
        fail(f"content fetch failed: {reason}")
        return 1
    warn(f"using the committed content/site.json ({reason})")
    for path in missing_media(fallback, public_dir):
        warn(f"committed content references a missing file: {path}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--public", type=Path, default=DEFAULT_PUBLIC)
    parser.add_argument(
        "--strict", action="store_true", help="also fail when not configured or not seeded"
    )
    args = parser.parse_args(argv)
    supa.load_dotenv(ROOT / ".env")
    return run(args.out, args.public, strict=args.strict)


if __name__ == "__main__":
    sys.exit(main())
