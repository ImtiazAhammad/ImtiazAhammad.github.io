"use client";

import { useId, useState } from "react";
import type { Field } from "@/lib/admin/fields";
import { previewUrl } from "@/lib/admin/client";
import { iconUrl } from "@/lib/content/icons";
import { mediaKind } from "@/lib/content/media";
import MediaPicker from "./MediaPicker";
import { Button } from "./ui";

const INPUT =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#0281e0] focus:outline-none focus:ring-2 focus:ring-[#0281e0]/15";

function iconPreview(ref: string): string | null {
  const url = iconUrl(ref);
  return url ? previewUrl(url) : null;
}

/** A path to an image/PDF/video: type it, or choose/upload through the media picker. */
function MediaField({
  id,
  value,
  onChange,
  kind,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  kind: "image" | "pdf" | "video" | "visual";
}) {
  const [picking, setPicking] = useState(false);
  const showsVideo = value !== "" && kind !== "pdf" && mediaKind(value) === "video";
  return (
    <div className="flex items-start gap-3">
      <div className="w-16 h-16 shrink-0 rounded-xl border border-gray-200 bg-gray-50 overflow-hidden flex items-center justify-center">
        {showsVideo ? (
          <video src={previewUrl(value)} muted playsInline preload="metadata" className="w-full h-full object-contain" />
        ) : value && (kind === "image" || kind === "visual") ? (
          <img src={previewUrl(value)} alt="" className="w-full h-full object-contain" />
        ) : value ? (
          <a href={previewUrl(value)} target="_blank" rel="noopener noreferrer" className="text-[10px] font-bold uppercase text-[#0281e0]">
            Open
          </a>
        ) : (
          <span className="text-[10px] text-gray-400">None</span>
        )}
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <input id={id} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)} placeholder="/media/… or /file-in-public.png" />
        <div className="flex gap-2">
          <Button size="sm" onClick={() => setPicking(true)}>
            Choose or upload…
          </Button>
          {value && (
            <Button size="sm" tone="ghost" onClick={() => onChange("")}>
              Clear
            </Button>
          )}
        </div>
      </div>
      <MediaPicker open={picking} kind={kind} onClose={() => setPicking(false)} onSelect={onChange} />
    </div>
  );
}

function IconField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [picking, setPicking] = useState(false);
  const [broken, setBroken] = useState<string | null>(null);
  const src = iconPreview(value);
  return (
    <div className="flex items-center gap-2">
      <span className="w-9 h-9 shrink-0 rounded-lg border border-gray-200 bg-gray-50 flex items-center justify-center">
        {src && broken !== src ? (
          <img src={src} alt="" className="w-5 h-5 object-contain" onError={() => setBroken(src)} />
        ) : (
          <span className="text-[9px] text-gray-400">{value ? "?" : "Aa"}</span>
        )}
      </span>
      <input id={id} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)} placeholder="pytorch, si:langchain, /media/…" />
      <Button size="sm" onClick={() => setPicking(true)} aria-label="Upload an icon">
        Upload
      </Button>
      <MediaPicker open={picking} kind="image" onClose={() => setPicking(false)} onSelect={onChange} />
    </div>
  );
}

