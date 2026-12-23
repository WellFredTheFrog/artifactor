import { launch, type BrowserWorker } from "@cloudflare/playwright";
import { DurableObject, waitUntil } from "cloudflare:workers";
import { authorizeLive, LIVE_PATH } from "./live.ts";
import { handle, sweep } from "./app.ts";
import { CONTENT_HOST, MAIL_FROM } from "./config.ts";
import { PageHub, type Attached, type Sock, type Who } from "./hub.ts";
import { httpMail } from "./mail.ts";
import { platform, setPlatform, type HubStub } from "./platform.ts";
import { migrate } from "./schema.ts";
import { Oops } from "./util.ts";

/**
 * The service on Cloudflare: D1 for accounts and pages, R2 for bytes, a Durable Object for each page's
 * live side, Browser Run for proofs. Nothing runs, and nothing is charged for, while nobody is looking.
 */
interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  PAGES: DurableObjectNamespace<PageRoom>;
  ASSETS: Fetcher;
  BROWSER?: BrowserWorker;
  EMAIL?: SendEmail;
  SLOW?: RateLimit;
}

/** One per page. It sleeps while its sockets stay connected, and forgets nothing it needs to wake up. */
export class PageRoom extends DurableObject<Env> {
  private made: PageHub | null = null;
  private get hub() {
    const { sql } = this.ctx.storage;
    return (this.made ??= new PageHub({
      sql: (q, ...p) => sql.exec(q, ...p).toArray() as Record<string, any>[],
      atomically: (fn) => this.ctx.storage.transactionSync(fn),
      sockets: () => this.ctx.getWebSockets().map(sock),
    }));
  }
  override async fetch(req: Request) {
    const who = JSON.parse(decodeURIComponent(req.headers.get("x-af-who") ?? "null")) as Who | null;
    if (!who) return new Response(null, { status: 403 });
    const [theirs, ours] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ours);
    this.hub.open(sock(ours), who);
    return new Response(null, { status: 101, webSocket: theirs });
  }
  override webSocketMessage(ws: WebSocket, m: string | ArrayBuffer) { this.hub.message(sock(ws), typeof m === "string" ? m : new TextDecoder().decode(m)); }
  override webSocketClose(ws: WebSocket, code: number) { this.hub.close(sock(ws)); try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch {} }
  override webSocketError(ws: WebSocket) { this.hub.close(sock(ws)); }

  query(...a: Parameters<PageHub["query"]>) { return this.hub.query(...a); }
  write(...a: Parameters<PageHub["write"]>) { return this.hub.write(...a); }
  collections() { return this.hub.collections(); }
  notify(...a: Parameters<PageHub["notify"]>) { return this.hub.notify(...a); }
  configure(...a: Parameters<PageHub["configure"]>) { return this.hub.configure(...a); }
  here() { return this.hub.here(); }
  async wipe() { this.hub.wipe(); await this.ctx.storage.deleteAll(); this.made = null; }
}
/** What a socket needs to be remembered travels with it, so it survives the object going to sleep. */
function sock(ws: WebSocket): Sock {
  return {
    send: (t) => ws.send(t),
    close: (c, r) => { try { ws.close(c, r); } catch {} },
    get state() { return ws.deserializeAttachment() as Attached | null; },
    set state(s) {
      if (s && JSON.stringify(s).length > 15_000) throw new Oops(413, "too_big", "This page has too many live queries or too much shared state open at once.");
      ws.serializeAttachment(s);
    },
  };
}

