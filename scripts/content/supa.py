"""A minimal Supabase REST/Storage client (httpx). Only what the scripts need."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx

TIMEOUT = httpx.Timeout(20.0, connect=10.0)


class ConfigError(RuntimeError):
    """A required environment variable is missing."""


def load_dotenv(path: Path) -> None:
    """Read KEY=VALUE lines from a local .env without overriding the real environment."""
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key.strip().removeprefix("export ").strip(), value)


def env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise ConfigError(f"{name} is not set")
    return value


def client(url: str, key: str, transport: httpx.BaseTransport | None = None) -> httpx.Client:
    """A client for one project, authenticated with an API key (anon or service role)."""
    return httpx.Client(
        base_url=url.rstrip("/"),
        headers={"apikey": key, "Authorization": f"Bearer {key}"},
        timeout=TIMEOUT,
        transport=transport,
        follow_redirects=True,
    )


def select(c: httpx.Client, table: str, **params: str) -> list[dict[str, Any]]:
    response = c.get(f"/rest/v1/{table}", params={"select": "*", **params})
    response.raise_for_status()
    rows = response.json()
    if not isinstance(rows, list):
        raise ValueError(f"{table}: expected a list, got {type(rows).__name__}")
    return rows


def insert(c: httpx.Client, table: str, rows: list[dict], *, upsert_on: str | None = None) -> list:
    headers = {"Prefer": "return=representation"}
    params = {}
    if upsert_on:
        headers["Prefer"] += ",resolution=merge-duplicates"
        params["on_conflict"] = upsert_on
    response = c.post(f"/rest/v1/{table}", json=rows, headers=headers, params=params)
    response.raise_for_status()
    return response.json()


def delete_all(c: httpx.Client, table: str) -> None:
    # PostgREST refuses an unfiltered DELETE; every table here has a non-null id.
    response = c.delete(f"/rest/v1/{table}", params={"id": "not.is.null"})
    response.raise_for_status()


def update(c: httpx.Client, table: str, values: dict, **filters: str) -> None:
    response = c.patch(f"/rest/v1/{table}", json=values, params=filters)
    response.raise_for_status()


def public_media_url(path: str) -> str:
    """Storage URL path for a site path "/media/<object>" in the public "media" bucket."""
    obj = path.removeprefix("/media/")
    return "/storage/v1/object/public/media/" + "/".join(quote(p) for p in obj.split("/"))
