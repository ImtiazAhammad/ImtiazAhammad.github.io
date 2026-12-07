import { MEDIA_BUCKET, supabase } from "./client";

export interface MediaFile {
  name: string;
  /** Content path, e.g. "/media/hero-lq2x.webp". */
  path: string;
  size: number;
  type: string;
  created: string;
}

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const IMAGES = "image/png,image/jpeg,image/webp,image/avif,image/gif,image/svg+xml";
const VIDEOS = "video/mp4,video/webm";

export const ACCEPT = {
  image: IMAGES,
  pdf: "application/pdf",
  video: VIDEOS,
  /** Anything that can be shown as a picture: images, GIFs and videos. */
  visual: `${IMAGES},${VIDEOS}`,
} as const;
export type AcceptKind = keyof typeof ACCEPT;

/** Whether a stored file fits what a picker asked for. */
export function fits(kind: AcceptKind, type: string, name: string): boolean {
  const k = kindOf(type, name);
  return kind === "visual" ? k === "image" || k === "video" : k === kind;
}

export function kindOf(type: string, name = ""): "image" | "pdf" | "video" | "other" {
  if (type.startsWith("image/") || /\.(png|jpe?g|webp|avif|gif|svg)$/i.test(name)) return "image";
  if (type === "application/pdf" || /\.pdf$/i.test(name)) return "pdf";
  if (type.startsWith("video/") || /\.(mp4|webm)$/i.test(name)) return "video";
  return "other";
}

/** "My Photo (1).PNG" → "my-photo-1-lq2x8k.png": URL-safe, unique, keeps the extension. */
export function safeName(fileName: string, now = Date.now()): string {
  const dot = fileName.lastIndexOf(".");
  const ext = dot > 0 ? fileName.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "";
  const base =
    (dot > 0 ? fileName.slice(0, dot) : fileName)
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "file";
  const stamp = now.toString(36);
  return ext ? `${base}-${stamp}.${ext}` : `${base}-${stamp}`;
}

export async function listMedia(): Promise<MediaFile[]> {
  const { data, error } = await supabase()
    .storage.from(MEDIA_BUCKET)
    .list("", { limit: 1000, sortBy: { column: "created_at", order: "desc" } });
  if (error) throw error;
  return (data ?? [])
    .filter((o) => o.id) // folders have no id
    .map((o) => ({
      name: o.name,
      path: `/media/${o.name}`,
      size: Number(o.metadata?.size ?? 0),
      type: String(o.metadata?.mimetype ?? ""),
      created: o.created_at ?? "",
    }));
}

export async function uploadMedia(file: File): Promise<MediaFile> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error(`${file.name} is over 50 MB.`);
  const name = safeName(file.name);
  const type = file.type || "application/octet-stream";
  const { error } = await supabase()
    .storage.from(MEDIA_BUCKET)
    .upload(name, await file.arrayBuffer(), { contentType: type, upsert: false });
  if (error) throw error;
  return { name, path: `/media/${name}`, size: file.size, type, created: new Date().toISOString() };
}

export async function removeMedia(name: string): Promise<void> {
  const { data, error } = await supabase().storage.from(MEDIA_BUCKET).remove([name]);
  if (error) throw error;
  if (!data || data.length === 0) throw new Error(`${name} could not be deleted.`);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
