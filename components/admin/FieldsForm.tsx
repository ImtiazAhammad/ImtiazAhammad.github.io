"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { missingRequired, type Field } from "@/lib/admin/fields";
import FieldInput from "./FieldInput";
import { setDirty } from "./router";
import { Button, Notice } from "./ui";

/** Values ready to store: trimmed list items, numbers as numbers. */
export function cleanValues(fields: Field[], values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.key];
    if (f.type === "list") out[f.key] = (Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean);
    else if (f.type === "number") out[f.key] = Number(v);
    else out[f.key] = typeof v === "string" ? v.trim() : (v ?? "");
  }
  return out;
}

export default function FieldsForm({
  fields,
  initial,
  onSave,
  onCancel,
  saveLabel = "Save",
}: {
  fields: Field[];
  initial: Record<string, unknown>;
  onSave: (values: Record<string, unknown>) => Promise<string | null>;
  onCancel?: () => void;
  saveLabel?: string;
}) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const changed = useMemo(() => JSON.stringify(values) !== JSON.stringify(initial), [values, initial]);

  useEffect(() => {
    setDirty(changed);
    return () => setDirty(false);
  }, [changed]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const gaps = missingRequired(fields, values);
    setMissing(gaps);
    if (gaps.length) {
      setError(`Fill in: ${gaps.join(", ")}.`);
      return;
    }
    setSaving(true);
    setError(null);
    const problem = await onSave(cleanValues(fields, values));
    setSaving(false);
    if (problem) setError(problem);
    else setDirty(false);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {fields.map((f) => (
        <FieldInput
          key={f.key}
          field={f}
          value={values[f.key]}
          invalid={missing.includes(f.label)}
          onChange={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))}
        />
      ))}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
        <Button type="submit" tone="primary" disabled={saving || !changed}>
          {saving ? "Saving…" : saveLabel}
        </Button>
        {onCancel && (
          <Button tone="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
        {changed && !saving && <span className="text-xs text-amber-700">Unsaved changes</span>}
      </div>
    </form>
  );
}
