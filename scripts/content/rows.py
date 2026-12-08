"""Mapping between database rows (snake_case, one table per list) and site.json (camelCase).

Both directions live here so seed → database → fetch is a lossless round trip.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any

Row = Mapping[str, Any]

# list key in site.json → (table, {json field: column})
LIST_TABLES: dict[str, tuple[str, dict[str, str]]] = {
    "stats": ("stats", {"label": "label", "value": "value", "suffix": "suffix"}),
    "projects": (
        "projects",
        {
            "year": "year",
            "title": "title",
            "description": "description",
            "tags": "tags",
            "image": "image",
            "poster": "poster",
            "accent": "accent",
            "link": "link",
            "linkLabel": "link_label",
        },
    ),
    "experiences": (
        "experiences",
        {
            "period": "period",
            "role": "role",
            "company": "company",
            "location": "location",
            "tagColor": "tag_color",
            "logo": "logo",
            "highlights": "highlights",
        },
    ),
    "testimonials": (
        "testimonials",
        {"quote": "quote", "name": "name", "role": "role", "avatar": "avatar", "label": "label"},
    ),
}
SKILL_FIELDS = {"name": "name", "icon": "icon", "note": "note"}

SORT_STEP = 10


def _ordered(rows: Iterable[Row]) -> list[Row]:
    """Visible rows in display order (sort_order, then creation time as a stable tie-break)."""
    return sorted(
        (r for r in rows if r.get("visible", True)),
        key=lambda r: (r.get("sort_order", 0), str(r.get("created_at", ""))),
    )


def item_from_row(row: Row, fields: Mapping[str, str]) -> dict[str, Any]:
    return {key: row[column] for key, column in fields.items()}


def row_from_item(item: Mapping[str, Any], fields: Mapping[str, str], index: int) -> dict:
    row = {column: item[key] for key, column in fields.items()}
    row["sort_order"] = index * SORT_STEP
    row["visible"] = True
    return row


def list_from_rows(key: str, rows: Iterable[Row]) -> list[dict[str, Any]]:
    _, fields = LIST_TABLES[key]
    return [item_from_row(r, fields) for r in _ordered(rows)]


def skill_groups_from_rows(groups: Iterable[Row], skills: Iterable[Row]) -> list[dict[str, Any]]:
    by_group: dict[Any, list[Row]] = {}
    for skill in skills:
        by_group.setdefault(skill["group_id"], []).append(skill)
    return [
        {
            "title": g["title"],
            "skills": [item_from_row(s, SKILL_FIELDS) for s in _ordered(by_group.get(g["id"], []))],
        }
        for g in _ordered(groups)
    ]


def sections_from_rows(rows: Iterable[Row]) -> dict[str, dict[str, Any]]:
    return {r["key"]: r["data"] for r in rows}
