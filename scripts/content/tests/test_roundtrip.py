"""seed.py then fetch.py reproduces content/site.json exactly, and visibility/order apply."""

import json

import pytest

import fetch
import seed
from tests.fake_rest import FakeSupabase


def run_seed(fake, workdir, **kw):
    return seed.run(
        workdir / "content" / "site.json",
        replace=kw.get("replace", False),
        admin_email=kw.get("admin_email"),
        transport=fake.transport(),
    )


def run_fetch(fake, workdir, **kw):
    return fetch.run(
        workdir / "content" / "site.json", workdir / "public", transport=fake.transport(), **kw
    )


def read(workdir):
    return json.loads((workdir / "content" / "site.json").read_text())


def test_seed_then_fetch_is_lossless(workdir, supabase_env, site):
    fake = FakeSupabase()
    run_seed(fake, workdir)
    # Start from a stale copy, so equality proves fetch rebuilt the file from the database.
    stale = json.loads(json.dumps(site))
    stale["hero"]["titleMain"] = "STALE"
    stale["projects"] = []
    (workdir / "content" / "site.json").write_text(json.dumps(stale))
    assert run_fetch(fake, workdir) == 0
    assert read(workdir) == site


def test_fetch_honours_visibility_and_sort_order(workdir, supabase_env, site):
    fake = FakeSupabase()
    run_seed(fake, workdir)
    projects = fake.tables["projects"]
    projects[0]["visible"] = False
    projects[1]["sort_order"] = 999
    run_fetch(fake, workdir)
    titles = [p["title"] for p in read(workdir)["projects"]]
    expected = [p["title"] for p in site["projects"][2:]] + [site["projects"][1]["title"]]
    assert titles == expected


def test_hidden_skills_and_groups_are_left_out(workdir, supabase_env, site):
    fake = FakeSupabase()
    run_seed(fake, workdir)
    fake.tables["skill_groups"][0]["visible"] = False
    first_skill_of_second_group = next(
        s for s in fake.tables["skills"] if s["group_id"] == fake.tables["skill_groups"][1]["id"]
    )
    first_skill_of_second_group["visible"] = False
    run_fetch(fake, workdir)
    groups = read(workdir)["skillGroups"]
    assert [g["title"] for g in groups] == [g["title"] for g in site["skillGroups"][1:]]
    assert groups[0]["skills"] == site["skillGroups"][1]["skills"][1:]


def test_fetch_asks_for_visible_rows_only(workdir, supabase_env):
    fake = FakeSupabase()
    run_seed(fake, workdir)
    fake.requests.clear()
    run_fetch(fake, workdir)
    list_reads = [r for r in fake.requests if r.url.path.split("/")[-1] != "sections"]
    assert list_reads and all(r.url.params.get("visible") == "eq.true" for r in list_reads)
    assert all(r.headers["apikey"] == "anon-key" for r in fake.requests)


def test_seed_refuses_existing_content_without_replace(workdir, supabase_env):
    fake = FakeSupabase()
    run_seed(fake, workdir)
    with pytest.raises(seed.SeedError, match="already has content"):
        run_seed(fake, workdir)
    run_seed(fake, workdir, replace=True)
    assert len(fake.tables["projects"]) == 5
    assert len(fake.tables["sections"]) == 9
    assert len(fake.tables["skills"]) == sum(len(g["skills"]) for g in read(workdir)["skillGroups"])


def test_seed_uses_service_key_and_makes_admin(workdir, supabase_env):
    fake = FakeSupabase(users=[{"id": "u-1", "email": "Owner@Example.com"}])
    run_seed(fake, workdir, admin_email="owner@example.com")
    assert [a["user_id"] for a in fake.tables["admins"]] == ["u-1"]
    assert all(r.headers["apikey"] == "service-key" for r in fake.requests)


def test_seed_unknown_admin_email(workdir, supabase_env):
    fake = FakeSupabase(users=[])
    with pytest.raises(seed.SeedError, match="no user with email"):
        run_seed(fake, workdir, admin_email="nobody@example.com")
