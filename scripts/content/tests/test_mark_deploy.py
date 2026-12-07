import mark_deploy
from tests.fake_rest import FakeSupabase


def test_marks_status_and_finish_time(supabase_env):
    fake = FakeSupabase(tables={"deploys": [{"id": 7, "status": "requested"}]})
    mark_deploy.run(7, "live", "https://github.com/x/actions/runs/1", None, fake.transport())
    row = fake.tables["deploys"][0]
    assert row["status"] == "live" and row["run_url"].endswith("/runs/1")
    assert row["finished_at"]


def test_building_has_no_finish_time(supabase_env):
    fake = FakeSupabase(tables={"deploys": [{"id": 7, "status": "requested"}]})
    mark_deploy.run(7, "building", None, None, fake.transport())
    assert "finished_at" not in fake.tables["deploys"][0]


def test_non_publish_runs_and_missing_secrets_never_fail(monkeypatch, capsys):
    assert mark_deploy.main(["--deploy-id", "", "--status", "live"]) == 0
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    assert mark_deploy.main(["--deploy-id", "3", "--status", "failed"]) == 0
    assert "could not record deploy status" in capsys.readouterr().err
