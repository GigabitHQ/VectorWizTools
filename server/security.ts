/**
 * Small, dependency-free security helpers shared by the API handlers.
 * Pure functions only, so they can be unit tested without a database or network.
 */
import path from "path";

/** Escape a value for safe interpolation into an HTML document (e.g. email templates). */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseHttpsUrl(raw: unknown): URL | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 4096) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "443") return null;
  return url;
}

function hostMatches(hostname: string, allowed: string[]): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return allowed.some((entry) => {
    const a = entry.toLowerCase().trim();
    if (!a) return false;
    if (a.startsWith("*.")) {
      const base = a.slice(2);
      return host === base || host.endsWith("." + base);
    }
    return host === a;
  });
}

/** Instagram / Facebook CDN hosts the Instagram downloader is allowed to proxy. */
export const INSTAGRAM_MEDIA_HOSTS = ["*.cdninstagram.com", "*.fbcdn.net"];

/**
 * Returns the parsed URL when `raw` is an https URL on an Instagram/Facebook CDN host,
 * otherwise null. Used to stop the image proxy being abused for SSRF.
 */
export function parseInstagramMediaUrl(raw: unknown): URL | null {
  const url = parseHttpsUrl(raw);
  if (!url) return null;
  return hostMatches(url.hostname, INSTAGRAM_MEDIA_HOSTS) ? url : null;
}

/** Hosts the AI image providers return image URLs on (see server/aiImageService.ts). */
export const DEFAULT_AI_IMAGE_HOSTS = [
  "image.pollinations.ai",
  "*.pollinations.ai",
  "oaidalleapiprodscus.blob.core.windows.net", // OpenAI DALL-E result URLs
  "replicate.delivery",
  "*.replicate.delivery",
];

/**
 * Returns the parsed URL when `raw` is an https URL on an allowed AI image host, otherwise null.
 * Extra hosts can be added with AI_IMAGE_PROXY_ALLOWED_HOSTS (comma separated, "*.example.com" ok).
 */
export function parseAllowedAiImageUrl(raw: unknown, extraHosts: string = process.env.AI_IMAGE_PROXY_ALLOWED_HOSTS || ""): URL | null {
  const url = parseHttpsUrl(raw);
  if (!url) return null;
  const allowed = [...DEFAULT_AI_IMAGE_HOSTS, ...extraHosts.split(",").map((h) => h.trim()).filter(Boolean)];
  return hostMatches(url.hostname, allowed) ? url : null;
}

/** File extensions accepted on the public quote-request form (mirrors QuoteRequestForm accept list + common design formats). */
export const QUOTE_UPLOAD_EXTENSIONS = [
  ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".tif", ".tiff", ".heic",
  ".pdf", ".ai", ".eps", ".svg", ".psd", ".cdr", ".dxf", ".zip",
];

export function isAllowedQuoteUpload(originalName: unknown): boolean {
  if (typeof originalName !== "string") return false;
  const ext = path.extname(originalName).toLowerCase();
  return QUOTE_UPLOAD_EXTENSIONS.includes(ext);
}

/**
 * Builds a Content-Disposition header value that never throws in Node (non-ASCII or control
 * characters in user-supplied file names make res.setHeader throw ERR_INVALID_CHAR).
 */
export function contentDisposition(filename: string, type: "attachment" | "inline" = "attachment"): string {
  const base = path.basename(String(filename || "download"));
  const ascii = base
    .replace(/[^\x20-\x7e]/g, "_")
    .replace(/["\\;]/g, "_")
    .trim() || "download";
  const encoded = encodeURIComponent(base).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/**
 * Parses the TRUST_PROXY env var into an Express "trust proxy" setting.
 * Unset keeps the historical behaviour (true). Use a hop count (e.g. "1") in production so
 * clients cannot spoof X-Forwarded-For to bypass the rate limiters.
 */
export function parseTrustProxy(value: string | undefined): boolean | number | string {
  if (value === undefined || value.trim() === "") return true;
  const v = value.trim().toLowerCase();
  if (v === "true") return true;
  if (v === "false") return false;
  if (/^\d+$/.test(v)) return parseInt(v, 10);
  return value.trim();
}

/** Parses a comma separated CORS origin list; returns undefined when unset (allow all, historical behaviour). */
export function parseCorsOrigins(value: string | undefined): string[] | undefined {
  if (!value || !value.trim()) return undefined;
  const list = value.split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean);
  return list.length ? list : undefined;
}

/** Keys a client must never set directly on CMS rows (primary key, owning tool, timestamps). */
export const PROTECTED_FIELDS = ["id", "toolId", "createdAt", "updatedAt"] as const;

/**
 * Returns a shallow copy of a request body without PROTECTED_FIELDS (mass-assignment guard for
 * the admin CMS routes). Non-object bodies become an empty object.
 */
export function stripProtectedFields(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) return {};
  const copy: Record<string, unknown> = { ...(body as Record<string, unknown>) };
  for (const key of PROTECTED_FIELDS) delete copy[key];
  return copy;
}
