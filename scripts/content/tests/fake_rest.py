"""An in-memory stand-in for the slice of Supabase REST/Storage the scripts use, served through
httpx.MockTransport. Filters understood: col=eq.X, col=not.is.null; order=a.asc,b.desc; limit."""

from __future__ import annotations

import itertools
import json
import uuid
from typing import Any
from urllib.parse import unquote

import httpx

PRIMARY_KEYS = {"sections": "key", "admins": "user_id", "deploys": "id"}


class FakeSupabase:
    def __init__(
        self,
        tables: dict[str, list[dict[str, Any]]] | None = None,
        files: dict[str, bytes] | None = None,
        users: list[dict] | None = None,
    ):
        self.tables: dict[str, list[dict[str, Any]]] = {
            k: list(v) for k, v in (tables or {}).items()
        }
        self.files = dict(files or {})
        self.users = list(users or [])
        self.requests: list[httpx.Request] = []
        self.fail_with: int | None = None
        self._clock = itertools.count()

    def transport(self) -> httpx.MockTransport:
        return httpx.MockTransport(self.handle)

    # ------------------------------------------------------------------ helpers
    def _match(self, row: dict, params: httpx.QueryParams) -> bool:
        for col, cond in params.multi_items():
            if col in ("select", "order", "limit", "on_conflict"):
                continue
            if cond == "not.is.null":
                if row.get(col) is None:
                    return False
            elif cond.startswith("eq."):
                if str(row.get(col)).lower() != cond[3:].lower():
                    return False
            else:
                raise AssertionError(f"unsupported filter {col}={cond}")
        return True

    def handle(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.fail_with:
            return httpx.Response(self.fail_with, json={"message": "unavailable"})
        path = request.url.path
        if path.startswith("/storage/v1/object/public/media/"):
            name = unquote(path.removeprefix("/storage/v1/object/public/media/"))
            if name in self.files:
                return httpx.Response(200, content=self.files[name])
            return httpx.Response(404, json={"message": "not found"})
        if path == "/auth/v1/admin/users":
            return httpx.Response(200, json={"users": self.users})
        assert path.startswith("/rest/v1/"), path
        table = path.removeprefix("/rest/v1/")
        rows = self.tables.setdefault(table, [])
        params = request.url.params

        if request.method == "GET":
            out = [r for r in rows if self._match(r, params)]
            for part in reversed((params.get("order") or "").split(",")):
                if part:
                    col, _, direction = part.partition(".")
                    out.sort(
                        key=lambda r: str(r.get(col)) if col == "created_at" else r.get(col),
                        reverse=direction == "desc",
                    )
            if params.get("limit"):
                out = out[: int(params["limit"])]
            return httpx.Response(200, json=out)

        if request.method == "POST":
            payload = json.loads(request.content)
            created = []
            pk = params.get("on_conflict") or PRIMARY_KEYS.get(table, "id")
            for item in payload:
                item = dict(item)
                if pk == "id":
                    item.setdefault("id", str(uuid.uuid4()))
                item.setdefault("created_at", f"2026-01-01T00:00:{next(self._clock):05d}")
                existing = [r for r in rows if r.get(pk) == item.get(pk)]
                if existing and params.get("on_conflict"):
                    existing[0].update(item)
                    created.append(existing[0])
                else:
                    rows.append(item)
                    created.append(item)
            return httpx.Response(201, json=created)

        if request.method == "PATCH":
            values = json.loads(request.content)
            for r in rows:
                if self._match(r, params):
                    r.update(values)
            return httpx.Response(204)

        if request.method == "DELETE":
            keep = [r for r in rows if not self._match(r, params)]
            removed = len(rows) - len(keep)
            self.tables[table] = keep
            if table == "skill_groups":  # on delete cascade
                ids = {r["id"] for r in keep}
                self.tables["skills"] = [
                    s for s in self.tables.get("skills", []) if s["group_id"] in ids
                ]
            return httpx.Response(200, json={"deleted": removed})

        raise AssertionError(f"unsupported {request.method} {path}")
