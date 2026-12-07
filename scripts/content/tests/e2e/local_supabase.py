"""A local stand-in for a Supabase project, for end-to-end testing the admin panel and scripts.

    cd scripts/content && uv run python -m tests.e2e.local_supabase --port 3200 --site ../../out

Runs the real migrations on a throwaway PostgreSQL cluster, then serves on one port:

- /rest/v1/…     the slice of PostgREST that supabase-js and the scripts use, executed as the
                 caller's database role (anon / authenticated / service_role) with the JWT
                 claims set, so the real row-level security and grants decide every request;
- /auth/v1/…     password sign-in, refresh, user, sign-out, admin user list (in memory);
- /storage/v1/…  upload, list, delete and public download for the "media" bucket; uploads,
                 listing and deletes go through storage.objects as the caller, so the real
                 storage policies apply;
- everything else: the built site from --site (so the admin page is same-origin).

Seeds content/site.json through seed.py, creates admin@example.test / admin-pass (an admin) and
editor@example.test / editor-pass (signed-in, not an admin), and prints one JSON line with the
URL, keys and the database socket. Test-only: not for real data.
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import os
import re
import secrets
import signal
import sys
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qsl, unquote, urlsplit

import jwt
import psycopg

from tests.db.conftest import Cluster

SECRET = "local-e2e-jwt-secret-local-e2e-jwt-secret"
ANON_KEY = jwt.encode({"role": "anon", "iss": "local-e2e"}, SECRET, algorithm="HS256")
SERVICE_KEY = jwt.encode({"role": "service_role", "iss": "local-e2e"}, SECRET, algorithm="HS256")
ROLES = {"anon", "authenticated", "service_role"}
IDENT = re.compile(r"^[a-z_][a-z0-9_]*$")
RESERVED = {"select", "order", "limit", "offset", "on_conflict", "columns"}
PRIMARY_KEYS = {"sections": "key", "admins": "user_id"}


class HttpError(Exception):
    def __init__(self, status: int, body: dict[str, Any]):
        super().__init__(body.get("message", ""))
        self.status, self.body = status, body


def ident(name: str) -> str:
    if not IDENT.match(name):
        raise HttpError(400, {"code": "PGRST100", "message": f"bad identifier {name!r}"})
    return f'"{name}"'


class Project:
    def __init__(self, db_url: str, site: Path | None, media_dir: Path):
        self.db_url, self.site, self.media_dir = db_url, site, media_dir
        self.passwords: dict[str, tuple[str, str]] = {}  # email → (user id, password)
        self.refresh: dict[str, str] = {}  # refresh token → user id
        self.lock = threading.Lock()

    # ------------------------------------------------------------------ users
    def add_user(self, email: str, password: str, admin: bool) -> str:
        user_id = str(uuid.uuid4())
        with psycopg.connect(self.db_url, autocommit=True) as conn:
            conn.execute("insert into auth.users (id, email) values (%s, %s)", (user_id, email))
            if admin:
                conn.execute("insert into public.admins (user_id) values (%s)", (user_id,))
        self.passwords[email.lower()] = (user_id, password)
        return user_id

    def user_json(self, user_id: str) -> dict[str, Any]:
        email = next(e for e, (uid, _) in self.passwords.items() if uid == user_id)
        return {
            "id": user_id,
            "aud": "authenticated",
            "role": "authenticated",
            "email": email,
            "app_metadata": {"provider": "email", "providers": ["email"]},
            "user_metadata": {},
            "created_at": "2026-01-01T00:00:00Z",
            "email_confirmed_at": "2026-01-01T00:00:00Z",
        }

    def session(self, user_id: str) -> dict[str, Any]:
        now = int(time.time())
        claims = {
            "sub": user_id,
            "role": "authenticated",
            "aud": "authenticated",
            "exp": now + 3600,
            "iat": now,
            "session_id": str(uuid.uuid4()),
        }
        refresh = secrets.token_urlsafe(24)
        self.refresh[refresh] = user_id
        return {
            "access_token": jwt.encode(claims, SECRET, algorithm="HS256"),
            "token_type": "bearer",
            "expires_in": 3600,
            "expires_at": now + 3600,
            "refresh_token": refresh,
            "user": self.user_json(user_id),
        }

    # ------------------------------------------------------------------ database
    def as_role(self, claims: dict[str, Any], work):
        role = claims.get("role", "anon")
        if role not in ROLES:
            raise HttpError(401, {"code": "PGRST301", "message": "bad role"})
        try:
            with psycopg.connect(self.db_url) as conn:  # one transaction per request
                conn.execute(f'set local role "{role}"')
                conn.execute(
                    "select set_config('request.jwt.claims', %s, true)", (json.dumps(claims),)
                )
                return work(conn)
        except psycopg.Error as error:
            raise db_error(error, role) from error


def db_error(error: psycopg.Error, role: str) -> HttpError:
    code = error.sqlstate or "XX000"
    diag = error.diag
    body = {
        "code": code,
        "message": diag.message_primary or str(error),
        "details": diag.message_detail,
        "hint": diag.message_hint,
    }
    if code == "42501":
        return HttpError(401 if role == "anon" else 403, body)
    if code == "23505":
        return HttpError(409, body)
    if code.startswith(("22", "23")) or code == "P0001":
        return HttpError(400, body)
    return HttpError(500, body)


def where_clause(params: list[tuple[str, str]], alias: str) -> tuple[str, list[Any]]:
    parts, values = [], []
    for col, cond in params:
        if col in RESERVED:
            continue
        column = f"{alias}.{ident(col)}"
        negate = cond.startswith("not.")
        if negate:
            cond = cond[4:]
        op, _, raw = cond.partition(".")
        if op == "is":
            sql = f"{column} is {'null' if raw == 'null' else raw}"
        elif op == "in":
            items = [v.strip().strip('"') for v in raw.strip("()").split(",") if v.strip()]
            sql = f"{column}::text = any(%s)"
            values.append(items)
        elif op in ("eq", "neq", "gt", "gte", "lt", "lte"):
            sym = {"eq": "=", "neq": "<>", "gt": ">", "gte": ">=", "lt": "<", "lte": "<="}[op]
            sql = f"{column}::text {sym} %s"
            values.append(raw)
        else:
            raise HttpError(400, {"code": "PGRST100", "message": f"unsupported filter {cond}"})
        parts.append(f"not ({sql})" if negate else sql)
    return (" where " + " and ".join(parts)) if parts else "", values


def order_clause(order: str | None, alias: str) -> str:
    if not order:
        return ""
    terms = []
    for part in order.split(","):
        bits = part.split(".")
        term = f"{alias}.{ident(bits[0])}"
        if "desc" in bits[1:]:
            term += " desc"
        if "nullsfirst" in bits[1:]:
            term += " nulls first"
        if "nullslast" in bits[1:]:
            term += " nulls last"
        terms.append(term)
    return " order by " + ", ".join(terms)


def make_handler(project: Project):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *args):  # quiet
            pass

        # -------------------------------------------------------------- plumbing
        def send(
            self,
            status: int,
            body: Any = None,
            *,
            raw: bytes | None = None,
            content_type: str = "application/json",
            headers: dict | None = None,
        ) -> None:
            data = raw if raw is not None else (b"" if body is None else json.dumps(body).encode())
            self.send_response(status)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Expose-Headers", "*")
            self.send_header("Cache-Control", "no-store")
            if data:
                self.send_header("Content-Type", content_type)
            for k, v in (headers or {}).items():
                self.send_header(k, v)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if data and self.command != "HEAD":
                self.wfile.write(data)

        def body(self) -> bytes:
            length = int(self.headers.get("Content-Length") or 0)
            return self.rfile.read(length) if length else b""

        def json_body(self) -> Any:
            raw = self.body()
            return json.loads(raw) if raw else {}

        def claims(self) -> dict[str, Any]:
            token = (self.headers.get("Authorization") or "").removeprefix("Bearer ").strip()
            token = token or self.headers.get("apikey") or ""
            if not token:
                return {"role": "anon"}
            try:
                return jwt.decode(
                    token, SECRET, algorithms=["HS256"], options={"verify_aud": False}
                )
            except jwt.PyJWTError as error:
                raise HttpError(
                    401,
                    {
                        "code": "PGRST301",
                        "message": str(error),
                        "msg": "JWT expired" if "expired" in str(error) else "invalid JWT",
                    },
                ) from error

        def do_OPTIONS(self):
            self.send(
                204,
                headers={
                    "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS,HEAD",
                    "Access-Control-Allow-Headers": "*",
                    "Access-Control-Max-Age": "600",
                },
            )

        def dispatch(self):
            try:
                url = urlsplit(self.path)
                path = url.path
                query = parse_qsl(url.query, keep_blank_values=True)
                if path.startswith("/rest/v1/"):
                    return self.rest(path.removeprefix("/rest/v1/"), query)
                if path.startswith("/auth/v1/"):
                    return self.auth(path.removeprefix("/auth/v1/"), dict(query))
                if path.startswith("/storage/v1/"):
                    return self.storage(path.removeprefix("/storage/v1/"))
                if self.command in ("GET", "HEAD"):
                    return self.static(path)
                self.send(404, {"message": "not found"})
            except HttpError as error:
                self.send(error.status, error.body)
            except Exception as error:  # surface server bugs to the test, not a hang
                self.send(500, {"code": "XX000", "message": f"{type(error).__name__}: {error}"})

        do_GET = do_POST = do_PATCH = do_PUT = do_DELETE = do_HEAD = dispatch

        # -------------------------------------------------------------- static site
        def static(self, path: str):
            if not project.site:
                return self.send(404, {"message": "no site"})
            target = (project.site / unquote(path).lstrip("/")).resolve()
            if project.site.resolve() not in (target, *target.parents):
                return self.send(404, {"message": "not found"})
            if target.is_dir():
                if not path.endswith("/"):
                    return self.send(308, headers={"Location": path + "/"})
                target = target / "index.html"
            if not target.is_file():
                target = project.site / "404.html"
                status = 404
            else:
                status = 200
            ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
            self.send(status, raw=target.read_bytes(), content_type=ctype)

        # -------------------------------------------------------------- REST
        def rest(self, name: str, query: list[tuple[str, str]]):
            claims = self.claims()
            if name.startswith("rpc/"):
                return self.rpc(name.removeprefix("rpc/"), claims)
            table = ident(name)
            alias = "x"
            q = dict(query)
            prefer = self.headers.get("Prefer") or ""
            representation = "return=representation" in prefer
            where, values = where_clause(query, alias)

            if self.command in ("GET", "HEAD"):
                select = q.get("select", "*")
                cols = (
                    "*"
                    if select == "*"
                    else ", ".join(f"{alias}.{ident(c.strip())}" for c in select.split(","))
                )
                limit = f" limit {int(q['limit'])}" if q.get("limit") else ""
                offset = f" offset {int(q['offset'])}" if q.get("offset") else ""
                sql = (
                    f"select to_jsonb(r) from (select {cols} from public.{table} {alias}"
                    f"{where}{order_clause(q.get('order'), alias)}{limit}{offset}) r"
                )
                rows = project.as_role(
                    claims, lambda c: [r[0] for r in c.execute(sql, values).fetchall()]
                )
                return self.reply_rows(rows)

            if self.command == "POST":
                payload = self.json_body()
                items = payload if isinstance(payload, list) else [payload]
                conflict = q.get("on_conflict")
                merge = "resolution=merge-duplicates" in prefer

                def work(c):
                    out = []
                    for item in items:
                        cols = [ident(k) for k in item]
                        col_list = ", ".join(cols)
                        sql = (
                            f"insert into public.{table} as {alias} ({col_list}) "
                            f"select {col_list} from jsonb_populate_record("
                            f"null::public.{table}, %s::jsonb)"
                        )
                        if merge:
                            key = ident(conflict or PRIMARY_KEYS.get(name, "id"))
                            sets = ", ".join(f"{col} = excluded.{col}" for col in cols)
                            sql += f" on conflict ({key}) do update set {sets}"
                        sql += f" returning to_jsonb({alias})"
                        out.append(c.execute(sql, (json.dumps(item),)).fetchone()[0])
                    return out

                rows = project.as_role(claims, work)
                return self.send(201, rows if representation else None)

            if self.command == "PATCH":
                item = self.json_body()
                sets = ", ".join(f"{ident(k)} = p.{ident(k)}" for k in item)
                sql = (
                    f"update public.{table} as {alias} set {sets} from jsonb_populate_record("
                    f"null::public.{table}, %s::jsonb) p{where} returning to_jsonb({alias})"
                )
                rows = project.as_role(
                    claims,
                    lambda c: [
                        r[0] for r in c.execute(sql, [json.dumps(item), *values]).fetchall()
                    ],
                )
                return self.send(200 if representation else 204, rows if representation else None)

            if self.command == "DELETE":
                sql = f"delete from public.{table} as {alias}{where} returning to_jsonb({alias})"
                rows = project.as_role(
                    claims, lambda c: [r[0] for r in c.execute(sql, values).fetchall()]
                )
                return self.send(200 if representation else 204, rows if representation else None)

            self.send(405, {"message": "method not allowed"})

        def reply_rows(self, rows: list[Any]):
            if "vnd.pgrst.object" in (self.headers.get("Accept") or ""):
                if len(rows) != 1:
                    return self.send(
                        406,
                        {
                            "code": "PGRST116",
                            "details": f"{len(rows)} rows",
                            "message": "Cannot coerce the result to a single JSON object",
                        },
                    )
                return self.send(200, rows[0])
            return self.send(200, rows)

        def rpc(self, name: str, claims: dict[str, Any]):
            fn = ident(name)
            args = self.json_body() if self.command == "POST" else {}
            named = ", ".join(f"{ident(k)} => %s" for k in args)

            def work(c):
                row = c.execute(
                    "select proretset from pg_proc where proname = %s"
                    " and pronamespace = 'public'::regnamespace",
                    (name,),
                ).fetchone()
                if row is None:
                    raise HttpError(404, {"code": "PGRST202", "message": f"no function {name}"})
                if row[0]:
                    sql = f"select to_jsonb(r) from public.{fn}({named}) r"
                    return [r[0] for r in c.execute(sql, list(args.values())).fetchall()]
                sql = f"select to_jsonb(public.{fn}({named}))"
                return c.execute(sql, list(args.values())).fetchone()[0]

            self.send(200, project.as_role(claims, work))

        # -------------------------------------------------------------- auth
        def auth(self, name: str, q: dict[str, str]):
            if name == "token" and self.command == "POST":
                body = self.json_body()
                if q.get("grant_type") == "password":
                    found = project.passwords.get(str(body.get("email", "")).lower())
                    if not found or found[1] != body.get("password"):
                        return self.send(
                            400,
                            {
                                "code": "invalid_credentials",
                                "error_code": "invalid_credentials",
                                "msg": "Invalid login credentials",
                            },
                        )
                    return self.send(200, project.session(found[0]))
                if q.get("grant_type") == "refresh_token":
                    user_id = project.refresh.pop(body.get("refresh_token", ""), None)
                    if not user_id:
                        return self.send(
                            400, {"code": "refresh_token_not_found", "msg": "Invalid Refresh Token"}
                        )
                    return self.send(200, project.session(user_id))
            if name == "user" and self.command == "GET":
                claims = self.claims()
                if claims.get("role") != "authenticated":
                    return self.send(401, {"msg": "not signed in"})
                return self.send(200, project.user_json(claims["sub"]))
            if name == "logout":
                return self.send(204)
            if name == "admin/users":
                if self.claims().get("role") != "service_role":
                    return self.send(403, {"msg": "service role only"})
                return self.send(
                    200,
                    {"users": [project.user_json(uid) for uid, _ in project.passwords.values()]},
                )
            if name == ".well-known/jwks.json":
                return self.send(200, {"keys": []})
            self.send(404, {"msg": f"unsupported auth endpoint {name}"})

        # -------------------------------------------------------------- storage
        def storage(self, name: str):
            if name.startswith("object/public/") and self.command in ("GET", "HEAD"):
                bucket, _, obj = name.removeprefix("object/public/").partition("/")
                obj = unquote(obj)
                with psycopg.connect(project.db_url, autocommit=True) as conn:
                    row = conn.execute(
                        "select o.metadata from storage.objects o join storage.buckets b"
                        " on b.id = o.bucket_id where b.public and o.bucket_id = %s"
                        " and o.name = %s",
                        (bucket, obj),
                    ).fetchone()
                path = project.media_dir / obj
                if not row or not path.is_file():
                    return self.send(
                        400,
                        {"statusCode": "404", "error": "not_found", "message": "Object not found"},
                    )
                return self.send(
                    200,
                    raw=path.read_bytes(),
                    content_type=(row[0] or {}).get("mimetype", "application/octet-stream"),
                )

            claims = self.claims()
            if name.startswith("object/list/") and self.command == "POST":
                bucket = name.removeprefix("object/list/")
                body = self.json_body()
                column = ident(body.get("sortBy", {}).get("column", "name"))
                direction = "desc" if body.get("sortBy", {}).get("order") == "desc" else "asc"
                sql = (
                    "select to_jsonb(r) from (select id, name, created_at,"
                    " created_at as updated_at, created_at as last_accessed_at, metadata"
                    f" from storage.objects where bucket_id = %s order by {column} {direction}"
                    " limit %s offset %s) r"
                )
                rows = project.as_role(
                    claims,
                    lambda c: [
                        r[0]
                        for r in c.execute(
                            sql, (bucket, int(body.get("limit", 100)), int(body.get("offset", 0)))
                        ).fetchall()
                    ],
                )
                return self.send(200, rows)

            if name.startswith("object/") and self.command == "POST":
                bucket, _, obj = name.removeprefix("object/").partition("/")
                obj = unquote(obj)
                if not obj or ".." in obj.split("/"):
                    return self.send(400, {"statusCode": "400", "message": "bad object name"})
                data = self.body()
                mime = (self.headers.get("Content-Type") or "application/octet-stream").split(";")[
                    0
                ]
                with psycopg.connect(project.db_url, autocommit=True) as conn:
                    limit, allowed = conn.execute(
                        "select file_size_limit, allowed_mime_types from storage.buckets"
                        " where id = %s",
                        (bucket,),
                    ).fetchone() or (None, None)
                if limit is not None and len(data) > limit:
                    return self.send(
                        413,
                        {
                            "statusCode": "413",
                            "error": "Payload too large",
                            "message": "The object exceeded the maximum allowed size",
                        },
                    )
                if allowed and mime not in allowed:
                    return self.send(
                        415,
                        {
                            "statusCode": "415",
                            "error": "invalid_mime_type",
                            "message": f"mime type {mime} is not supported",
                        },
                    )
                meta = json.dumps({"size": len(data), "mimetype": mime})
                row = project.as_role(
                    claims,
                    lambda c: c.execute(
                        "insert into storage.objects (bucket_id, name, metadata)"
                        " values (%s, %s, %s::jsonb) returning id",
                        (bucket, obj, meta),
                    ).fetchone(),
                )
                target = project.media_dir / obj
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
                return self.send(200, {"Key": f"{bucket}/{obj}", "Id": str(row[0])})

            if name.startswith("object/") and self.command == "DELETE":
                bucket = name.removeprefix("object/")
                names = self.json_body().get("prefixes", [])
                rows = project.as_role(
                    claims,
                    lambda c: [
                        r[0]
                        for r in c.execute(
                            "delete from storage.objects o where bucket_id = %s and name = any(%s)"
                            " returning to_jsonb(o)",
                            (bucket, names),
                        ).fetchall()
                    ],
                )
                for r in rows:
                    (project.media_dir / r["name"]).unlink(missing_ok=True)
                return self.send(200, rows)

            self.send(404, {"message": f"unsupported storage endpoint {name}"})

    return Handler


class Stack:
    """A running stand-in: database cluster, users, vault secrets, HTTP server, seeded content."""

    def __init__(self, port: int = 0, site: Path | None = None, seed_content: bool = True):
        self.cluster = Cluster()
        self.db_url = self.cluster.start()
        media_dir = self.cluster.base / "media"
        media_dir.mkdir()
        self.project = Project(self.db_url, site.resolve() if site else None, media_dir)
        self.admin_id = self.project.add_user("admin@example.test", "admin-pass", admin=True)
        self.editor_id = self.project.add_user("editor@example.test", "editor-pass", admin=False)
        with psycopg.connect(self.db_url, autocommit=True) as conn:
            conn.execute(
                "insert into vault.secrets values ('github_token', 'ghp_local_test'),"
                " ('github_repo', 'ImtiazAhammad/ImtiazAhammad.github.io')"
            )
        self.server = ThreadingHTTPServer(("127.0.0.1", port), make_handler(self.project))
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        if seed_content:
            import seed  # needs the server running

            with _env(SUPABASE_URL=self.url, SUPABASE_SERVICE_ROLE_KEY=SERVICE_KEY):
                seed.run(seed.DEFAULT_SOURCE, replace=False, admin_email=None)

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.cluster.stop()


class _env:
    def __init__(self, **values: str):
        self.values, self.saved = values, {}

    def __enter__(self):
        for k, v in self.values.items():
            self.saved[k] = os.environ.get(k)
            os.environ[k] = v

    def __exit__(self, *exc):
        for k, v in self.saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Local Supabase stand-in for e2e tests")
    parser.add_argument("--port", type=int, default=3200)
    parser.add_argument("--site", type=Path, help="static site to serve (e.g. ../../out)")
    parser.add_argument("--no-seed", action="store_true")
    args = parser.parse_args(argv)

    stack = Stack(args.port, args.site, seed_content=not args.no_seed)
    # Stop cleanly (and delete the cluster) on Ctrl-C or kill.
    signal.signal(signal.SIGTERM, lambda *_: (_ for _ in ()).throw(KeyboardInterrupt))
    print(
        json.dumps(
            {
                "url": stack.url,
                "anon_key": ANON_KEY,
                "service_key": SERVICE_KEY,
                "db": stack.db_url,
                "media": str(stack.project.media_dir),
            }
        ),
        flush=True,
    )
    try:
        threading.Event().wait()
    except KeyboardInterrupt:
        pass
    finally:
        stack.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
