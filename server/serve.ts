import { APP_ORIGIN, APP_URL, CONTENT_HOST, contentOrigin } from "./config.ts";
import type { Page } from "./access.ts";
import { getBlob } from "./blobs.ts";
import { brandCss } from "./brands.ts";
import { lookCss } from "./craft.ts";
import { pageOp } from "./ops.ts";
import { getVersion, type Version } from "./pages.ts";
import { one, platform } from "./platform.ts";
import { annotate, readPage, type Manifest } from "./page.ts";
import { proxy } from "./proxy.ts";
import { escapeHtml, Oops, sign, unsign } from "./util.ts";
import { SPECIMEN } from "./specimen.ts";

/**
 * The content origin. Each page has a hostname to itself, so its scripts share nothing with the app
 * or with other pages. A URL carries its own short-lived permission in the path (/~token/…), which
 * keeps relative links working and needs no third-party cookies.
 */
type Mode = "view" | "edit" | "proof" | "embed";
export interface ContentToken { a: string; v: number; m: Mode; b?: string | null; u?: string; exp: number }

export function contentUrl(p: Pick<Page, "id" | "brand_id">, v: number, mode: Mode, opts: { hours?: number; brand?: string | null; user?: string } = {}) {
  // Rounded expiry gives repeat views the same URL, so the browser cache works.
  const span = (opts.hours ?? 12) * 3600_000;
  const exp = Math.ceil(Date.now() / span) * span + span;
  return `${contentOrigin(p.id)}/~${sign({ a: p.id, v, m: mode, b: opts.brand === undefined ? p.brand_id : opts.brand, u: opts.user, exp } satisfies ContentToken)}/`;
}

const CDNS = ["https://cdnjs.cloudflare.com", "https://cdn.jsdelivr.net", "https://unpkg.com", "https://esm.sh", "https://cdn.tailwindcss.com", "https://code.jquery.com", "https://cdn.plot.ly", "https://ga.jspm.io"];
export const CDN_HOSTS = [...CDNS.map((u) => u.slice(8)), "fonts.googleapis.com", "fonts.gstatic.com"];

export function csp(m: Manifest, mode: Mode) {
  const hosts = (m.connect ?? []).flatMap((h) => [`https://${h}`, `wss://${h}`]).join(" ");
  const cdn = CDNS.join(" ");
  return [
    "default-src 'none'",
    `script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: ${cdn}`,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com ${cdn}`,
    `font-src 'self' data: https://fonts.gstatic.com ${cdn}`,
    `img-src 'self' data: blob: ${hosts}`,
    `media-src 'self' data: blob: ${hosts}`,
    `connect-src 'self' data: blob: ${cdn} ${hosts}`,
    `frame-src 'self' data: blob: ${hosts}`,
    "worker-src 'self' blob:", "manifest-src 'self'", "form-action 'none'", "base-uri 'self'", "object-src 'none'",
    `frame-ancestors ${mode === "embed" ? "*" : `'self' ${APP_ORIGIN}`}`,
  ].join("; ");
}
const DEVICE: Record<string, string[]> = { camera: ["camera"], microphone: ["microphone"], geolocation: ["geolocation"], motion: ["accelerometer", "gyroscope"] };
const permissions = (m: Manifest) => ["camera", "microphone", "geolocation", "accelerometer", "gyroscope", "payment", "usb", "serial", "hid", "bluetooth"].map((p) => `${p}=(${(m.devices ?? []).some((d) => DEVICE[d].includes(p)) ? "self" : ""})`).join(", ");

const versions = new Map<string, Version>();
export async function cachedVersion(id: string, n: number) {
  const key = `${id}/${n}`;
  const hit = versions.get(key);
  if (hit) return hit;
  const v = await getVersion(id, n);
  versions.set(key, v);
  if (versions.size > 500) versions.delete(versions.keys().next().value!);
  return v;
}

const text = (status: number, body: string) => new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", "x-content-type-options": "nosniff" } });
const go = (to: string) => new Response(null, { status: 302, headers: { location: to, "cache-control": "no-store" } });
const FOREVER = "public, max-age=31536000, immutable";

