"""Access rules: visitors read visible content only; only admins write or see hidden rows."""

import psycopg
import pytest
from psycopg.types.json import Json

pytestmark = pytest.mark.db

LISTS = {
    "stats": "insert into public.stats (label, value, visible) values (%s, 1, %s)",
    "projects": "insert into public.projects (title, description, visible) values (%s, 'd', %s)",
    "experiences": "insert into public.experiences (period, role, company, visible)"
    " values ('p', %s, 'c', %s)",
    "testimonials": "insert into public.testimonials (quote, name, visible) values ('q', %s, %s)",
    "skill_groups": "insert into public.skill_groups (title, visible) values (%s, %s)",
}
NAME_COLUMN = {
    "stats": "label",
    "projects": "title",
    "experiences": "role",
    "testimonials": "name",
    "skill_groups": "title",
}


def seed_two(db, table):
    db.execute(LISTS[table], ("shown", True))
    db.execute(LISTS[table], ("hidden", False))


@pytest.mark.parametrize("table", LISTS)
def test_visitors_see_only_visible_rows(connect, table):
    seed_two(connect(), table)
    rows = connect("anon").execute(f"select {NAME_COLUMN[table]} from public.{table}").fetchall()
    assert rows == [("shown",)]


@pytest.mark.parametrize("table", LISTS)
def test_signed_in_non_admin_sees_only_visible_rows(connect, make_user, table):
    seed_two(connect(), table)
    user = make_user()
    rows = (
        connect("authenticated", user)
        .execute(f"select {NAME_COLUMN[table]} from public.{table}")
        .fetchall()
    )
    assert rows == [("shown",)]


@pytest.mark.parametrize("table", LISTS)
def test_admin_sees_hidden_rows(connect, make_user, table):
    seed_two(connect(), table)
    admin = make_user(admin=True)
    rows = (
        connect("authenticated", admin)
        .execute(f"select {NAME_COLUMN[table]} from public.{table} order by 1")
        .fetchall()
    )
    assert rows == [("hidden",), ("shown",)]


def test_hidden_skills_are_not_public(connect):
    db = connect()
    shown = db.execute(
        "insert into public.skill_groups (title) values ('g') returning id"
    ).fetchone()[0]
    db.execute("insert into public.skills (group_id, name) values (%s, 'a')", (shown,))
    db.execute(
        "insert into public.skills (group_id, name, visible) values (%s, 'b', false)", (shown,)
    )
    rows = connect("anon").execute("select name from public.skills").fetchall()
    assert rows == [("a",)]


@pytest.mark.parametrize("role", ["anon", "authenticated"])
@pytest.mark.parametrize("table", LISTS)
def test_non_admins_cannot_insert(connect, make_user, role, table):
    user = make_user() if role == "authenticated" else None
    db = connect(role, user)
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute(LISTS[table], ("x", True))


@pytest.mark.parametrize("table", LISTS)
def test_non_admin_update_and_delete_touch_nothing(connect, make_user, table):
    seed_two(connect(), table)
    user = connect("authenticated", make_user())
    col = NAME_COLUMN[table]
    user.execute(f"update public.{table} set {col} = 'pwned'")
    user.execute(f"delete from public.{table}")
    rows = connect().execute(f"select {col} from public.{table} order by 1").fetchall()
    assert rows == [("hidden",), ("shown",)]


def test_anon_cannot_update_or_delete(connect):
    seed_two(connect(), "projects")
    anon = connect("anon")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        anon.execute("update public.projects set title = 'x'")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        anon.execute("delete from public.projects")


@pytest.mark.parametrize("table", LISTS)
def test_admin_full_crud(connect, make_user, table):
    admin = connect("authenticated", make_user(admin=True))
    col = NAME_COLUMN[table]
    admin.execute(LISTS[table], ("new", False))
    admin.execute(f"update public.{table} set {col} = 'renamed', sort_order = 5")
    assert admin.execute(f"select {col}, sort_order from public.{table}").fetchall() == [
        ("renamed", 5)
    ]
    admin.execute(f"delete from public.{table}")
    assert admin.execute(f"select count(*) from public.{table}").fetchone()[0] == 0


def test_sections_public_read_admin_write(connect, make_user):
    connect().execute(
        "insert into public.sections (key, data) values ('hero', %s)", (Json({"titleMain": "AI"}),)
    )
    assert connect("anon").execute("select data->>'titleMain' from public.sections").fetchone() == (
        "AI",
    )
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        connect("anon").execute("update public.sections set data = '{}'")
    user = connect("authenticated", make_user())
    user.execute("update public.sections set data = '{}'")  # silently matches no row
    admin = connect("authenticated", make_user(admin=True))
    admin.execute("""update public.sections set data = '{"titleMain": "ML"}' where key = 'hero'""")
    assert connect().execute("select data->>'titleMain' from public.sections").fetchone() == ("ML",)


def test_admins_table_shows_only_own_row_and_is_read_only(connect, make_user):
    a, b = make_user(admin=True), make_user(admin=True)
    db = connect("authenticated", a)
    assert db.execute("select user_id::text from public.admins").fetchall() == [(a,)]
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute("insert into public.admins (user_id) values (%s)", (b,))
    plain = make_user()
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        connect("authenticated", plain).execute(
            "insert into public.admins (user_id) values (%s)", (plain,)
        )


def test_anon_cannot_read_admins_deploys_or_state(connect):
    anon = connect("anon")
    for table in ("admins", "deploys", "content_state"):
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            anon.execute(f"select * from public.{table}")


def test_deploys_and_state_visible_to_admins_only(connect, make_user):
    connect().execute("insert into public.deploys (status) values ('live')")
    plain = connect("authenticated", make_user())
    assert plain.execute("select count(*) from public.deploys").fetchone()[0] == 0
    assert plain.execute("select count(*) from public.content_state").fetchone()[0] == 0
    admin = connect("authenticated", make_user(admin=True))
    assert admin.execute("select count(*) from public.deploys").fetchone()[0] == 1
    assert admin.execute("select count(*) from public.content_state").fetchone()[0] == 1
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        admin.execute("insert into public.deploys (status) values ('live')")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        admin.execute("update public.deploys set status = 'failed'")
