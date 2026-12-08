"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { describeError, previewUrl } from "@/lib/admin/client";
import { ACCEPT, fits, kindOf, listMedia, uploadMedia, type AcceptKind, type MediaFile } from "@/lib/admin/media";
import { Button, Notice, Spinner } from "./ui";

/** Modal file chooser over the media bucket, with upload. */
export default function MediaPicker({
  open,
  kind,
  onClose,
  onSelect,
}: {
  open: boolean;
  kind: AcceptKind;
  onClose: () => void;
  onSelect: (path: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [files, setFiles] = useState<MediaFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setFiles((await listMedia()).filter((f) => fits(kind, f.type, f.name)));
    } catch (e) {
      setError(describeError(e));
      setFiles([]);
    }
  }, [kind]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      void load();
    } else if (!open && dialog.open) dialog.close();
  }, [open, load]);

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const uploaded = await uploadMedia(file);
      onSelect(uploaded.path);
      onClose();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setUploading(false);
    }
  };

  const noun = { image: "an image", pdf: "a PDF", video: "a video", visual: "an image, GIF or video" }[kind];

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-label={`Choose ${noun}`}
      className="m-auto w-[min(860px,calc(100vw-2rem))] max-h-[85vh] rounded-2xl p-0 backdrop:bg-gray-900/40 shadow-2xl"
    >
      <div className="flex items-center justify-between gap-4 border-b border-gray-100 px-5 py-4">
        <h2 className="font-bold text-gray-900">Choose {noun}</h2>
        <div className="flex items-center gap-2">
          <label className={`inline-flex h-9 items-center rounded-xl bg-[#0281e0] px-4 text-sm font-semibold text-white ${uploading ? "opacity-60" : "cursor-pointer hover:bg-[#0270c4]"}`}>
            {uploading ? "Uploading…" : "Upload new"}
            <input
              type="file"
              accept={ACCEPT[kind]}
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void upload(file);
              }}
            />
          </label>
          <Button tone="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
      <div className="p-5 overflow-y-auto max-h-[calc(85vh-72px)]">
        {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}
        {files === null ? (
          <Spinner />
        ) : files.length === 0 ? (
          <p className="text-sm text-gray-500 py-8 text-center">Nothing uploaded yet. Use “Upload new”.</p>
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {files.map((f) => (
              <li key={f.path}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(f.path);
                    onClose();
                  }}
                  className="group w-full text-left rounded-xl border border-gray-200 hover:border-[#0281e0] overflow-hidden transition-colors"
                >
                  <span className="block aspect-[4/3] bg-gray-50">
                    {kindOf(f.type, f.name) === "image" ? (
                      <img src={previewUrl(f.path)} alt="" className="w-full h-full object-contain" loading="lazy" />
                    ) : kindOf(f.type, f.name) === "video" ? (
                      <video src={previewUrl(f.path)} muted playsInline preload="metadata" className="w-full h-full object-contain" />
                    ) : (
                      <span className="flex w-full h-full items-center justify-center text-xs font-bold text-gray-400 uppercase">{kindOf(f.type, f.name)}</span>
                    )}
                  </span>
                  <span className="block truncate px-2 py-1.5 text-xs text-gray-600 group-hover:text-[#0281e0]">{f.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </dialog>
  );
}
