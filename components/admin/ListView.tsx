"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { describeError, previewUrl, supabase } from "@/lib/admin/client";
import type { ListDef, Row } from "@/lib/admin/fields";
import { mediaKind } from "@/lib/content/media";
import FieldsForm from "./FieldsForm";
import { confirmDiscard } from "./router";
import { Badge, Button, Card, Notice, Spinner, Toggle } from "./ui";

const STEP = 10;

/**
 * Add, edit, delete, reorder and hide rows of one list table. With `filter`, works on the rows
 * of one parent (skills of a group). `children(row)` renders extra content under a row.
 */
export default function ListView({
  def,
  filter,
  children,
  compact = false,
}: {
  def: ListDef;
  filter?: { column: string; value: string };
  children?: (row: Row) => ReactNode;
  compact?: boolean;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  // Depend on the filter's values, not the object, which callers create on every render.
  const filterColumn = filter?.column;
  const filterValue = filter?.value;
  useEffect(() => {
    let cancelled = false;
    let query = supabase().from(def.table).select("*");
    if (filterColumn && filterValue) query = query.eq(filterColumn, filterValue);
    void query
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) setError(describeError(error));
        else setRows((data ?? []) as Row[]);
        setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [def.table, filterColumn, filterValue, version]);

  /** Runs a change, then reloads the list (which clears `busy`). */
  const run = async (action: () => PromiseLike<{ error: unknown }>) => {
    setBusy(true);
    setError(null);
    const { error } = await action();
    if (error) setError(describeError(error));
    reload();
    return !error;
  };

  const save = async (values: Record<string, unknown>) => {
    const db = supabase().from(def.table);
    if (editing === "new") {
      const last = rows?.length ? Math.max(...rows.map((r) => r.sort_order)) : -STEP;
      const record = { ...values, sort_order: last + STEP, visible: true, ...(filter ? { [filter.column]: filter.value } : {}) };
      const { error } = await db.insert(record);
      if (error) return describeError(error);
    } else {
      const { error } = await db.update(values).eq("id", editing as string);
      if (error) return describeError(error);
    }
    setEditing(null);
    reload();
    return null;
  };

  const move = async (index: number, delta: -1 | 1) => {
    if (!rows) return;
    const next = [...rows];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    setRows(next);
    const changes = next
      .map((r, i) => ({ id: r.id, sort_order: i * STEP, was: r.sort_order }))
      .filter((r) => r.sort_order !== r.was);
    await run(async () => {
      const results = await Promise.all(changes.map((c) => supabase().from(def.table).update({ sort_order: c.sort_order }).eq("id", c.id)));
      return { error: results.find((r) => r.error)?.error ?? null };
    });
  };

  const remove = async (row: Row) => {
    const what = def.summary(row).trim() || `this ${def.singular}`;
    if (!window.confirm(`Delete “${what}”? This can't be undone.`)) return;
    await run(() => supabase().from(def.table).delete().eq("id", row.id));
  };

  const startEdit = (id: string | "new") => {
    if (confirmDiscard()) setEditing(id);
  };

  if (rows === null) return error ? <Notice tone="error">{error}</Notice> : <Spinner />;

  const editingRow = editing && editing !== "new" ? rows.find((r) => r.id === editing) : null;
  const form = editing && (
    <Card className="p-6 border-[#0281e0]/40">
      <h3 className="font-bold text-gray-900 mb-4">{editing === "new" ? `New ${def.singular}` : `Edit ${def.singular}`}</h3>
      <FieldsForm
        key={editing}
        fields={def.fields}
        initial={Object.fromEntries(def.fields.map((f) => [f.key, (editingRow ?? def.defaults)[f.key] ?? (f.type === "list" ? [] : "")]))}
        onSave={save}
        onCancel={() => setEditing(null)}
        saveLabel={editing === "new" ? `Add ${def.singular}` : "Save"}
      />
    </Card>
  );

  return (
    <div className="flex flex-col gap-3">
      {error && <Notice tone="error">{error}</Notice>}
      {editing === "new" && form}
      {rows.length === 0 && editing !== "new" && (
        <p className="text-sm text-gray-500 py-4">No {def.singular}s yet.</p>
      )}
      <ol className="flex flex-col gap-2" aria-busy={busy}>
        {rows.map((row, i) => (
          <li key={row.id}>
            {editing === row.id ? (
              form
            ) : (
              <Card className={`${compact ? "p-3" : "p-4"} ${row.visible ? "" : "bg-gray-50"}`}>
                <div className="flex flex-wrap items-center gap-3">
                  {def.thumb && (
                    <span className="w-12 h-12 shrink-0 rounded-lg bg-gray-50 border border-gray-100 overflow-hidden flex items-center justify-center">
                      {def.thumb(row) && mediaKind(def.thumb(row) as string) === "video" ? (
                        <video src={previewUrl(def.thumb(row) as string)} muted playsInline preload="metadata" className="w-full h-full object-contain" />
                      ) : def.thumb(row) ? (
                        <img src={previewUrl(def.thumb(row) as string)} alt="" className="w-full h-full object-contain" />
                      ) : null}
                    </span>
                  )}
                  <div className="flex-1 min-w-[10rem]">
                    <div className="flex items-center gap-2">
                      <span className={`font-semibold truncate ${row.visible ? "text-gray-900" : "text-gray-400"}`}>{def.summary(row) || "Untitled"}</span>
                      {!row.visible && <Badge tone="gray">Hidden</Badge>}
                    </div>
                    {def.detail && <p className="text-xs text-gray-500 truncate mt-0.5">{def.detail(row)}</p>}
                  </div>
                  <div className="flex items-center gap-1 shrink-0 ml-auto">
                    <Toggle label={`Show ${def.summary(row)} on the site`} checked={row.visible} onChange={(v) => void run(() => supabase().from(def.table).update({ visible: v }).eq("id", row.id))} />
                    <Button size="sm" tone="ghost" aria-label={`Move ${def.summary(row)} up`} disabled={busy || i === 0} onClick={() => void move(i, -1)}>
                      ↑
                    </Button>
                    <Button size="sm" tone="ghost" aria-label={`Move ${def.summary(row)} down`} disabled={busy || i === rows.length - 1} onClick={() => void move(i, 1)}>
                      ↓
                    </Button>
                    <Button size="sm" onClick={() => startEdit(row.id)}>
                      Edit
                    </Button>
                    <Button size="sm" tone="danger" aria-label={`Delete ${def.summary(row)}`} disabled={busy} onClick={() => void remove(row)}>
                      Delete
                    </Button>
                  </div>
                </div>
                {children?.(row)}
              </Card>
            )}
          </li>
        ))}
      </ol>
      {editing !== "new" && (
        <div>
          <Button tone={compact ? "secondary" : "primary"} size={compact ? "sm" : "md"} onClick={() => startEdit("new")}>
            + Add {def.singular}
          </Button>
        </div>
      )}
    </div>
  );
}
