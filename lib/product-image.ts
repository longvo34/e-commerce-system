/** Resolve product images served by the backend at /uploads/... */
export function resolveProductImageUrl(input: string | null | undefined): string | null {
  const path = input?.trim();
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  if (/^data:image\//i.test(path)) return path;
  if (path.startsWith("//")) return null;
  const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
  if (base.startsWith("http")) {
    try { return new URL(path.startsWith("/") ? path : `/${path}`, base).toString(); }
    catch { return null; }
  }
  return path.startsWith("/") ? path : `/${path}`;
}
