import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type BrowserContext, type FrameLocator, type Page as Tab } from "playwright-core";

const freePort = () => new Promise<number>((ok) => { const s = createServer().listen(0, () => { const { port } = s.address() as { port: number }; s.close(() => ok(port)); }); });

export interface Reply { status: number; body: any; headers: Headers }
export class Account {
  user!: { id: string; name: string; email: string };
  constructor(public url: string, public cookie = "") {}
  /** Calls the API the way the web app does. Throws unless the answer was a success. */
  async api<T = any>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
    const r = await this.raw(path, body, method);
    if (r.status >= 400) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(r.body)}`);
    return r.body;
  }
  async raw(path: string, body?: unknown, method = body === undefined ? "GET" : "POST", headers: Record<string, string> = {}): Promise<Reply> {
    const r = await fetch(`${this.url}/api${path}`, { method, headers: { origin: this.url, "content-type": "application/json", ...(this.cookie ? { cookie: this.cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    this.keep(r.headers);
    const text = await r.text();
    let out: any = text;
    try { out = JSON.parse(text); } catch {}
    return { status: r.status, body: out, headers: r.headers };
  }
  private keep(h: Headers) {
    const jar = new Map(this.cookie.split("; ").filter(Boolean).map((c) => [c.split("=")[0], c]));
    for (const c of h.getSetCookie()) jar.set(c.split("=")[0], c.split(";")[0]);
    this.cookie = [...jar.values()].join("; ");
  }
  async token(scope = "write") { return (await this.api("/tokens", { name: "test", scope })).token as string; }
  /** A page made without waiting for its proof, which most tests don't need. */
  async page(html: string, more: object = {}) { return (await this.api("/pages", { html, proof: false, ...more })) as { id: string; url: string; version: number }; }
  put(id: string, html: string, more: object = {}) { return this.api(`/pages/${id}`, { html, proof: false, ...more }, "PUT"); }
}

export interface Rig { url: string; port: number; dir: string; log(): string; as(email: string): Promise<Account>; guest(): Account; open(who: Account | null, path: string, o?: object): Promise<Seat>; browser(): Promise<Browser>; stop(): Promise<void> }
export interface Seat { ctx: BrowserContext; tab: Tab; page: FrameLocator; problems: string[] }

export async function rig(env: Record<string, string> = {}): Promise<Rig> {
  const port = await freePort(), dir = mkdtempSync(join(tmpdir(), "artifactor-test-")), url = `http://localhost:${port}`;
  let log = "";
  const vars = { SHOW_CODES: "on", CHROMIUM_SANDBOX: process.env.CHROMIUM_SANDBOX ?? "off", ...env };
  // The same tests run against either host: ON=cloudflare starts the Worker in Wrangler's local runtime.
  const child: ChildProcess = process.env.ON === "cloudflare"
    ? spawn("node_modules/.bin/wrangler", ["dev", "--local", "--port", String(port), "--inspector-port", "0", "--persist-to", dir, "--show-interactive-dev-session=false", ...Object.entries({ ...vars, APP_URL: url, CONTENT_HOST: `view.localhost:${port}`, SECRET: "for tests", NODE_ENV: "development" }).flatMap(([k, v]) => ["--var", `${k}:${v}`])], { env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1", TMPDIR: dir }, stdio: ["ignore", "pipe", "pipe"], detached: true })
    : spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "dist/server/index.js"], { env: { ...process.env, ...vars, PORT: String(port), DATA_DIR: dir }, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout!.on("data", (d) => (log += d));
  child.stderr!.on("data", (d) => (log += d));
  for (let i = 0; ; i++) {
    if (await fetch(`${url}/healthz`).then((r) => r.ok, () => false)) break;
    if (child.exitCode !== null || i > 300) throw new Error(`The server didn't start.\n${log}`);
    await new Promise((r) => setTimeout(r, 100));
  }
  let chrome: Promise<Browser> | null = null;
  const browser = () => (chrome ??= chromium.launch({ chromiumSandbox: process.env.CHROMIUM_SANDBOX === "on" }));
  return {
    url, port, dir, log: () => log, browser,
    guest: () => new Account(url),
    async as(email) {
      const a = new Account(url), { code } = await a.api("/login", { email });
      a.user = (await a.api("/login/verify", { email, code })).user;
      return a;
    },
    async open(who, path, o = {}) {
      const ctx = await (await browser()).newContext({ viewport: { width: 1200, height: 800 }, ...o });
      if (who?.cookie) await ctx.addCookies(who.cookie.split("; ").map((c) => ({ name: c.slice(0, c.indexOf("=")), value: c.slice(c.indexOf("=") + 1), url })));
      ctx.setDefaultTimeout(6000);
      const tab = await ctx.newPage(), problems: string[] = [];
      tab.on("pageerror", (e) => problems.push(e.message));
      tab.on("console", (m) => m.type() === "error" && problems.push(m.text()));
      await tab.goto(url + path);
      return { ctx, tab, page: tab.frameLocator(".frame iframe:last-child:not(.behind)"), problems };
    },
    async stop() {
      await (await chrome)?.close();
      const gone = new Promise((r) => (child.exitCode !== null ? r(0) : child.once("exit", r)));
      if (child.spawnargs[0].includes("wrangler")) {
        // Wrangler sometimes sits on the first signal, so there is a second one that can't be ignored.
        const kill = (how: NodeJS.Signals) => { try { process.kill(-child.pid!, how); } catch {} };
        kill("SIGTERM");
        const insist = setTimeout(kill, 3000, "SIGKILL");
        void gone.then(() => clearTimeout(insist));
        // The browser it started runs in a group of its own, but its profile is in this test's folder.
        spawnSync("pkill", ["-f", `user-data-dir=${dir}`]);
      } else child.kill();
      await gone;
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** Asks for something on a page's own subdomain. Node doesn't resolve *.localhost, so the name goes in the Host header. */
export function onPage(address: string, o: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<{ status: number; headers: http.IncomingHttpHeaders; text: string }> {
  const u = new URL(address);
  return new Promise((ok, no) => {
    const r = http.request({ host: "127.0.0.1", port: u.port, path: u.pathname + u.search, method: o.method ?? "GET", headers: { host: u.host, ...o.headers } }, (res) => { const parts: Buffer[] = []; res.on("data", (d) => parts.push(d)); res.on("end", () => ok({ status: res.statusCode!, headers: res.headers, text: Buffer.concat(parts).toString() })); });
    r.on("error", no);
    r.end(o.body);
  });
}
export const doc = (body: string, manifest?: object, head = "") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Test page</title>${manifest ? `<script type="application/json" id="artifactor">${JSON.stringify(manifest)}</script>` : ""}${head}</head><body>${body}</body></html>`;
export const until = async (what: () => Promise<boolean> | boolean, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await what()) return true; await new Promise((r) => setTimeout(r, 40)); } return false; };
/** The agent's tools on a fresh server, and short ways to put a page up and measure something in it. */
export async function bench(env: Record<string, string> = {}) {
  const r = await rig(env), ada = await r.as("ada@example.com"), token = await ada.token();
  const tool = async (name: string, args: object) => { const a = await fetch(`${r.url}/api/tools/${name}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(args) }), b = await a.json(); if (b.error) throw new Error(b.error.message); return { text: b.text as string, images: (b.images ?? []) as unknown[], id: b.id as string }; };
  return {
    r, ada, tool,
    /** Opens a page, does something to it, and hands back what an expression comes to there. */
    ask: async (html: string, run: string, more: object = {}) => { const p = await ada.page(html), { text } = await tool("look", { id: p.id, run, ...more }), m = text.match(/Value: (.*)/); if (!m) throw new Error(text); return JSON.parse(m[1]); },
    check: async (html: string, kind = "page") => (await tool("publish", { files: { "index.html": html }, kind, brand: "none" })).text,
  };
}
export const kit = (names: string, body: string, manifest?: object) => doc(body, manifest, names.split(" ").map((k) => `<script src="/_kit/${k}.js"></script>`).join(""));
