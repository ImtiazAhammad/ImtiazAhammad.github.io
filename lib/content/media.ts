export type MediaKind = "image" | "gif" | "video";

/** What a content path points at, by extension: ".mp4"/".webm" video, ".gif" GIF, else image. */
export function mediaKind(path: string): MediaKind {
  const clean = path.split(/[?#]/)[0].toLowerCase();
  if (/\.(mp4|webm|m4v|mov)$/.test(clean)) return "video";
  if (clean.endsWith(".gif")) return "gif";
  return "image";
}