function ListField({ field, value, onChange }: { field: Field; value: string[]; onChange: (v: string[]) => void }) {
  const set = (i: number, v: string) => onChange(value.map((x, j) => (j === i ? v : x)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...value];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <div className="flex flex-col gap-2">
      {value.map((item, i) => (
        <div key={i} className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            {field.item === "paragraph" ? (
              <textarea aria-label={`${field.label} ${i + 1}`} className={`${INPUT} min-h-[84px]`} value={item} onChange={(e) => set(i, e.target.value)} />
            ) : field.item === "icon" ? (
              <IconField id={`${field.key}-${i}`} value={item} onChange={(v) => set(i, v)} />
            ) : (
              <input aria-label={`${field.label} ${i + 1}`} className={INPUT} value={item} onChange={(e) => set(i, e.target.value)} />
            )}
          </div>
          <div className="flex shrink-0">
            <Button size="sm" tone="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
              ↑
            </Button>
            <Button size="sm" tone="ghost" aria-label="Move down" disabled={i === value.length - 1} onClick={() => move(i, 1)}>
              ↓
            </Button>
            <Button size="sm" tone="ghost" aria-label={`Remove ${field.label} ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
              ✕
            </Button>
          </div>
        </div>
      ))}
      <div>
        <Button size="sm" onClick={() => onChange([...value, ""])}>
          + Add {field.item === "paragraph" ? "paragraph" : field.item === "icon" ? "icon" : "item"}
        </Button>
      </div>
    </div>
  );
}

export default function FieldInput({
  field,
  value,
  onChange,
  invalid,
}: {
  field: Field;
  value: unknown;
  onChange: (v: unknown) => void;
  invalid?: boolean;
}) {
  const id = useId();
  const text = value === null || value === undefined ? "" : String(value);
  const helpId = field.help ? `${id}-help` : undefined;

  let control;
  switch (field.type) {
    case "textarea":
      control = <textarea id={id} aria-describedby={helpId} aria-required={field.required || undefined} className={`${INPUT} min-h-[96px]`} value={text} onChange={(e) => onChange(e.target.value)} />;
      break;
    case "number":
      control = <input id={id} type="number" step="any" min={0} aria-required={field.required || undefined} className={`${INPUT} max-w-[180px]`} value={text} onChange={(e) => onChange(e.target.value)} />;
      break;
    case "color":
      control = (
        <div className="flex items-center gap-2">
          <input aria-label={`${field.label} picker`} type="color" className="h-10 w-12 rounded-lg border border-gray-200 bg-white p-1" value={/^#[0-9a-f]{6}$/i.test(text) ? text : "#0281e0"} onChange={(e) => onChange(e.target.value)} />
          <input id={id} className={`${INPUT} max-w-[140px] font-mono`} value={text} onChange={(e) => onChange(e.target.value)} />
        </div>
      );
      break;
    case "select":
      control = (
        <select id={id} className={`${INPUT} max-w-[220px]`} value={text} onChange={(e) => onChange(e.target.value)}>
          {field.options?.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
      break;
    case "image":
      control = <MediaField id={id} value={text} onChange={onChange} kind={field.accept === "visual" ? "visual" : "image"} />;
      break;
    case "file":
      control = <MediaField id={id} value={text} onChange={onChange} kind={field.accept === "video" ? "video" : "pdf"} />;
      break;
    case "icon":
      control = <IconField id={id} value={text} onChange={onChange} />;
      break;
    case "list":
      control = <ListField field={field} value={Array.isArray(value) ? value.map(String) : []} onChange={onChange} />;
      break;
    default:
      control = (
        <>
          <input
            id={id}
            type={field.type === "url" ? "url" : field.type === "email" ? "email" : "text"}
            aria-describedby={helpId}
            aria-required={field.required || undefined}
            list={field.suggestions ? `${id}-list` : undefined}
            className={INPUT}
            value={text}
            onChange={(e) => onChange(e.target.value)}
          />
          {field.suggestions && (
            <datalist id={`${id}-list`}>
              {field.suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
        </>
      );
  }

  const isGroup = field.type === "list";
  return (
    <div className={invalid ? "rounded-xl ring-2 ring-red-200 ring-offset-4" : ""}>
      {isGroup ? (
        <p className="block text-sm font-semibold text-gray-800 mb-1.5">
          {field.label}
          {field.required && <span aria-hidden="true" className="text-red-500"> *</span>}
        </p>
      ) : (
        <label htmlFor={id} className="block text-sm font-semibold text-gray-800 mb-1.5">
          {field.label}
          {field.required && <span aria-hidden="true" className="text-red-500"> *</span>}
        </label>
      )}
      {control}
      {field.help && (
        <p id={helpId} className="text-xs text-gray-500 mt-1.5">
          {field.help}
        </p>
      )}
    </div>
  );
}
