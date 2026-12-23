import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { SECRET } from "./config.ts";

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"; // no l, o, 0, 1
export function newId(len = 16) {
  let out = "";
  for (const b of randomBytes(len)) out += ALPHABET[b & 31];
  return out;
}
export const secretToken = (prefix: string) => `${prefix}_${randomBytes(24).toString("base64url")}`;
export const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");
export function sign(payload: unknown) {
  const body = b64(JSON.stringify(payload));
  return `${body}.${createHmac("sha256", SECRET()).update(body).digest("base64url")}`;
}
export function unsign<T>(token: string): T | null {
  const dot = token.lastIndexOf(".");
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1), "base64url");
  const want = createHmac("sha256", SECRET()).update(body).digest();
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  try {
    const value = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (value.exp && value.exp < Date.now()) return null;
    return value as T;
  } catch {
    return null;
  }
}
/** For page passwords: useless to anyone who has the database but not this server's secret. */
export const seal = (text: string) => createHmac("sha256", SECRET()).update(text).digest("base64url");
export function encrypt(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", SECRET(), iv);
  const enc = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64url");
}
export function decrypt(token: string) {
  const buf = Buffer.from(token, "base64url");
  const d = createDecipheriv("aes-256-gcm", SECRET(), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8");
}

/** An error whose message is written for the person or agent who caused it. */
export class Oops extends Error {
  constructor(public status: 400 | 401 | 402 | 403 | 404 | 409 | 410 | 413 | 415 | 422 | 429 | 500 | 502 | 503, public code: string, message: string, public extra?: Record<string, unknown>) {
    super(message);
  }
}
export const notFound = (what = "That page") => new Oops(404, "not_found", `${what} doesn't exist, or you don't have access to it.`);

/** Token bucket, per process. Enough to blunt abuse; put a CDN in front for the rest. */
const buckets = new Map<string, { n: number; at: number }>();
export function limit(key: string, perMinute: number, burst = perMinute) {
  const now = Date.now();
  const b = buckets.get(key) ?? { n: burst, at: now };
  b.n = Math.min(burst, b.n + ((now - b.at) / 60000) * perMinute);
  b.at = now;
  if (b.n < 1) throw new Oops(429, "rate_limited", "Too many requests. Wait a moment and try again.");
  b.n -= 1;
  buckets.set(key, b);
  if (buckets.size > 50000) for (const [k, v] of buckets) if (now - v.at > 600000) buckets.delete(k);
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8",
  json: "application/json; charset=utf-8", csv: "text/csv; charset=utf-8", tsv: "text/tab-separated-values; charset=utf-8", md: "text/markdown; charset=utf-8",
  txt: "text/plain; charset=utf-8", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  avif: "image/avif", ico: "image/x-icon", woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf", mp4: "video/mp4", webm: "video/webm",
  mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", pdf: "application/pdf", wasm: "application/wasm", glb: "model/gltf-binary",
  gltf: "model/gltf+json", xml: "application/xml", webmanifest: "application/manifest+json", bin: "application/octet-stream", parquet: "application/octet-stream",
  geojson: "application/geo+json", topojson: "application/json", map: "application/json", vtt: "text/vtt",
};
export const typeOf = (p: string) => TYPES[p.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";
export const isText = (type: string) => /^(text\/|application\/(json|xml|manifest|geo)|image\/svg)/.test(type);

export function cleanPath(p: string) {
  const s = p.replace(/^\.?\/+/, "");
  if (!s || s.length > 300 || s.includes("//") || /(^|\/)\.\.?(\/|$)|[\\\0]|^[~_]/.test(s)) throw new Oops(400, "bad_path", `"${p}" can't be used as a file path. Use a relative path such as "data/sales.csv", not starting with "_" or "~".`);
  return s;
}

export const pause = (ms: number) => new Promise<void>((r) => { const t = setTimeout(r, ms); (t as { unref?(): void }).unref?.(); });
/** Runs one task at a time per key, in order. */
const chains = new Map<string, Promise<unknown>>();
export function serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = chains.get(key) ?? Promise.resolve();
  // A request can vanish halfway, so nobody waits for the one before them for ever.
  const next = Promise.race([prev, pause(60_000)]).then(fn, fn);
  chains.set(key, next);
  next.finally(() => chains.get(key) === next && chains.delete(key)).catch(() => {});
  return next;
}
