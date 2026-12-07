"use client";

import { useCallback, useEffect, useState } from "react";
import { describeError, GITHUB_REPO, supabase } from "@/lib/admin/client";
import { navigate } from "./router";
import { Badge, Button, Card, Notice, PageHeader, Spinner } from "./ui";

interface Deploy {
  id: number;
  status: "requested" | "building" | "live" | "failed";
  requested_at: string;
  finished_at: string | null;
  run_url: string | null;
  note: string | null;
}

const STALL_MS = 10 * 60 * 1000;
const ACTIONS_URL = `https://github.com/${GITHUB_REPO}/actions`;
const [owner, repoName] = GITHUB_REPO.split("/");
export const SITE_URL = repoName?.toLowerCase().endsWith(".github.io")
  ? `https://${repoName.toLowerCase()}/`
  : `https://${owner?.toLowerCase()}.github.io/${repoName}/`;

function when(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/** What GitHub said to the publish request, in words. */
function dispatchMessage(code: number | null): string {
  if (code === null) return "GitHub hasn't answered yet.";
  if (code === 204) return "GitHub accepted it; the build may still be queued. Check GitHub Actions.";
  if (code === 401) return "GitHub rejected the token (401). Create a new token and update github_token in Vault.";
  if (code === 403) return "The token lacks permission (403). It needs Contents: read and write on the repository.";
  if (code === 404) return "GitHub can't find the repository (404). Check github_repo in Vault and the token's repository access.";
  return `GitHub answered ${code}.`;
}

export default function Dashboard() {
  const [deploys, setDeploys] = useState<Deploy[] | null>(null);
  const [changedAt, setChangedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [stallInfo, setStallInfo] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      supabase().from("deploys").select("id, status, requested_at, finished_at, run_url, note").order("requested_at", { ascending: false }).limit(8),
      supabase().from("content_state").select("changed_at").maybeSingle(),
    ]).then(([d, s]) => {
      if (cancelled) return;
      setPublishing(false);
      if (d.error || s.error) {
        setError(describeError(d.error ?? s.error));
        return;
      }
      setDeploys(d.data as Deploy[]);
      setChangedAt(s.data?.changed_at ?? null);
      setLoadedAt(Date.now());
    });
    return () => {
      cancelled = true;
    };
  }, [version]);

  const latest = deploys?.[0];
  const inFlight = latest && (latest.status === "requested" || latest.status === "building");
  const stalled = Boolean(inFlight && latest && loadedAt - new Date(latest.requested_at).getTime() > STALL_MS);
  const stalledId = stalled && latest ? latest.id : null;

  // Poll while a publish is on its way.
  useEffect(() => {
    if (!inFlight) return;
    const id = window.setInterval(reload, 15000);
    return () => window.clearInterval(id);
  }, [inFlight, reload]);

  useEffect(() => {
    if (stalledId === null) return;
    void supabase()
      .rpc("publish_dispatch_result", { deploy_id: stalledId })
      .then(({ data, error }) => {
        if (error) setStallInfo(describeError(error));
        else setStallInfo(dispatchMessage((data as Array<{ status_code: number }> | null)?.[0]?.status_code ?? null));
      });
  }, [stalledId]);

  const publish = async () => {
    setPublishing(true);
    setError(null);
    const { error } = await supabase().rpc("request_publish");
    if (error) setError(describeError(error));
    reload();
  };

  if (!deploys && !error) return <Spinner />;

  const lastLive = deploys?.find((d) => d.status === "live");
  const unpublished = !lastLive || (changedAt !== null && new Date(changedAt) > new Date(lastLive.requested_at));

  let status;
  if (inFlight && !stalled) status = <Badge tone="blue">Publishing… usually about 2 minutes</Badge>;
  else if (stalled) status = <Badge tone="amber">Publish seems stuck</Badge>;
  else if (latest?.status === "failed") status = <Badge tone="red">Last publish failed</Badge>;
  else if (unpublished) status = <Badge tone="amber">Unpublished changes</Badge>;
  else status = <Badge tone="green">Live and up to date</Badge>;

  return (
    <>
      <PageHeader title="Dashboard" description="Edit content in the other tabs, then publish here. The live site rebuilds in about 2 minutes." />
      {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}

      <Card className="p-6 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">{status}</div>
            <p className="text-sm text-gray-500 mt-2">
              {changedAt ? `Last edit ${when(changedAt)}.` : ""} {lastLive ? `Last published ${when(lastLive.requested_at)}.` : "Not published from the admin yet."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a href={SITE_URL} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-gray-600 hover:text-[#0281e0] px-3">
              View site ↗
            </a>
            <Button tone="primary" onClick={() => void publish()} disabled={publishing || Boolean(inFlight && !stalled)}>
              {publishing ? "Requesting…" : "Publish"}
            </Button>
          </div>
        </div>
        {stalled && (
          <div className="mt-4">
            <Notice tone="warning">
              Requested over 10 minutes ago and not finished. {stallInfo ?? "Checking with GitHub…"}{" "}
              <a className="underline font-semibold" href={ACTIONS_URL} target="_blank" rel="noopener noreferrer">
                Open GitHub Actions
              </a>
            </Notice>
          </div>
        )}
        {latest?.status === "failed" && !inFlight && (
          <div className="mt-4">
            <Notice tone="error">
              The last build failed, so the site still shows the previous version.{" "}
              {latest.run_url && (
                <a className="underline font-semibold" href={latest.run_url} target="_blank" rel="noopener noreferrer">
                  See what went wrong
                </a>
              )}
            </Notice>
          </div>
        )}
      </Card>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="p-6">
          <h2 className="font-bold text-gray-900 mb-3">Recent publishes</h2>
          {deploys && deploys.length > 0 ? (
            <ul className="divide-y divide-gray-100">
              {deploys.map((d) => (
                <li key={d.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <span className="text-gray-700">{when(d.requested_at)}</span>
                  <span className="flex items-center gap-2">
                    <Badge tone={d.status === "live" ? "green" : d.status === "failed" ? "red" : "blue"}>{d.status}</Badge>
                    {d.run_url && (
                      <a href={d.run_url} target="_blank" rel="noopener noreferrer" className="text-xs text-[#0281e0] hover:underline">
                        run
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">Nothing yet.</p>
          )}
        </Card>
        <Card className="p-6">
          <h2 className="font-bold text-gray-900 mb-3">Edit</h2>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ["sections", "Sections"],
                ["projects", "Projects"],
                ["skills", "Skills"],
                ["experiences", "Experience"],
                ["testimonials", "Testimonials"],
                ["stats", "Stats"],
                ["media", "Media"],
              ] as const
            ).map(([view, label]) => (
              <Button key={view} onClick={() => navigate(view)} className="justify-start">
                {label}
              </Button>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
