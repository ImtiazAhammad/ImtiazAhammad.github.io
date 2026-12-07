"""Record a publish's progress in the `deploys` table, for the admin dashboard.

    uv run --project scripts/content python scripts/content/mark_deploy.py \\
      --deploy-id 12 --status live --run-url https://github.com/…/actions/runs/…

Called by the GitHub workflow with the service-role key from repository secrets. A failure here
never fails the deploy: it prints a warning and exits 0.
"""

from __future__ import annotations

import argparse
import os
import sys
from datetime import UTC, datetime

import httpx

import supa

STATUSES = ("building", "live", "failed")


def run(
    deploy_id: int,
    status: str,
    run_url: str | None,
    note: str | None,
    transport: httpx.BaseTransport | None = None,
) -> None:
    values: dict[str, str] = {"status": status}
    if run_url:
        values["run_url"] = run_url
    if note:
        values["note"] = note[:500]
    if status in ("live", "failed"):
        values["finished_at"] = datetime.now(UTC).isoformat()
    url, key = supa.env("SUPABASE_URL"), supa.env("SUPABASE_SERVICE_ROLE_KEY")
    with supa.client(url, key, transport) as c:
        supa.update(c, "deploys", values, id=f"eq.{deploy_id}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--deploy-id", required=True)
    parser.add_argument("--status", required=True, choices=STATUSES)
    parser.add_argument("--run-url")
    parser.add_argument("--note")
    args = parser.parse_args(argv)
    if not args.deploy_id.strip().isdigit():
        print("mark_deploy: no deploy id (not a publish run); nothing to record")
        return 0
    try:
        run(int(args.deploy_id), args.status, args.run_url, args.note)
        print(f"deploy {args.deploy_id}: {args.status}")
    except (supa.ConfigError, httpx.HTTPError) as error:
        prefix = "::warning title=Deploy status::" if os.environ.get("GITHUB_ACTIONS") else ""
        print(f"{prefix}could not record deploy status: {error}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
