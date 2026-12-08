"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { describeError, isConfigured, supabase } from "@/lib/admin/client";
import { LISTS } from "@/lib/admin/fields";
import Dashboard, { SITE_URL } from "./Dashboard";
import ListView from "./ListView";
import MediaView from "./MediaView";
import { confirmDiscard, navigate, useRoute, type View } from "./router";
import SectionsView from "./SectionsView";
import SkillsView from "./SkillsView";
import { Button, Card, Notice, PageHeader, Spinner } from "./ui";

type Gate = "loading" | "signed-out" | "admin";

const NAV: Array<[View, string]> = [
  ["dashboard", "Dashboard"],
  ["sections", "Sections"],
  ["projects", "Projects"],
  ["skills", "Skills"],
  ["experiences", "Experience"],
  ["testimonials", "Testimonials"],
  ["stats", "Stats"],
  ["media", "Media"],
];

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-[#f5f8fb] font-[family-name:var(--font-inter-display)] text-gray-900">{children}</div>;
}

function NotConfigured() {
  return (
    <Frame>
      <div className="max-w-lg mx-auto px-6 py-24">
        <Card className="p-8">
          <h1 className="text-xl font-bold">Admin isn&apos;t connected yet</h1>
          <p className="text-sm text-gray-600 mt-3">
            This build has no Supabase project. Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> as
            GitHub repository variables (or in <code>.env.local</code> for local use) and rebuild. See <code>docs/cms.md</code>.
          </p>
        </Card>
      </div>
    </Frame>
  );
}

function Login({ notice }: { notice?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setError(error.message === "Invalid login credentials" ? "Wrong email or password." : describeError(error));
  };

  return (
    <Frame>
      <div className="max-w-sm mx-auto px-6 py-24">
        <h1 className="text-2xl font-bold tracking-tight mb-1">Portfolio admin</h1>
        <p className="text-sm text-gray-500 mb-6">Sign in to edit the site.</p>
        {notice && <div className="mb-4"><Notice tone="warning">{notice}</Notice></div>}
        <Card className="p-6">
          <form onSubmit={submit} className="flex flex-col gap-4">
            <div>
              <label htmlFor="email" className="block text-sm font-semibold mb-1.5">Email</label>
              <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-[#0281e0] focus:outline-none focus:ring-2 focus:ring-[#0281e0]/15" />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-semibold mb-1.5">Password</label>
              <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-[#0281e0] focus:outline-none focus:ring-2 focus:ring-[#0281e0]/15" />
            </div>
            {error && <Notice tone="error">{error}</Notice>}
            <Button type="submit" tone="primary" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </Card>
      </div>
    </Frame>
  );
}

function Shell({ session }: { session: Session }) {
  const route = useRoute();
  const [menuOpen, setMenuOpen] = useState(false);
  if (!route) return null;

  const signOut = async () => {
    if (!confirmDiscard()) return;
    await supabase().auth.signOut();
  };

  let body;
  switch (route.view) {
    case "dashboard":
      body = <Dashboard />;
      break;
    case "sections":
      body = <SectionsView item={route.item} />;
      break;
    case "skills":
      body = <SkillsView />;
      break;
    case "media":
      body = <MediaView />;
      break;
    default: {
      const def = LISTS[route.view];
      body = (
        <>
          <PageHeader title={def.title} description={def.description} />
          <ListView key={def.table} def={def} />
        </>
      );
    }
  }

  return (
    <Frame>
      <div className="md:flex">
        <aside className="md:w-60 md:min-h-screen md:sticky md:top-0 md:self-start bg-white border-b md:border-b-0 md:border-r border-gray-200/80">
          <div className="flex items-center justify-between px-5 h-16">
            <span className="font-bold tracking-tight">Portfolio admin</span>
            <Button size="sm" tone="ghost" className="md:hidden" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
              Menu
            </Button>
          </div>
          <nav aria-label="Admin" className={`${menuOpen ? "block" : "hidden"} md:block px-3 pb-4`}>
            <ul className="flex flex-col gap-0.5">
              {NAV.map(([view, label]) => (
                <li key={view}>
                  <button
                    type="button"
                    aria-current={route.view === view ? "page" : undefined}
                    onClick={() => {
                      setMenuOpen(false);
                      navigate(view);
                    }}
                    className={`w-full text-left rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${route.view === view ? "bg-[#0281e0]/10 text-[#0281e0]" : "text-gray-600 hover:bg-gray-100"}`}
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
            <div className="border-t border-gray-100 mt-4 pt-4 px-3 text-xs text-gray-500">
              <p className="truncate" title={session.user.email}>{session.user.email}</p>
              <div className="flex gap-3 mt-2">
                <a href={SITE_URL} target="_blank" rel="noopener noreferrer" className="font-semibold hover:text-[#0281e0]">
                  View site ↗
                </a>
                <button type="button" onClick={() => void signOut()} className="font-semibold hover:text-red-600">
                  Sign out
                </button>
              </div>
            </div>
          </nav>
        </aside>
        <main className="flex-1 min-w-0 px-5 py-8 md:px-10 md:py-10 max-w-6xl">{body}</main>
      </div>
    </Frame>
  );
}

export default function AdminApp() {
  const [gate, setGate] = useState<Gate>("loading");
  const [session, setSession] = useState<Session | null>(null);
  const [notice, setNotice] = useState<string | undefined>();

  useEffect(() => {
    if (!isConfigured) return;
    const client = supabase();
    let cancelled = false;

    const check = async (next: Session | null) => {
      if (cancelled) return;
      setSession(next);
      if (!next) {
        setGate("signed-out");
        return;
      }
      const { data, error } = await client.from("admins").select("user_id").eq("user_id", next.user.id).maybeSingle();
      if (cancelled) return;
      if (!error && data) {
        setNotice(undefined);
        setGate("admin");
        return;
      }
      // Signed in, but not an admin: sign straight out and say why.
      setNotice(error ? describeError(error) : "That account isn't an admin of this site.");
      setGate("signed-out");
      await client.auth.signOut();
    };

    void client.auth.getSession().then(({ data }) => check(data.session));
    const { data: sub } = client.auth.onAuthStateChange((event, next) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        // Supabase advises not awaiting other calls inside this callback.
        window.setTimeout(() => void check(next), 0);
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  if (!isConfigured) return <NotConfigured />;
  if (gate === "loading") return <Frame><Spinner /></Frame>;
  if (gate === "signed-out") return <Login notice={notice} />;
  return <Shell session={session as Session} />;
}
