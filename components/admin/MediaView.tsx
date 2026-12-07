"use client";

import { useCallback, useEffect, useState } from "react";
import { describeError, previewUrl, supabase } from "@/lib/admin/client";
import { pathsIn } from "@/lib/admin/fields";
import { ACCEPT, formatBytes, kindOf, listMedia, removeMedia, uploadMedia, type MediaFile } from "@/lib/admin/media";
import { Badge, Button, Card, Notice, PageHeader, Spinner } from "./ui";

const TABLES = ["sections", "projects", "experiences", "testimonials", "stats", "skill_groups", "skills"] as const;

/** Every path the content currently points at. */
async function pathsInUse(): Promise<Set<string>> {
  const results = await Promise.all(TABLES.map((t) => supabase().from(t).select("*")));
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
  const used = new Set<string>();
  results.forEach((r) => pathsIn(r.data, used));
  return used;
}

export default function MediaView() {
  const [files, setFiles] = useState<MediaFile[] | null>(null);
  const [used, setUsed] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [uploading, setUploading] = useState(0);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listMedia(), pathsInUse()])
      .then(([list, inUse]) => {
        if (cancelled) return;
        setFiles(list);
        setUsed(inUse);
      })
      .catch((e) => {
        if (cancelled) return;
        setNotice({ tone: "error", text: describeError(e) });
        setFiles([]);
      });
    return () => {
      cancelled = true;
    };
  }, [version]);

  const upload = async (list: FileList) => {
    setNotice(null);
    const batch = Array.from(list);
    setUploading(batch.length);
    const failures: string[] = [];
    for (const file of batch) {
      try {
        await uploadMedia(file);
      } catch (e) {
        failures.push(`${file.name}: ${describeError(e)}`);
      }
      setUploading((n) => n - 1);
    }
    setNotice(failures.length ? { tone: "error", text: failures.join(" ") } : { tone: "success", text: `Uploaded ${batch.length} file(s).` });
    reload();
  };

  const remove = async (file: MediaFile) => {
    if (used.has(file.path)) return;
    if (!window.confirm(`Delete ${file.name}? This can't be undone.`)) return;
    try {
      await removeMedia(file.name);
      setNotice({ tone: "success", text: `Deleted ${file.name}.` });
    } catch (e) {
      setNotice({ tone: "error", text: describeError(e) });
    }
    reload();
  };

  const copy = async (path: string) => {
    try {
      await navigator.clipboard.writeText(path);
      setNotice({ tone: "success", text: `Copied ${path}` });
    } catch {
      setNotice({ tone: "error", text: `Couldn't copy. The path is ${path}` });
    }
  };

  return (
    <>
      <PageHeader
        title="Media"
        description="Images, the resume PDF and videos. Up to 50 MB each. A file can't be deleted while the content still uses it."
        actions={
          <label className={`inline-flex h-10 items-center rounded-xl bg-[#0281e0] px-4 text-sm font-semibold text-white ${uploading ? "opacity-60" : "cursor-pointer hover:bg-[#0270c4]"}`}>
            {uploading ? `Uploading ${uploading}…` : "Upload files"}
            <input
              type="file"
              multiple
              accept={`${ACCEPT.image},${ACCEPT.pdf},${ACCEPT.video}`}
              className="sr-only"
              disabled={uploading > 0}
              onChange={(e) => {
                if (e.target.files?.length) void upload(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        }
      />
      {notice && <div className="mb-4"><Notice tone={notice.tone}>{notice.text}</Notice></div>}
      {files === null ? (
        <Spinner />
      ) : files.length === 0 ? (
        <Card className="p-10 text-center text-sm text-gray-500">
          No uploads yet. Images already in the site (like /regnum.png) keep working; upload here to add new ones.
        </Card>
      ) : (
        <ul className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {files.map((f) => {
            const kind = kindOf(f.type, f.name);
            const inUse = used.has(f.path);
            return (
              <li key={f.path}>
                <Card className="overflow-hidden">
                  <div className="aspect-[4/3] bg-gray-50 flex items-center justify-center">
                    {kind === "image" ? (
                      <img src={previewUrl(f.path)} alt="" className="w-full h-full object-contain" loading="lazy" />
                    ) : (
                      <a href={previewUrl(f.path)} target="_blank" rel="noopener noreferrer" className="text-xs font-bold uppercase text-[#0281e0]">
                        Open {kind}
                      </a>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="text-xs font-semibold text-gray-800 truncate" title={f.name}>
                      {f.name}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <span className="text-[11px] text-gray-500">{formatBytes(f.size)}</span>
                      {inUse && <Badge tone="blue">In use</Badge>}
                    </div>
                    <div className="flex gap-1.5 mt-2">
                      <Button size="sm" onClick={() => void copy(f.path)}>
                        Copy path
                      </Button>
                      <Button
                        size="sm"
                        tone="danger"
                        disabled={inUse}
                        title={inUse ? "Used by the content. Replace it there first." : undefined}
                        aria-label={`Delete ${f.name}`}
                        onClick={() => void remove(f)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
