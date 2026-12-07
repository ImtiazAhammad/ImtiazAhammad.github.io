"""request_publish(): admin-only, rate limited, calls GitHub with the Vault token."""

import psycopg
import pytest

pytestmark = pytest.mark.db


def configure(connect, token="ghp_test", repo="owner/site"):
    db = connect()
    db.execute("insert into vault.secrets (name, secret) values ('github_token', %s)", (token,))
    db.execute("insert into vault.secrets (name, secret) values ('github_repo', %s)", (repo,))


@pytest.mark.parametrize("role", ["anon", "authenticated"])
def test_non_admins_cannot_publish(connect, make_user, role):
    configure(connect)
    db = connect(role, make_user() if role == "authenticated" else None)
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        db.execute("select public.request_publish()")
    assert connect().execute("select count(*) from net.calls").fetchone()[0] == 0


def test_admin_publish_calls_github_dispatch(connect, make_user):
    configure(connect)
    admin_id = make_user(admin=True)
    deploy_id = (
        connect("authenticated", admin_id).execute("select public.request_publish()").fetchone()[0]
    )

    url, body, headers = connect().execute("select url, body, headers from net.calls").fetchone()
    assert url == "https://api.github.com/repos/owner/site/dispatches"
    assert body == {"event_type": "publish", "client_payload": {"deploy_id": deploy_id}}
    assert headers["Authorization"] == "Bearer ghp_test"
    assert headers["Accept"] == "application/vnd.github+json"

    status, requested_by, request_id = (
        connect()
        .execute(
            "select status, requested_by::text, request_id from public.deploys where id = %s",
            (deploy_id,),
        )
        .fetchone()
    )
    assert (status, requested_by) == ("requested", admin_id)
    assert request_id is not None


def test_second_publish_within_two_minutes_is_refused(connect, make_user):
    configure(connect)
    admin = connect("authenticated", make_user(admin=True))
    admin.execute("select public.request_publish()")
    with pytest.raises(psycopg.errors.RaiseException, match="less than 2 minutes"):
        admin.execute("select public.request_publish()")
    connect().execute("update public.deploys set requested_at = now() - interval '3 minutes'")
    admin.execute("select public.request_publish()")
    assert connect().execute("select count(*) from public.deploys").fetchone()[0] == 2


def test_publish_without_vault_secrets_explains_setup(connect, make_user):
    admin = connect("authenticated", make_user(admin=True))
    with pytest.raises(psycopg.errors.RaiseException, match="not set up"):
        admin.execute("select public.request_publish()")
    assert connect().execute("select count(*) from public.deploys").fetchone()[0] == 0


def test_token_is_not_readable_by_the_admin(connect, make_user):
    configure(connect)
    admin = connect("authenticated", make_user(admin=True))
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        admin.execute("select * from vault.decrypted_secrets")
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        admin.execute("select * from net.calls")


def test_dispatch_result_reports_github_answer(connect, make_user):
    configure(connect)
    admin_id = make_user(admin=True)
    admin = connect("authenticated", admin_id)
    deploy_id = admin.execute("select public.request_publish()").fetchone()[0]
    assert (
        admin.execute("select * from public.publish_dispatch_result(%s)", (deploy_id,)).fetchall()
        == []
    )
    request_id = connect().execute("select request_id from public.deploys").fetchone()[0]
    connect().execute("insert into net._http_response values (%s, 401, null)", (request_id,))
    assert admin.execute(
        "select * from public.publish_dispatch_result(%s)", (deploy_id,)
    ).fetchall() == [(401, None)]
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        connect("authenticated", make_user()).execute(
            "select * from public.publish_dispatch_result(%s)", (deploy_id,)
        )
