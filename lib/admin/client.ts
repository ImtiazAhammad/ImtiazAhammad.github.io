import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Public by design: the anon key only grants what the database's row-level security allows.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "") ?? "";
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isConfigured = Boolean(URL && ANON_KEY);
export const GITHUB_REPO = process.env.NEXT_PUBLIC_GITHUB_REPO || "ImtiazAhammad/ImtiazAhammad.github.io";
export const MEDIA_BUCKET = "media";

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  client ??= createClient(URL, ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "portfolio-admin-auth" },
  });
  return client;
}

/** Browser URL for a content path: "/media/…" lives in Storage, anything else is a site file. */
export function previewUrl(path: string): string {
  if (!path.startsWith("/media/")) return path;
  const object = path.slice("/media/".length).split("/").map(encodeURIComponent).join("/");
  return `${URL}/storage/v1/object/public/${MEDIA_BUCKET}/${object}`;
}

/** Turns a Supabase/PostgREST error into one readable sentence. */
export function describeError(error: unknown): string {
  if (!error) return "Something went wrong.";
  if (typeof error === "string") return error;
  const e = error as { message?: string; details?: string; hint?: string; code?: string };
  if (e.code === "23514") return "A required field is empty or a value isn't allowed.";
  if (e.code === "42501") return "Your account isn't allowed to do that. Sign in again as the admin.";
  if (e.message?.includes("Failed to fetch")) return "Can't reach Supabase. Check your connection.";
  return [e.message, e.details, e.hint].filter(Boolean).join(" — ") || "Something went wrong.";
}
