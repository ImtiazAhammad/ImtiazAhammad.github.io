"""The media bucket: public files, admin-only writes."""

import psycopg
import pytest

pytestmark = pytest.mark.db

INSERT = "insert into storage.objects (bucket_id, name) values (%s, %s)"


def test_bucket_is_public_and_allows_site_file_types(connect):
    public, limit, mimes = (
        connect()
        .execute(
            "select public, file_size_limit, allowed_mime_types"
            " from storage.buckets where id = 'media'"
        )
        .fetchone()
    )
    assert public is True
    assert limit == 50 * 1024 * 1024
    assert {"image/png", "image/webp", "application/pdf", "video/mp4"} <= set(mimes)


@pytest.mark.parametrize("role", ["anon", "authenticated"])
def test_non_admins_cannot_upload(connect, make_user, role):
    db = connect(role, make_user() if role == "authenticated" else None)
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute(INSERT, ("media", "x.png"))


def test_admin_can_upload_list_and_delete_in_media_only(connect, make_user):
    connect().execute("insert into storage.buckets (id, name) values ('other', 'other')")
    admin = connect("authenticated", make_user(admin=True))
    admin.execute(INSERT, ("media", "projects/a.png"))
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        admin.execute(INSERT, ("other", "a.png"))
    assert admin.execute("select name from storage.objects").fetchall() == [("projects/a.png",)]
    admin.execute("delete from storage.objects where name = 'projects/a.png'")
    assert connect().execute("select count(*) from storage.objects").fetchone()[0] == 0


def test_non_admin_cannot_list_or_delete(connect, make_user):
    connect().execute(INSERT, ("media", "a.png"))
    user = connect("authenticated", make_user())
    assert user.execute("select count(*) from storage.objects").fetchone()[0] == 0
    user.execute("delete from storage.objects")
    assert connect().execute("select count(*) from storage.objects").fetchone()[0] == 1
