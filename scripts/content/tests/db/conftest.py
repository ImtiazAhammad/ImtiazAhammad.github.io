"""A private, throwaway PostgreSQL cluster for testing the migrations and access rules.

Uses the PostgreSQL server binaries already on the machine (no Docker, no root): a fresh cluster
is initialised in a temp directory, listens on a unix socket only, and is deleted afterwards.
"""

from __future__ import annotations

import shutil
import subprocess
import tempfile
import uuid
from collections.abc import Callable, Iterator
from pathlib import Path

import psycopg
import pytest

ROOT = Path(__file__).resolve().parents[4]
MIGRATIONS = ROOT / "supabase" / "migrations"
BOOTSTRAP = Path(__file__).with_name("bootstrap.sql")
# pg_net is not installable here; bootstrap.sql provides a stand-in `net` schema instead.
SKIP_STATEMENTS = ("create extension if not exists pg_net;",)


def pg_bin() -> Path | None:
    for candidate in sorted(Path("/usr/lib/postgresql").glob("*/bin"), reverse=True):
        if (candidate / "initdb").exists():
            return candidate
    found = shutil.which("initdb")
    return Path(found).parent if found else None


def migration_sql() -> list[str]:
    out = []
    for path in sorted(MIGRATIONS.glob("*.sql")):
        sql = path.read_text()
        for statement in SKIP_STATEMENTS:
            sql = sql.replace(statement, "")
        out.append(sql)
    return out


class Cluster:
    def __init__(self) -> None:
        bin_dir = pg_bin()
        if bin_dir is None:
            pytest.skip("PostgreSQL server binaries (initdb, pg_ctl) not found")
        self.bin = bin_dir
        self.base = Path(tempfile.mkdtemp(prefix="portfolio-pg-"))
        self.data, self.sock = self.base / "data", self.base / "sock"
        self.sock.mkdir()

    def start(self) -> str:
        subprocess.run(
            [self.bin / "initdb", "-D", self.data, "-A", "trust", "-U", "postgres", "--no-sync"],
            check=True,
            capture_output=True,
        )
        options = f"-c listen_addresses='' -c unix_socket_directories={self.sock} -c fsync=off"
        subprocess.run(
            [
                self.bin / "pg_ctl",
                "-D",
                self.data,
                "-o",
                options,
                "-w",
                "-l",
                self.base / "pg.log",
                "start",
            ],
            check=True,
            capture_output=True,
        )
        url = f"host={self.sock} user=postgres dbname=postgres"
        with psycopg.connect(url, autocommit=True) as conn:
            conn.execute(BOOTSTRAP.read_text())
            for sql in migration_sql():
                conn.execute(sql)
        return url

    def stop(self) -> None:
        subprocess.run(
            [self.bin / "pg_ctl", "-D", self.data, "-m", "immediate", "stop"], capture_output=True
        )
        shutil.rmtree(self.base, ignore_errors=True)


@pytest.fixture(scope="session")
def pg_url() -> Iterator[str]:
    cluster = Cluster()
    try:
        yield cluster.start()
    finally:
        cluster.stop()


Connect = Callable[..., psycopg.Connection]


@pytest.fixture
def connect(pg_url: str) -> Iterator[Connect]:
    """connect(role="postgres", user_id=None): autocommit connection acting as a Supabase role."""
    opened: list[psycopg.Connection] = []

    def _connect(role: str = "postgres", user_id: str | None = None) -> psycopg.Connection:
        conn = psycopg.connect(pg_url, autocommit=True)
        opened.append(conn)
        if role != "postgres":
            conn.execute(f'set role "{role}"')
        conn.execute("select set_config('request.jwt.claim.sub', %s, false)", (user_id or "",))
        return conn

    yield _connect
    for conn in opened:
        conn.close()


@pytest.fixture
def make_user(connect: Connect) -> Callable[..., str]:
    """make_user(admin=False) → a new auth user id, optionally listed in public.admins."""

    def _make(admin: bool = False) -> str:
        user_id = str(uuid.uuid4())
        db = connect()
        db.execute(
            "insert into auth.users (id, email) values (%s, %s)",
            (user_id, f"{user_id}@example.test"),
        )
        if admin:
            db.execute("insert into public.admins (user_id) values (%s)", (user_id,))
        return user_id

    return _make


@pytest.fixture(autouse=True)
def _clean(request: pytest.FixtureRequest) -> None:
    """Empty every content table, the publish log and the stand-ins before each test."""
    if "pg_url" not in request.fixturenames and "connect" not in request.fixturenames:
        return
    url = request.getfixturevalue("pg_url")
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute(
            "truncate public.sections, public.stats, public.projects, public.experiences,"
            " public.testimonials, public.skill_groups, public.skills, public.deploys,"
            " public.admins, auth.users, storage.objects, vault.secrets, net.calls,"
            " net._http_response cascade"
        )
