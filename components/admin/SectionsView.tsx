"use client";

import { useEffect, useState } from "react";
import { content } from "@/lib/content";
import { describeError, supabase } from "@/lib/admin/client";
import { SECTIONS, type SectionKey } from "@/lib/admin/fields";
import FieldsForm from "./FieldsForm";
import { navigate } from "./router";
import { Badge, Card, Notice, PageHeader, Spinner } from "./ui";

type Stored = Partial<Record<SectionKey, Record<string, unknown>>>;

export default function SectionsView({ item }: { item: string | null }) {
  const [stored, setStored] = useState<Stored | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const current = SECTIONS.find((s) => s.key === item) ?? null;

  useEffect(() => {
    let cancelled = false;
    void supabase()
      .from("sections")
      .select("key, data")
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) setError(describeError(error));
        else setStored(Object.fromEntries((data ?? []).map((r) => [r.key, r.data])) as Stored);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!stored) return <Spinner />;

  if (!current) {
    return (
      <>
        <PageHeader title="Sections" description="Text and images for the parts of the page that appear once." />
        <div className="grid sm:grid-cols-2 gap-3">
          {SECTIONS.map((s) => (
            <button key={s.key} type="button" onClick={() => navigate("sections", s.key)} className="text-left">
              <Card className="p-5 h-full hover:border-[#0281e0]/50 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-bold text-gray-900">{s.title}</h2>
                  {!stored[s.key] && <Badge tone="gray">Not saved yet</Badge>}
                </div>
                <p className="text-sm text-gray-500 mt-1">{s.description}</p>
              </Card>
            </button>
          ))}
        </div>
      </>
    );
  }

  // Unsaved sections start from the content the site is built with today.
  const base = (stored[current.key] ?? (content[current.key] as unknown as Record<string, unknown>)) || {};
  const initial = Object.fromEntries(current.fields.map((f) => [f.key, base[f.key] ?? (f.type === "list" ? [] : "")]));

  const save = async (values: Record<string, unknown>) => {
    const data = { ...base, ...values };
    const { error } = await supabase().from("sections").upsert({ key: current.key, data });
    if (error) return describeError(error);
    setStored((prev) => ({ ...prev, [current.key]: data }));
    setSaved(`${current.title} saved. Publish from the Dashboard to put it live.`);
    return null;
  };

  return (
    <>
      <button type="button" onClick={() => navigate("sections")} className="text-sm text-[#0281e0] font-semibold mb-3 hover:underline">
        ← All sections
      </button>
      <PageHeader title={current.title} description={current.description} />
      {saved && <div className="mb-4"><Notice tone="success">{saved}</Notice></div>}
      <Card className="p-6 max-w-3xl">
        <FieldsForm key={`${current.key}-${JSON.stringify(initial)}`} fields={current.fields} initial={initial} onSave={save} />
      </Card>
    </>
  );
}