export async function serveContent(req: Request, host: string): Promise<Response> {
  const id = host.slice(0, -(CONTENT_HOST.length + 1));
  const url = new URL(req.url);
  const path = decodeURIComponent(url.pathname);

  // Calls a page makes back to us: proxied APIs, and database reads while it is being proofed.
  const call = path.match(/^\/~([^/]+)\/_(api|op)(?:\/(.*))?$/);
  if (call) {
    const t = unsign<ContentToken>(call[1]);
    if (!t || t.a !== id) return text(403, "This link has expired. Reload the page.");
    try {
      const v = await cachedVersion(id, t.v);
      if (call[2] === "api") return await proxy(req, id, v.manifest, call[3] ?? "", url.search);
      if (t.m !== "proof" || req.method !== "POST") return text(405, "Not here.");
      const { op, x } = (await req.json()) as { op: string; x: any };
      return Response.json({ ok: 1, r: (await pageOp({ pageId: id, userId: t.u!, role: "owner", manifest: v.manifest, readOnly: true }, op, x)) ?? null });
    } catch (e) {
      if (e instanceof Oops) return Response.json({ ok: 0, code: e.code, message: e.message }, { status: call[2] === "api" ? e.status : 200 });
      throw e;
    }
  }
  if (req.method !== "GET" && req.method !== "HEAD") return text(405, "Read only.");

  if (/(^|\/)_kit\/mona\.woff2$/.test(path)) { const f = await platform().asset("fonts/mona.woff2"); return f ? new Response(f.body as BodyInit, { headers: { "content-type": "font/woff2", "cache-control": FOREVER, "access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin", "x-content-type-options": "nosniff" } }) : text(404, "No such font."); }
  const fixed = path.match(/(?:^|\/)_(rt|kit)\/([a-z]+)(?:\.([a-f0-9]{12}))?\.js$/);
  if (fixed) {
    const file = await platform().asset(fixed[1] === "rt" ? "assets/rt.js" : `assets/kit-${fixed[2]}.js`);
    if (!file) return text(404, `There is no kit called "${fixed[2]}".`);
    if (req.headers.get("if-none-match") === file.tag) return new Response(null, { status: 304 });
    return new Response(file.body as BodyInit, { headers: { "content-type": "text/javascript; charset=utf-8", etag: file.tag, "cache-control": fixed[3] ? FOREVER : "public, max-age=300", "x-content-type-options": "nosniff", "cross-origin-resource-policy": "cross-origin" } });
  }
  if (path === "/_draft") return new Response(DRAFT, { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": csp({}, "view"), "cache-control": "no-store" } });
  if (path === "/_specimen") return new Response(SPECIMEN, { headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": csp({}, "view"), "cache-control": "no-store" } });
  const brand = path.match(/(?:^|\/)_brand\/([a-z0-9]+)(?:\.(\d+))?\.css$/);
  if (brand) {
    const css = await brandCss(brand[1], brand[2] ? Number(brand[2]) : undefined);
    return css === null ? text(404, "No such brand.") : new Response(css, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": brand[2] ? FOREVER : "no-cache", "access-control-allow-origin": "*", "x-content-type-options": "nosniff" } });
  }
  const worn = path.match(/(?:^|\/)_look\/([a-z-]+)(\.frame)?\.css$/);
  if (worn) { const css = await lookCss(worn[1], !!worn[2]); return new Response(css ?? `/* There is no look called "${worn[1]}". */`, { status: css === null ? 404 : 200, headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=3600", "access-control-allow-origin": "*", "x-content-type-options": "nosniff" } }); }
  const up = path.match(/(?:^|\/)_blob\/([a-z0-9.]+)$/);
  if (up) {
    const row = await one("select * from uploads where (id = ? and (page_id = ? or brand_id is not null)) or id = ?", [up[1], id, `${id}.${up[1]}`]);
    return row ? sendFile(req, row.hash, row.type, FOREVER, { "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox" }) : text(404, "No such upload.");
  }

  const m = path.match(/^\/~([^/]+)\/(.*)$/);
  if (!m) {
    // A root-relative link such as /data.csv: resolve it against the page that asked.
    const from = req.headers.get("referer")?.match(/\/~[^/]+\//)?.[0];
    return go(from && path !== "/" ? from + path.slice(1) + url.search : `${APP_URL}/a/${id}`);
  }
  const t = unsign<ContentToken>(m[1]);
  // Opened outside a frame, a page belongs in its viewer, where the address bar shows who serves it.
  if (!t || t.a !== id || (req.headers.get("sec-fetch-dest") === "document" && t.m !== "proof")) return go(`${APP_URL}/a/${id}`);

  const v = await cachedVersion(id, t.v);
  let file = m[2] || "index.html", status = 200;
  if (!v.files[file]) {
    const dir = file.replace(/\/$/, "");
    file = [`${file}.html`, `${dir}/index.html`].find((f) => v.files[f]) ?? file;
    if (!v.files[file] && v.manifest.spa && !/\.\w+$/.test(file)) file = "index.html";
    if (!v.files[file] && v.files["404.html"]) { file = "404.html"; status = 404; }
  }
  const entry = v.files[file];
  if (!entry) return text(404, `This page has no file called "${file}".`);
  const isolated: Record<string, string> = v.manifest.isolated ? { "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp" } : {};
  if (!entry.type.startsWith("text/html")) return sendFile(req, entry.hash, entry.type, "private, max-age=43200", isolated);
  const html = await render((await getBlob(entry.hash))!.toString("utf8"), { id, v: t.v, mode: t.m, brand: t.b ?? null, manifest: v.manifest });
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8", "cache-control": "private, no-cache", "content-security-policy": csp(v.manifest, t.m), "permissions-policy": permissions(v.manifest),
      "referrer-policy": "same-origin", "x-content-type-options": "nosniff", "x-robots-tag": "noindex", "origin-agent-cluster": "?1", "cross-origin-resource-policy": "cross-origin", ...isolated,
    },
  });
}

/** Adds what every page gets: the runtime, its brand and its saved tweaks. The page's own source is never rewritten. */
export async function render(html: string, o: { id: string; v: number; mode: Mode; brand: string | null; manifest: Manifest }) {
  if (o.mode === "edit") html = annotate(html);
  const info = readPage(html);
  const rt = await platform().asset("assets/rt.js");
  const worn = o.brand ? await one<{ rev: number; spec: string }>("select rev, spec from brands where id = ?", [o.brand]) : null, rev = worn?.rev, own = worn && JSON.parse(worn.spec).theme;
  const head = [
    info.hasViewport ? "" : '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<script src="/_rt/rt${rt ? `.${rt.tag}` : ""}.js" data-app="${escapeHtml(APP_ORIGIN)}" data-id="${o.id}" data-v="${o.v}" data-mode="${o.mode}"${info.usesClaude ? " data-claude" : ""}${o.manifest.theme && o.manifest.theme !== "auto" ? ` data-theme="${o.manifest.theme}"` : own && own !== "auto" ? ` data-own="${own}"` : ""}${tweakAttrs(o.manifest)}></script>`,
    rev ? `<link rel="stylesheet" href="/_brand/${o.brand}.${rev}.css" data-af-brand>` : "",
    PRINT, tweakCss(o.manifest),
  ].join("");
  const out = html.slice(0, info.headAt) + head + html.slice(info.headAt);
  return info.hasDoctype ? out : `<!doctype html>${out}`;
}

/** On paper, headings stay with what they introduce and nothing small is cut in two. Anything the page says about print wins. */
const PRINT = "<style data-af-print>@media print{:where(h1,h2,h3,h4){break-after:avoid;break-inside:avoid}:where(figure,tr,svg,img,canvas,blockquote,li,af-chart,af-stat,af-board,.card){break-inside:avoid}:where(:has(>:is(h1,h2,h3)):not(:has(>:not(h1,h2,h3,h4,p,small,span)))){break-inside:avoid;break-after:avoid}:where(p){orphans:3;widows:3}:where(thead){display:table-header-group}:where(html){print-color-adjust:exact;-webkit-print-color-adjust:exact}:where(details)::details-content{content-visibility:visible!important;block-size:auto!important;opacity:1!important}}</style>";

/** Attribute tweaks someone has saved, for the runtime to put on the root element. */
export const tweakAttrs = (m: Manifest) => { const set = (m.tweaks ?? []).filter((t) => t.set && t.attr && t.value !== undefined); return set.length ? ` data-attrs="${escapeHtml(JSON.stringify(Object.fromEntries(set.map((t) => [t.attr, t.value]))))}"` : ""; };
export function tweakCss(m: Manifest) {
  const all = (m.tweaks ?? []).filter((t) => t.var && t.value !== undefined), safe = (x: unknown) => String(x).replace(/[<>{};]/g, "");
  const rule = (sel: string, list: typeof all) => (list.length ? `${sel}{${list.map((t) => `${t.var}:${safe(t.value)}${t.type === "range" ? (t.unit ?? "") : ""}`).join(";")}}` : "");
  // Until someone changes it, a value is only a fallback: whatever the page or its dark theme says comes first.
  const css = rule(":where(:root)", all.filter((t) => !t.set)) + rule(":root:root:root:root", all.filter((t) => t.set));
  return css && `<style data-af-tweaks>${css}</style>`;
}

export async function sendFile(req: Request, hash: string, type: string, cache: string, extra: Record<string, string> = {}): Promise<Response> {
  const tag = `"${hash.slice(0, 24)}"`;
  if (req.headers.get("if-none-match") === tag) return new Response(null, { status: 304, headers: { etag: tag } });
  const body = await getBlob(hash);
  if (!body) return text(404, "That file is missing.");
  return ranged(req, body, { "content-type": type, etag: tag, "cache-control": cache, "x-content-type-options": "nosniff", "cross-origin-resource-policy": "cross-origin", ...extra });
}
/** The whole of a file, or the part that was asked for. Safari won't play a video without this. */
export function ranged(req: Request, body: Uint8Array, headers: Record<string, string>): Response {
  headers = { "accept-ranges": "bytes", ...headers };
  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, body.length - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
    if (start >= body.length || start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${body.length}` } });
    return new Response(new Uint8Array(body.subarray(start, end + 1)), { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${body.length}` } });
  }
  return new Response(new Uint8Array(body), { headers });
}

/** Paints a page while it is still being written: chunks go straight to the browser's own parser. */
const DRAFT = `<!doctype html><meta charset="utf-8"><title>Draft</title><style>html,body,iframe{margin:0;border:0;width:100%;height:100%;display:block}</style><iframe id="f"></iframe><script>
const app=${JSON.stringify(APP_ORIGIN)};let doc,open=false;
addEventListener("message",e=>{if(e.origin!==app)return;const m=e.data||{};
if(m.draft==="start"){const f=document.getElementById("f"),n=f.cloneNode();f.replaceWith(n);doc=n.contentDocument;doc.open();open=true}
if(m.draft==="chunk"&&open)doc.write(m.text);
if(m.draft==="end"&&open){doc.close();open=false}});
parent.postMessage({draft:"ready"},app)</script>`;