const sqlValue = (v: unknown) => (v === undefined ? null : typeof v === "boolean" ? Number(v) : v);
const own = (h: string) => h.endsWith(`.${CONTENT_HOST}`);
function platformOf(env: Env) {
  const stmt = (sql: string, params: unknown[] = []) => env.DB.prepare(sql).bind(...params.map(sqlValue));
  const mail = httpMail(process.env) ?? (env.EMAIL ? async (to: string, subject: string, text: string) => void (await env.EMAIL!.send({ from: MAIL_FROM, to, subject, text })) : null);
  const key = (k: string) => `blobs/${k.slice(0, 2)}/${k}`;
  setPlatform({
    db: { async q(sql, params) { return (await stmt(sql, params).all()).results as any; }, async batch(list) { if (list.length) await env.DB.batch(list.map(([s, p]) => stmt(s, p))); } },
    blobs: {
      has: async (k) => !!(await env.FILES.head(key(k))),
      put: async (k, data) => void (await env.FILES.put(key(k), data)),
      get: async (k) => { const o = await env.FILES.get(key(k)); return o && new Uint8Array(await o.arrayBuffer()); },
      remove: (k) => env.FILES.delete(key(k)),
    },
    hub: (id) => env.PAGES.getByName(id) as unknown as HubStub,
    async browser() {
      if (!env.BROWSER) return null;
      try { const browser = await launch(env.BROWSER); return { browser: browser as any, local: false, done: () => browser.close() }; }
      catch (e) { console.warn("No browser for this proof:", String((e as Error).message).split("\n")[0]); return null; }
    },
    mail: mail ?? (async (to, subject, text) => console.log(`[mail to ${to}] ${subject}\n${text}`)), mailWorks: !!mail,
    asset: (path) => asset(env, path),
    defer: (work) => waitUntil(work),
    // Workers have no way into a private network, so there's only our own side to keep clear of.
    publicHost: async (h) => h.includes(".") && !own(h) && !/^[\d.]+$|^\[|\.(localhost|local|internal|lan|home|arpa|corp)$/.test(h),
    outside: (url, init) => fetch(url, init),
  });
}
const assets = new Map<string, { body: Uint8Array; tag: string } | null>();
async function asset(env: Env, path: string) {
  if (/\.\.|^\//.test(path)) return null;
  if (assets.has(path)) return assets.get(path)!;
  const r = await env.ASSETS.fetch(new Request(`https://assets.local/${path}`));
  const body = r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  const got = body && { body, tag: [...new Uint8Array(await crypto.subtle.digest("SHA-256", body))].slice(0, 6).map((b) => b.toString(16).padStart(2, "0")).join("") };
  if (!body || body.length < 500_000) assets.set(path, got);
  return got;
}

let ready = false;
async function start(env: Env) {
  if (ready) return;
  platformOf(env);
  // Two isolates can meet here on a first deploy. The loser finds the work done.
  try { await migrate(platform().db); } catch { await migrate(platform().db); }
  ready = true;
}
/** Things worth guessing at, counted across the whole network rather than in one isolate. */
const GUESSABLE = /^\/api\/(login|pages\/[\w-]+\/unlock$|claim\/)|^\/oauth\/|^\/up\//;

export default {
  async fetch(req, env) {
    await start(env);
    const url = new URL(req.url), from = req.headers.get("cf-connecting-ip") ?? "local";
    const headers = new Headers(req.headers);
    headers.set("x-af-ip", from);
    headers.delete("x-forwarded-host");
    const id = !own(url.host) && url.pathname.match(LIVE_PATH)?.[1];
    if (id) {
      if (req.headers.get("upgrade") !== "websocket") return new Response("Open this with a WebSocket.", { status: 426 });
      try {
        const { page, who } = await authorizeLive({ origin: headers.get("origin"), cookie: headers.get("cookie") }, id);
        return await env.PAGES.getByName(page.id).fetch(new Request("https://page/live", { headers: { upgrade: "websocket", "x-af-who": encodeURIComponent(JSON.stringify(who)) } }));
      } catch (e) { if (!(e instanceof Oops)) console.error(e); return new Response(null, { status: 403 }); }
    }
    if (env.SLOW && req.method !== "GET" && GUESSABLE.test(url.pathname) && !(await env.SLOW.limit({ key: `${from} ${url.pathname.match(/^\/(?:api\/)?(\w+)/)?.[1]}` })).success) return Response.json({ error: { code: "rate_limited", message: "Too many tries. Wait a minute." } }, { status: 429 });
    return handle(new Request(req, { headers }), env);
  },
  async scheduled(_event, env) { await start(env); await sweep(); },
} satisfies ExportedHandler<Env>;
