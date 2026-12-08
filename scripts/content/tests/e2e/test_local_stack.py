"""Scripts and access rules end to end, over HTTP, against the local Supabase stand-in."""

import json

import httpx
import psycopg
import pytest

import fetch
import mark_deploy
from tests.e2e.local_supabase import ANON_KEY, SERVICE_KEY, Stack

pytestmark = pytest.mark.db


@pytest.fixture(scope="module")
def stack():
    s = Stack()
    yield s
    s.close()


def sign_in(stack, email, password):
    r = httpx.post(
        f"{stack.url}/auth/v1/token",
        params={"grant_type": "password"},
        json={"email": email, "password": password},
        headers={"apikey": ANON_KEY},
    )
    r.raise_for_status()
    return r.json()["access_token"]


def api(stack, token=ANON_KEY):
    return httpx.Client(
        base_url=stack.url, headers={"apikey": ANON_KEY, "Authorization": f"Bearer {token}"}
    )


def test_fetch_over_http_reproduces_site_json(stack, workdir, monkeypatch, site):
    monkeypatch.setenv("SUPABASE_URL", stack.url)
    monkeypatch.setenv("SUPABASE_ANON_KEY", ANON_KEY)
    assert fetch.run(workdir / "content" / "site.json", workdir / "public", strict=True) == 0
    assert json.loads((workdir / "content" / "site.json").read_text()) == site


def test_hidden_row_never_reaches_the_build(stack, workdir, monkeypatch):
    token = sign_in(stack, "admin@example.test", "admin-pass")
    with api(stack, token) as admin:
        first = admin.get("/rest/v1/projects", params={"order": "sort_order.asc"}).json()[0]
        admin.patch(
            "/rest/v1/projects", params={"id": f"eq.{first['id']}"}, json={"visible": False}
        ).raise_for_status()
    try:
        monkeypatch.setenv("SUPABASE_URL", stack.url)
        monkeypatch.setenv("SUPABASE_ANON_KEY", ANON_KEY)
        fetch.run(workdir / "content" / "site.json", workdir / "public", strict=True)
        titles = [
            p["title"] for p in json.loads((workdir / "content/site.json").read_text())["projects"]
        ]
        assert first["title"] not in titles and len(titles) == 4
    finally:
        with api(stack, token) as admin:
            admin.patch(
                "/rest/v1/projects", params={"id": f"eq.{first['id']}"}, json={"visible": True}
            ).raise_for_status()


def test_non_admin_and_anon_writes_are_refused_over_http(stack):
    editor = sign_in(stack, "editor@example.test", "editor-pass")
    with api(stack) as anon:
        r = anon.post("/rest/v1/projects", json={"title": "x", "description": "y"})
        assert r.status_code == 401 and r.json()["code"] == "42501"
    with api(stack, editor) as user:
        r = user.post("/rest/v1/projects", json={"title": "x", "description": "y"})
        assert r.status_code == 403
        r = user.post("/rest/v1/rpc/request_publish", json={})
        assert r.status_code == 403
        r = user.post(
            "/storage/v1/object/media/x.png", content=b"x", headers={"Content-Type": "image/png"}
        )
        assert r.status_code == 403


def test_admin_upload_publish_and_deploy_status(stack, monkeypatch):
    token = sign_in(stack, "admin@example.test", "admin-pass")
    with api(stack, token) as admin:
        up = admin.post(
            "/storage/v1/object/media/shot.png",
            content=b"\x89PNG",
            headers={"Content-Type": "image/png"},
        )
        assert up.status_code == 200, up.text
        assert (
            httpx.get(f"{stack.url}/storage/v1/object/public/media/shot.png").content == b"\x89PNG"
        )
        bad = admin.post(
            "/storage/v1/object/media/x.exe",
            content=b"MZ",
            headers={"Content-Type": "application/x-msdownload"},
        )
        assert bad.status_code == 415
        deploy_id = admin.post("/rest/v1/rpc/request_publish", json={}).json()
        again = admin.post("/rest/v1/rpc/request_publish", json={})
        assert again.status_code == 400 and "2 minutes" in again.json()["message"]

    monkeypatch.setenv("SUPABASE_URL", stack.url)
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", SERVICE_KEY)
    mark_deploy.run(deploy_id, "live", "https://github.com/x/actions/runs/9", None)
    with psycopg.connect(stack.db_url) as conn:
        status, url = conn.execute(
            "select status, run_url from public.deploys where id = %s", (deploy_id,)
        ).fetchone()
        call = conn.execute("select url from net.calls").fetchone()[0]
    assert (status, url) == ("live", "https://github.com/x/actions/runs/9")
    assert call.endswith("/repos/ImtiazAhammad/ImtiazAhammad.github.io/dispatches")
