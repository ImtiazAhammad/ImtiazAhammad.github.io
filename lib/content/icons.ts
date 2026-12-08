/**
 * Resolves an icon reference to an image URL.
 *
 * - ""                      → null (callers show a monogram)
 * - "/path" or "https://…"  → used as is
 * - "si:<slug>"             → Simple Icons CDN, e.g. "si:langchain"
 * - "<slug>"                → Devicon CDN original variant, e.g. "pytorch"
 */
export function iconUrl(ref: string): string | null {
  const value = ref.trim();
  if (!value) return null;
  if (value.startsWith("/") || /^https?:\/\//.test(value)) return value;
  if (value.startsWith("si:")) return `https://cdn.simpleicons.org/${encodeURIComponent(value.slice(3))}`;
  return `https://cdn.jsdelivr.net/gh/devicons/devicon/icons/${encodeURIComponent(value)}/${encodeURIComponent(value)}-original.svg`;
}

/** One or two capitals for a skill without an icon: "Explainable AI" → "EA". */
export function monogram(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}
