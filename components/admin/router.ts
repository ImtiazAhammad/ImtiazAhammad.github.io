"use client";

import { useEffect, useState } from "react";

// The admin is one static page; views live in the query string (?view=projects&id=…), which a
// static export can serve without dynamic routes.

export type View = "dashboard" | "sections" | "projects" | "experiences" | "testimonials" | "stats" | "skills" | "media";
export const VIEWS: View[] = ["dashboard", "sections", "projects", "experiences", "testimonials", "stats", "skills", "media"];

export interface Route {
  view: View;
  item: string | null;
}

function read(): Route {
  const params = new URLSearchParams(window.location.search);
  const view = params.get("view") as View | null;
  return { view: view && VIEWS.includes(view) ? view : "dashboard", item: params.get("item") };
}

let dirty = false;

/** Forms report unsaved edits here so navigation and tab close can warn. */
export function setDirty(value: boolean) {
  dirty = value;
}
export function isDirty() {
  return dirty;
}

export function confirmDiscard(): boolean {
  if (!dirty) return true;
  const ok = window.confirm("You have unsaved changes. Discard them?");
  if (ok) dirty = false;
  return ok;
}

export function navigate(view: View, item: string | null = null) {
  if (!confirmDiscard()) return;
  const params = new URLSearchParams();
  if (view !== "dashboard") params.set("view", view);
  if (item) params.set("item", item);
  const query = params.toString();
  window.history.pushState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  window.dispatchEvent(new Event("admin-route"));
}

export function useRoute(): Route | null {
  const [route, setRoute] = useState<Route | null>(null);
  useEffect(() => {
    const update = () => setRoute(read());
    update();
    window.addEventListener("popstate", update);
    window.addEventListener("admin-route", update);
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("popstate", update);
      window.removeEventListener("admin-route", update);
      window.removeEventListener("beforeunload", warn);
    };
  }, []);
  return route;
}
