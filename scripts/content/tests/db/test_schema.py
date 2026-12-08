"""Table checks and the "content changed" marker."""

import time

import psycopg
import pytest
from psycopg.types.json import Json

pytestmark = pytest.mark.db


@pytest.mark.parametrize(
    "sql",
    [
        "insert into public.projects (title, description) values ('  ', 'd')",
        "insert into public.projects (title, description, accent) values ('t', 'd', 'blue')",
        "insert into public.experiences (period, role, company, tag_color)"
        " values ('p', 'r', 'c', 'red')",
        "insert into public.stats (label, value) values ('l', -1)",
        "insert into public.testimonials (quote, name) values ('', 'n')",
        "insert into public.skill_groups (title) values ('')",
    ],
)
def test_checks_reject_bad_rows(connect, sql):
    with pytest.raises(psycopg.errors.CheckViolation):
        connect().execute(sql)


def test_sections_only_known_keys_and_objects(connect):
    db = connect()
    with pytest.raises(psycopg.errors.CheckViolation):
        db.execute("insert into public.sections (key, data) values ('blog', '{}')")
    with pytest.raises(psycopg.errors.CheckViolation):
        db.execute("insert into public.sections (key, data) values ('hero', '[]')")
    db.execute("insert into public.sections (key, data) values ('hero', %s)", (Json({}),))


def test_skills_need_a_group_and_go_with_it(connect):
    db = connect()
    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        db.execute("insert into public.skills (group_id, name) values (gen_random_uuid(), 'x')")
    gid = db.execute(
        "insert into public.skill_groups (title) values ('g') returning id"
    ).fetchone()[0]
    db.execute("insert into public.skills (group_id, name) values (%s, 'x')", (gid,))
    db.execute("delete from public.skill_groups")
    assert db.execute("select count(*) from public.skills").fetchone()[0] == 0


def test_updated_at_moves_on_update(connect):
    db = connect()
    pid, before = db.execute(
        "insert into public.projects (title, description) values ('t', 'd')"
        " returning id, updated_at"
    ).fetchone()
    time.sleep(0.01)
    after = db.execute(
        "update public.projects set title = 'u' where id = %s returning updated_at", (pid,)
    ).fetchone()[0]
    assert after > before


@pytest.mark.parametrize(
    "sql",
    [
        "insert into public.testimonials (quote, name) values ('q', 'n')",
        "update public.stats set label = 'z'",
        "delete from public.projects",
    ],
)
def test_any_write_bumps_content_changed_at(connect, sql):
    db = connect()
    db.execute("insert into public.stats (label, value) values ('a', 1)")
    db.execute("insert into public.projects (title, description) values ('t', 'd')")
    before = db.execute("select changed_at from public.content_state").fetchone()[0]
    time.sleep(0.01)
    # a new transaction, so now() differs
    db.execute(sql)
    after = db.execute("select changed_at from public.content_state").fetchone()[0]
    assert after > before
