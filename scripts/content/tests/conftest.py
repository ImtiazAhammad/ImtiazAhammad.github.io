import json
import shutil
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
SITE_JSON = ROOT / "content" / "site.json"


@pytest.fixture
def site() -> dict:
    return json.loads(SITE_JSON.read_text(encoding="utf-8"))


@pytest.fixture
def workdir(tmp_path: Path) -> Path:
    """A copy of content/site.json and an empty public/ in a temp dir."""
    (tmp_path / "content").mkdir()
    shutil.copy(SITE_JSON, tmp_path / "content" / "site.json")
    (tmp_path / "public").mkdir()
    return tmp_path


@pytest.fixture
def supabase_env(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "anon-key")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-key")
    monkeypatch.delenv("GITHUB_ACTIONS", raising=False)
