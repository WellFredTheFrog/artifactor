import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { access, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { getRequestListener } from "@hono/node-server";
import { createServer, type IncomingMessage } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import type { Browser } from "playwright-core";
import { APP_URL, contentOrigin, MAIL_FROM, PORT, PRODUCT, setSecret } from "./config.ts";
import { httpMail } from "./mail.ts";
import { gate, outside, publicHost } from "./outside.ts";
import { PageHub, type Attached, type HubIo, type Sock } from "./hub.ts";
import { setPlatform, type Blobs, type Db, type HubStub } from "./platform.ts";
import { Oops } from "./util.ts";

/** One process and one folder: the whole service on any machine that runs Node 22 or newer. */
const env = process.env;
export interface NodeOptions { data?: string; assets?: string; browser?: boolean }

function database(file: string): Db & { close(): void } {
  const db = new DatabaseSync(file);
  db.exec("pragma journal_mode = wal; pragma synchronous = normal; pragma busy_timeout = 5000; pragma foreign_keys = off");
  const ready = new Map<string, ReturnType<DatabaseSync["prepare"]>>();
  const run = (sql: string, params: unknown[] = []) => {
    let s = ready.get(sql);
    if (!s) { s = db.prepare(sql); if (ready.size > 400) ready.clear(); ready.set(sql, s); }
    return s.all(...(params as SQLInputValue[]));
  };
  return {
    async q(sql, params) { return run(sql, params) as any; },
    async batch(list) { db.exec("begin immediate"); try { for (const [sql, p] of list) run(sql, p); db.exec("commit"); } catch (e) { db.exec("rollback"); throw e; } },
    close: () => db.close(),
  };
}

function disk(root: string): Blobs {
  const at = (k: string) => join(root, k.slice(0, 2), k);
  return {
    has: (k) => access(at(k)).then(() => true, () => false),
    // Written beside its final name first, so a crash can't leave half a file under a good name.
    async put(k, data) { await mkdir(dirname(at(k)), { recursive: true }); const tmp = `${at(k)}.${randomBytes(4).toString("hex")}`; await writeFile(tmp, data); await rename(tmp, at(k)); },
    get: (k) => readFile(at(k)).catch(() => null),
    remove: (k) => rm(at(k), { force: true }),
  };
}
async function s3(): Promise<Blobs> {
  const { AwsClient } = await import("aws4fetch");
  const c = new AwsClient({ accessKeyId: env.S3_ACCESS_KEY_ID!, secretAccessKey: env.S3_SECRET_ACCESS_KEY!, region: env.S3_REGION ?? "auto", service: "s3" });
  const at = (k: string) => `${env.S3_ENDPOINT!.replace(/\/$/, "")}/${env.S3_BUCKET}/blobs/${k.slice(0, 2)}/${k}`;
  const ok = async (r: Response) => { if (!r.ok) throw new Error(`S3 answered ${r.status}: ${(await r.text()).slice(0, 200)}`); return r; };
  return {
    has: async (k) => (await c.fetch(at(k), { method: "HEAD" })).ok,
    put: async (k, data) => void (await ok(await c.fetch(at(k), { method: "PUT", body: data as BodyInit }))),
    get: async (k) => { const r = await c.fetch(at(k)); return r.status === 404 ? null : new Uint8Array(await (await ok(r)).arrayBuffer()); },
    remove: async (k) => void (await c.fetch(at(k), { method: "DELETE" })),
  };
}

/** Each page's live side has its own small database file, opened when needed and closed when quiet. */
function hubs(root: string) {
  const open = new Map<string, { hub: PageHub; socks: Set<Sock>; db: DatabaseSync; used: number }>();
  const get = (id: string) => {
    let h = open.get(id);
    if (!h) {
      if (!/^[a-z0-9]{8,32}$/.test(id)) throw new Oops(400, "bad_id", "That isn't a page.");
      const dir = join(root, id.slice(0, 2));
      mkdirSync(dir, { recursive: true });
      const db = new DatabaseSync(join(dir, `${id}.sqlite`));
      db.exec("pragma journal_mode = wal; pragma synchronous = normal");
      const socks = new Set<Sock>(), ready = new Map<string, ReturnType<DatabaseSync["prepare"]>>();
      const io: HubIo = {
        sql(q, ...p) { let s = ready.get(q); if (!s) { s = db.prepare(q); if (ready.size > 100) ready.clear(); ready.set(q, s); } return s.all(...(p as SQLInputValue[])) as Record<string, any>[]; },
        atomically(fn) { db.exec("begin immediate"); try { const r = fn(); db.exec("commit"); return r; } catch (e) { db.exec("rollback"); throw e; } },
        sockets: () => [...socks],
      };
      h = { hub: new PageHub(io), socks, db, used: Date.now() };
      open.set(id, h);
    }
    h.used = Date.now();
    return h;
  };
  const idle = setInterval(() => { for (const [id, h] of open) if (!h.socks.size && Date.now() - h.used > 60_000) { open.delete(id); h.db.close(); } }, 30_000);
  idle.unref();
  const stub = (id: string) => new Proxy({}, { get: (_, k: keyof HubStub) => async (...a: unknown[]) => (get(id).hub[k] as any)(...a) }) as HubStub;
  return { get, stub, close() { clearInterval(idle); for (const h of open.values()) h.db.close(); open.clear(); } };
}

/** One Chromium, started on first use and stopped after five quiet minutes. */
function chromium(on: boolean) {
  let running: Promise<Browser> | null = null, way: ReturnType<typeof gate> | null = null, users = 0, stop: NodeJS.Timeout | undefined, missing = false;
  const close = async () => { const b = running; running = null; await (await b?.catch(() => null))?.close().catch(() => {}); };
  return {
    async open() {
      if (!on || missing) return null;
      clearTimeout(stop);
      const { chromium } = await import("playwright-core");
      // It opens pages written by strangers, so the sandbox is only ever turned off by whoever runs the server.
      const { url } = await (way ??= gate());
      running ??= chromium.launch({ executablePath: env.CHROMIUM_PATH || undefined, chromiumSandbox: env.CHROMIUM_SANDBOX !== "off", proxy: { server: url }, args: ["--disable-dev-shm-usage", "--font-render-hinting=none", "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"] });
      let browser: Browser;
      try { browser = await running; }
      catch (e) {
        running = null; missing = true;
        const why = String((e as Error).message);
        console.warn(/sandboxing failed/i.test(why)
          ? "Pages aren't being proofed: this system doesn't let Chromium use its sandbox (usual on Ubuntu 23.10 and later, and in containers).\nBest fix: allow it, see 'The browser' in docs/self-hosting.md. If only people you trust publish here, you can set CHROMIUM_SANDBOX=off instead."
          : `Pages aren't being proofed: no browser (${why.split("\n")[0]}). Run "npx playwright-core install --with-deps chromium", or set CHROMIUM_PATH.`);
        return null;
      }
      browser.once("disconnected", () => (running = null));
      users++;
      return { browser, local: true, done: async () => { if (!--users) { stop = setTimeout(close, 300_000); stop.unref(); } } };
    },
    close,
  };
}

export async function boot(o: NodeOptions = {}) {
  const data = resolve(o.data ?? env.DATA_DIR ?? "data"), dist = resolve(o.assets ?? env.ASSETS_DIR ?? "dist/public");
  mkdirSync(join(data, "pages"), { recursive: true });
  // Without a SECRET one is made and kept with the data, so a small server needs no setup at all.
  if (!env.SECRET) { const f = join(data, "secret"); if (!existsSync(f)) writeFileSync(f, randomBytes(32).toString("base64url"), { mode: 0o600 }); setSecret(readFileSync(f, "utf8").trim()); }
  const db = database(join(data, "main.sqlite")), live = hubs(join(data, "pages")), browser = chromium(o.browser ?? env.BROWSER !== "off");
  const assets = new Map<string, { body: Uint8Array; tag: string } | null>(), dev = env.NODE_ENV !== "production";
  let send = httpMail(env);
  if (env.SMTP_URL) { const { createTransport } = await import("nodemailer"); const t = createTransport(env.SMTP_URL); send = async (to, subject, text) => void (await t.sendMail({ from: MAIL_FROM, to, subject, text })); }
  const jobs = new Set<Promise<unknown>>();
  setPlatform({
    db, blobs: env.S3_BUCKET ? await s3() : disk(join(data, "blobs")), hub: live.stub, browser: browser.open, mailWorks: !!send,
    async mail(to, subject, text) { if (send) await send(to, subject, text); else console.log(`\n[mail to ${to}] ${subject}\n${text}`); },
    async asset(path) {
      if (/\.\.|^\//.test(path)) return null;
      if (!dev && assets.has(path)) return assets.get(path)!;
      const body = await readFile(join(dist, path)).catch(() => null);
      const got = body && { body, tag: createHash("sha256").update(body).digest("hex").slice(0, 12) };
      if (assets.size > 2000) assets.clear();
      assets.set(path, got);
      return got;
    },
    defer(work) { jobs.add(work); work.finally(() => jobs.delete(work)).catch(() => {}); },
    publicHost, outside,
  });
  const { migrate } = await import("./schema.ts");
  await migrate(db);
  return { live, async close() { await Promise.allSettled(jobs); await browser.close(); live.close(); db.close(); } };
}

export async function serve(o: NodeOptions & { port?: number } = {}) {
  const core = await boot(o);
  const { handle, sweep } = await import("./app.ts"), { authorizeLive, LIVE_PATH } = await import("./live.ts");
  const trust = env.TRUST_PROXY === "on";
  const from = (r: IncomingMessage) => (trust && String(r.headers["x-forwarded-for"] ?? "").split(",").pop()?.trim()) || r.socket.remoteAddress || "local";
  const listen = getRequestListener((req) => handle(req), { overrideGlobalObjects: false });
  const server = createServer((req, res) => {
    // The app reads the caller's address from here only, so nobody can claim to be someone else.
    req.headers["x-af-ip"] = from(req);
    req.rawHeaders.push("x-af-ip", from(req));
    if (!trust) delete req.headers["x-forwarded-host"];
    listen(req, res);
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1_300_000 });
  const beat = setInterval(() => { for (const ws of wss.clients as Set<WebSocket & { alive?: boolean }>) { if (ws.alive === false) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 30_000);
  server.on("upgrade", async (req, socket, head) => {
    const id = new URL(req.url ?? "/", APP_URL).pathname.match(LIVE_PATH)?.[1];
    const refuse = (status: string) => { socket.end(`HTTP/1.1 ${status}\r\nconnection: close\r\n\r\n`); };
    socket.on("error", () => {});
    if (!id) return refuse("404 Not Found");
    try {
      const { page, who } = await authorizeLive(req.headers, id);
      wss.handleUpgrade(req, socket, head, (ws: WebSocket & { alive?: boolean }) => {
        const h = core.live.get(page.id);
        const sock: Sock = { state: null as Attached | null, send: (t) => { if (ws.readyState === ws.OPEN && ws.bufferedAmount < 8_000_000) ws.send(t); }, close: (c, r) => ws.close(c, r) };
        h.socks.add(sock);
        h.hub.open(sock, who);
        ws.alive = true;
        ws.on("pong", () => (ws.alive = true));
        ws.on("message", (d) => { h.used = Date.now(); h.hub.message(sock, d.toString()); });
        ws.on("close", () => { h.hub.close(sock); h.socks.delete(sock); });
        ws.on("error", () => ws.close());
      });
    } catch (e) { if (!(e instanceof Oops)) console.error(e); refuse("403 Forbidden"); }
  });
  const daily = setInterval(() => sweep().catch((e) => console.error("sweep:", e)), 3600_000);
  await new Promise<void>((ok, no) => { server.once("error", no); server.listen(o.port ?? PORT, env.HOST ?? "127.0.0.1", ok); });
  sweep().catch((e) => console.error("sweep:", e));
  return { server, async close() { clearInterval(beat); clearInterval(daily); for (const ws of wss.clients) ws.terminate(); server.closeAllConnections(); await new Promise((r) => server.close(r)); await core.close(); } };
}
export const banner = () => `${PRODUCT}\n  App     ${APP_URL}\n  Pages   ${contentOrigin("*")}\n  Agents  ${APP_URL}/mcp\n`;
