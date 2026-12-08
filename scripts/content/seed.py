"""Load content/site.json into a Supabase project, and optionally make a user the admin.

    SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \\
      uv run --project scripts/content python scripts/content/seed.py --admin-email you@example.com

Uses the service-role key (keep it in a local .env, never in the repository or the site).
Refuses to touch a project that already has content unless --replace is given, which deletes
all content rows first. Images keep their current paths (files under public/), so nothing needs
uploading.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import httpx

import rows
import supa
from schema import SECTION_KEYS, validate

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SOURCE = ROOT / "content" / "site.json"
CONTENT_TABLES = ("sections", "stats", "projects", "experiences", "testimonials", "skill_groups")


class SeedError(RuntimeError):
    pass


def has_content(c: httpx.Client) -> list[str]:
    return [t for t in CONTENT_TABLES if supa.select(c, t, limit="1")]


def clear(c: httpx.Client) -> None:
    # skills go with their groups (on delete cascade)
    for table in ("stats", "projects", "experiences", "testimonials", "skill_groups"):
        supa.delete_all(c, table)
    response = c.delete("/rest/v1/sections", params={"key": "not.is.null"})
    response.raise_for_status()


def seed(c: httpx.Client, content: dict) -> dict[str, int]:
    counts: dict[str, int] = {}
    supa.insert(
        c,
        "sections",
        [{"key": key, "data": content[key]} for key in SECTION_KEYS],
        upsert_on="key",
    )
    counts["sections"] = len(SECTION_KEYS)

    for key, (table, fields) in rows.LIST_TABLES.items():
        items = [rows.row_from_item(item, fields, i) for i, item in enumerate(content[key])]
        if items:
            supa.insert(c, table, items)
        counts[table] = len(items)

    counts["skill_groups"] = counts["skills"] = 0
    for gi, group in enumerate(content["skillGroups"]):
        created = supa.insert(
            c,
            "skill_groups",
            [{"title": group["title"], "sort_order": gi * rows.SORT_STEP, "visible": True}],
        )
        group_id = created[0]["id"]
        skills = [
            {**rows.row_from_item(s, rows.SKILL_FIELDS, si), "group_id": group_id}
            for si, s in enumerate(group["skills"])
        ]
        if skills:
            supa.insert(c, "skills", skills)
        counts["skill_groups"] += 1
        counts["skills"] += len(skills)
    return counts


def find_user_id(c: httpx.Client, email: str) -> str:
    wanted = email.strip().lower()
    page = 1
    while True:
        response = c.get("/auth/v1/admin/users", params={"page": page, "per_page": 200})
        response.raise_for_status()
        users = response.json().get("users", [])
        for user in users:
            if (user.get("email") or "").lower() == wanted:
                return user["id"]
        if len(users) < 200:
            raise SeedError(
                f"no user with email {email}: create it first in Supabase → Authentication → Users"
            )
        page += 1


def make_admin(c: httpx.Client, email: str) -> str:
    user_id = find_user_id(c, email)
    supa.insert(c, "admins", [{"user_id": user_id}], upsert_on="user_id")
    return user_id


def run(
    source: Path,
    *,
    replace: bool,
    admin_email: str | None,
    content_too: bool = True,
    transport: httpx.BaseTransport | None = None,
) -> int:
    content = validate(json.loads(source.read_text(encoding="utf-8")))
    url = supa.env("SUPABASE_URL")
    key = supa.env("SUPABASE_SERVICE_ROLE_KEY")
    with supa.client(url, key, transport) as c:
        if content_too:
            existing = has_content(c)
            if existing and not replace:
                raise SeedError(
                    "the project already has content in: "
                    + ", ".join(existing)
                    + ". Re-run with --replace to delete it and load site.json again."
                )
            if existing:
                clear(c)
            counts = seed(c, content)
            print("seeded: " + ", ".join(f"{n} {t}" for t, n in counts.items()))
        if admin_email:
            user_id = make_admin(c, admin_email)
            print(f"admin: {admin_email} ({user_id})")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--replace", action="store_true", help="delete existing content first")
    parser.add_argument("--admin-email", help="make this existing auth user the admin")
    parser.add_argument("--admin-only", action="store_true", help="only grant admin; no content")
    args = parser.parse_args(argv)
    supa.load_dotenv(ROOT / ".env")
    if args.admin_only and not args.admin_email:
        parser.error("--admin-only needs --admin-email")
    try:
        return run(
            args.source,
            replace=args.replace,
            admin_email=args.admin_email,
            content_too=not args.admin_only,
        )
    except (SeedError, supa.ConfigError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    except httpx.HTTPStatusError as error:
        print(f"error: {error.response.status_code} {error.response.text[:500]}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
