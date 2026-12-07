"""fetch.py: fallbacks, media download, path safety."""

import json

import pytest

import fetch
import seed
from tests.fake_rest import FakeSupabase


def site_path(workdir):
    return workdir / "content" / "site.json"


def run(fake, workdir, **kw):
    return fetch.run(site_path(workdir), workdir / "public", transport=fake.transport(), **kw)


def seeded(workdir):
    fake = FakeSupabase()
    seed.run(site_path(workdir), replace=False, admin_email=None, transport=fake.transport())
    return fake


def test_missing_env_keeps_committed_content(workdir, monkeypatch, capsys):
    for name in (
        "SUPABASE_URL",
        "SUPABASE_ANON_KEY",
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    ):
        monkeypatch.delenv(name, raising=False)
    before = site_path(workdir).read_text()
    assert fetch.run(site_path(workdir), workdir / "public") == 0
    assert site_path(workdir).read_text() == before
    assert "using the committed content/site.json" in capsys.readouterr().err


def test_outage_fails_the_build_instead_of_deploying_stale_content(workdir, supabase_env):
    # A publish (or the daily build) must not ship the older committed copy: failing keeps the
    # current site live on GitHub Pages and marks the publish failed.
    fake = seeded(workdir)
    fake.fail_with = 503
    before = site_path(workdir).read_text()
    assert run(fake, workdir) == 1
    assert site_path(workdir).read_text() == before


def test_unseeded_project_keeps_committed_content_unless_strict(workdir, supabase_env):
    before = site_path(workdir).read_text()
    assert run(FakeSupabase(), workdir) == 0
    assert site_path(workdir).read_text() == before
    assert run(FakeSupabase(), workdir, strict=True) == 1


def test_invalid_database_content_fails_and_keeps_file(workdir, supabase_env):
    fake = seeded(workdir)
    fake.tables["experiences"][0]["tag_color"] = "purple"
    before = site_path(workdir).read_text()
    assert run(fake, workdir) == 1
    assert site_path(workdir).read_text() == before


def test_github_annotations_in_actions(workdir, supabase_env, monkeypatch, capsys):
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    fake = seeded(workdir)
    fake.fail_with = 500
    run(fake, workdir)
    assert "::error title=Content::" in capsys.readouterr().err
    run(FakeSupabase(), workdir)  # not seeded: a warning, not an error
    assert "::warning title=Content::" in capsys.readouterr().err


def test_media_files_are_downloaded(workdir, supabase_env):
    fake = seeded(workdir)
    fake.tables["projects"][0]["image"] = "/media/projects/new shot.png"
    hero = next(s for s in fake.tables["sections"] if s["key"] == "hero")
    hero["data"] = {**hero["data"], "photo": "/media/hero.webp"}
    fake.files = {"projects/new shot.png": b"png-bytes", "hero.webp": b"webp-bytes"}
    assert run(fake, workdir) == 0
    assert (workdir / "public/media/projects/new shot.png").read_bytes() == b"png-bytes"
    assert (workdir / "public/media/hero.webp").read_bytes() == b"webp-bytes"
    requested = {r.url.raw_path.decode() for r in fake.requests if "/storage/" in r.url.path}
    assert "/storage/v1/object/public/media/projects/new%20shot.png" in requested
    assert json.loads(site_path(workdir).read_text())["hero"]["photo"] == "/media/hero.webp"


def test_missing_media_file_fails_and_keeps_file(workdir, supabase_env):
    fake = seeded(workdir)
    fake.tables["projects"][0]["image"] = "/media/gone.png"
    before = site_path(workdir).read_text()
    assert run(fake, workdir) == 1
    assert site_path(workdir).read_text() == before


@pytest.mark.parametrize("bad", ["/media/../../etc/passwd", "/media/../secret.json"])
def test_media_paths_cannot_escape_public_media(workdir, bad):
    with pytest.raises(ValueError, match="escapes"):
        fetch.local_media_path(workdir / "public", bad)


def test_media_paths_found_anywhere(site):
    site = json.loads(json.dumps(site))
    site["aboutMe"]["paragraphs"].append("/media/not-really-a-path-but-counted.png")
    site["skillGroups"][0]["skills"][0]["icon"] = "/media/icons/torch.svg"
    assert set(fetch.media_paths(site)) == {
        "/media/not-really-a-path-but-counted.png",
        "/media/icons/torch.svg",
    }


def test_dotenv_fills_missing_values_only(tmp_path, monkeypatch):
    import supa

    (tmp_path / ".env").write_text(
        '# comment\nSUPABASE_URL="https://x.supabase.co"\nexport KEEP=from-file\n'
    )
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.setenv("KEEP", "from-env")
    supa.load_dotenv(tmp_path / ".env")
    import os

    assert os.environ["SUPABASE_URL"] == "https://x.supabase.co"
    assert os.environ["KEEP"] == "from-env"
