import type { BrowserContext, Page as Tab } from "playwright-core";
import type { Audit, Finding } from "../runtime/audit.ts";
import type { Page } from "./access.ts";
import { hold, putBlob } from "./blobs.ts";
import { brandById, offBrand } from "./brands.ts";
import { CONTENT_HOST } from "./config.ts";
import { J, one, platform, q } from "./platform.ts";
import { getVersion, type Version } from "./pages.ts";
import { CDN_HOSTS, contentUrl, serveContent } from "./serve.ts";
import { escapeHtml, Oops, serial } from "./util.ts";

/**
 * The proof: every publish is opened in a real browser, photographed and measured, and the result goes
 * back to whoever published. An agent sees what it made before anyone else does.
 */
export interface Issue { rule: string; level: Finding["level"]; say: string; where?: string[]; count?: number; in: string[] }
export interface Proof { at: number; ms: number; issues: Issue[]; notes: string[]; shots: Record<string, string>; outline: string[]; words: number; height: number; brand?: string }

const VIEWS = {
  desktop: { width: 1280, height: 800, dark: false, phone: false },
  dark: { width: 1280, height: 800, dark: true, phone: false },
  phone: { width: 390, height: 844, dark: false, phone: true },
};
type View = { width: number; height: number; dark: boolean; phone: boolean };

const MAX_TABS = Number(process.env.PROOFS_AT_ONCE ?? 3);
let running = 0;
const waiting: (() => void)[] = [];
/** A browser tab is the most expensive thing here, so only a few open at once. */
async function turn<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_TABS) { if (waiting.length > 30) throw new Oops(503, "busy", "The proofing browser is busy. Try again in a minute."); await new Promise<void>((r) => waiting.push(r)); }
  running++;
  try { return await fn(); } finally { running--; waiting.shift()?.(); }
}

/** Lends a loaded page to an export. */
export function withPage<T>(p: Page, n: number, o: { width: number; height: number; scale: number }, fn: (tab: Tab) => Promise<T>): Promise<T> {
  return turn(async () => {
    const br = await platform().browser();
    if (!br) throw new Oops(503, "no_browser", "This server has no browser, so it can only export HTML, source, Markdown and data.");
    try {
      const { ctx, tab } = await open(p, await getVersion(p.id, n), { width: o.width, height: o.height, dark: false, phone: false }, p.brand_id, (x) => br.browser.newContext({ ...x, deviceScaleFactor: o.scale }), br.local);
      try { await walk(tab); return await fn(tab); } finally { await ctx.close().catch(() => {}); }
    } finally { await br.done(); }
  });
}

interface Seen { errors: string[]; blocked: Set<string>; failed: Set<string> }
async function open(p: Page, v: Version, view: View, brand: string | null, ctxOf: (o: any) => Promise<BrowserContext>, local: boolean) {
  const ctx = await ctxOf({ viewport: { width: view.width, height: view.height }, colorScheme: view.dark ? "dark" : "light", isMobile: view.phone, hasTouch: view.phone, deviceScaleFactor: view.phone ? 2 : 1, acceptDownloads: false, serviceWorkers: "block" });
  const seen: Seen = { errors: [], blocked: new Set(), failed: new Set() };
  if (local) {
    // Pages are served straight from this process, and nothing they load can reach our own network.
    await ctx.route("**/*", async (r) => {
      const req = r.request(), url = new URL(req.url());
      if (!/^https?:$/.test(url.protocol)) return r.continue();
      if (url.host.endsWith(`.${CONTENT_HOST}`)) {
        const body = req.postDataBuffer();
        const res = await serveContent(new Request(url, { method: req.method(), headers: req.headers(), body: body ? new Uint8Array(body) : undefined }), url.host);
        return r.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) }).catch(() => {});
      }
      return (await platform().publicHost(url.hostname)) ? r.continue().catch(() => {}) : r.abort().catch(() => {});
    });
    await ctx.routeWebSocket(/.*/, async (ws) => { if (await platform().publicHost(new URL(ws.url()).hostname)) ws.connectToServer(); else ws.close(); });
  }
  const tab = await ctx.newPage();
  tab.setDefaultTimeout(6000);
  tab.on("pageerror", (e) => seen.errors.push(`${e.name}: ${e.message}`.slice(0, 300)));
  tab.on("dialog", (d) => d.dismiss().catch(() => {}));
  tab.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    const csp = /Content Security Policy|violates the following/i.test(t) && t.match(/'?(https?|wss?):\/\/([^/'"\s]+)/);
    if (csp) seen.blocked.add(csp[2]);
    else if (!/^Failed to load resource|favicon/i.test(t)) seen.errors.push(t.slice(0, 300));
  });
  tab.on("requestfailed", (r) => { const why = r.failure()?.errorText ?? ""; if (/csp|BLOCKED_BY_CLIENT/i.test(why)) { if (/csp/i.test(why)) seen.blocked.add(new URL(r.url()).host); } else if (!/ABORTED/.test(why)) seen.failed.add(r.url().slice(0, 200)); });
  tab.on("response", (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) seen.failed.add(`${short(r.url())} (${r.status()})`); });
  await tab.goto(contentUrl(p, v.n, "proof", { brand, user: p.owner_id }), { waitUntil: "load", timeout: 25000 }).catch((e) => { if (!/Timeout/.test(String(e))) throw e; seen.errors.push("The page didn't finish loading within 25 seconds."); });
  await Promise.race([tab.evaluate("document.fonts.ready.then(()=>1)").catch(() => {}), tab.waitForTimeout(3000)]);
  await tab.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {});
  await tab.waitForTimeout(700);
  return { ctx, tab, seen };
}
const short = (u: string) => u.replace(/\/~[^/]+\//, "/").replace(/^https?:\/\/[^/]*\.?view[^/]*/, "").slice(0, 160);
const script = async () => Buffer.from((await platform().asset("assets/audit.js"))!.body).toString("utf8");
const shoot = (tab: Tab, o: { full?: boolean; height?: number; width?: number } = {}) => tab.screenshot({ type: "jpeg", quality: 82, ...(o.full ? { fullPage: true, clip: undefined } : {}), animations: "allow", timeout: 15000 });
const save = async (b: Buffer) => (await putBlob(b)).hash;

export async function proof(p: Page, n: number): Promise<Proof | null> {
  return serial(`proof:${p.id}`, () => turn(async () => {
    const v = await getVersion(p.id, n);
    const br = await platform().browser();
    if (!br) return null;
    let deck = false;
    const t0 = Date.now(), js = await script();
    const issues: Issue[] = [], notes: string[] = [], shots: Record<string, string> = {}, raw: Record<string, Buffer> = {}, audits: Record<string, Audit> = {};
    const add = (i: Omit<Issue, "in">, where: string) => { const same = issues.find((x) => x.rule === i.rule && x.say.replace(/[\d.]+px/g, "") === i.say.replace(/[\d.]+px/g, "")); if (same) { if (!same.in.includes(where)) same.in.push(where); } else issues.push({ ...i, in: [where] }); };
    try {
      await Promise.all(Object.entries(VIEWS).map(async ([name, view]) => {
        const { ctx, tab, seen } = await open(p, v, view, p.brand_id, (o) => br.browser.newContext(o), br.local);
        try {
          raw[name] = await shoot(tab);
          audits[name] = (await tab.evaluate(`${js};__af.audit({phone:${view.phone}})`)) as Audit;
          for (const f of audits[name].findings) add(f, name);
          if (name === "desktop") {
            const slides = (await tab.evaluate(`(()=>{const d=document.querySelector("af-deck");return d&&d.proof?d.proof():null})()`).catch(() => null)) as { slides: number; over: { n: number; by: number; what: string }[] } | null;
            deck = !!slides;
            for (const o of slides?.over ?? []) add({ rule: "slide-overflow", level: "error", say: `Slide ${o.n}: ${o.what} runs ${o.by}px past the edge of the slide.` }, name);
            const wrote = (await tab.evaluate("window.__afWrites||0").catch(() => 0)) as number;
            if (wrote) add({ rule: "write-on-load", level: "warn", say: "The page writes to its database as soon as it opens, before anyone does anything. Every visit would add to it. Show starting content without saving it." }, name);
            if (!slides) await walk(tab);
            raw.full = await tab.screenshot({ type: "jpeg", quality: 74, fullPage: true, timeout: 15000 }).catch(() => raw.desktop);
          }
          for (const e of new Set(seen.errors)) add({ rule: "script", level: "error", say: `Script error: ${e}` }, name);
          for (const h of seen.blocked) add({ rule: "blocked", level: "error", say: `The page tried to reach ${h}, and that is blocked. Add "${h}" to "connect" in the page's artifactor block, or load it from an allowed CDN (${CDN_HOSTS.slice(0, 4).join(", ")}).` }, name);
          for (const u of seen.failed) add({ rule: "failed", level: "error", say: `Didn't load: ${short(u)}` }, name);
        } finally { await ctx.close().catch(() => {}); }
      }));
      if ((v.manifest.theme ?? "auto") === "auto" && audits.desktop && audits.dark && audits.desktop.bg === audits.dark.bg)
        notes.push('The page looks the same in dark mode. If that is the intent, say so with "theme": "light" (or "dark") in the artifactor block. Otherwise give the tokens dark values.');
      const brand = p.brand_id ? await brandById(p.brand_id) : null;
      if (brand && audits.desktop) {
        const odd = offBrand(brand.spec, audits.desktop.colors.filter((c) => c.share > 0.002));
        if (odd.length) add({ rule: "off-brand", level: "warn", say: `Colours that aren't in ${brand.name}: ${odd.slice(0, 5).map((o) => o.color).join(", ")}. Use the brand's tokens.`, where: odd.slice(0, 5).map((o) => o.what), count: odd.length }, "desktop");
        const own = Object.values(brand.spec.fonts).map((f) => f?.family.toLowerCase());
        const strange = audits.desktop.fonts.filter((f) => own.length && !own.includes(f.toLowerCase()) && !/^(ui-|system-ui|sans-serif|serif|monospace)/.test(f));
        if (own.some(Boolean) && strange.length) add({ rule: "off-brand", level: "warn", say: `Fonts that aren't in ${brand.name}: ${strange.join(", ")}. Use var(--font-display) and var(--font-body).` }, "desktop");
      }
      notes.push(...(audits.desktop?.tells ?? []));
      if (raw.desktop && raw.phone && raw.dark) raw.sheet = await sheet(br.browser.newContext.bind(br.browser) as any, raw, { title: p.title, deck, height: audits.desktop?.height ?? 0 });
      for (const [k, b] of Object.entries(raw)) shots[k] = await save(b);
      await hold(p.id, Object.values(shots));
      const order = { error: 0, warn: 1, note: 2 };
      issues.sort((a, b) => order[a.level] - order[b.level]);
      const out: Proof = { at: Date.now(), ms: Date.now() - t0, issues, notes, shots, outline: audits.desktop?.outline ?? [], words: audits.desktop?.words ?? 0, height: audits.desktop?.height ?? 0, brand: brand?.name };
      await q("update versions set proof = ? where page_id = ? and n = ?", [J(out), p.id, n]);
      if (n === (await one("select live from pages where id = ?", [p.id]))?.live) await q("update pages set thumb = ? where id = ?", [shots.desktop, p.id]);
      return out;
    } finally { await br.done(); }
  }));
}

/** Scrolls through once so content that appears on scroll is there for the full-length picture. */
async function walk(tab: Tab) {
  await tab.evaluate(`(async()=>{const h=Math.min(document.documentElement.scrollHeight,12000);for(let y=0;y<h;y+=600){scrollTo(0,y);await new Promise(r=>setTimeout(r,60))}scrollTo(0,0);await new Promise(r=>setTimeout(r,250))})()`).catch(() => {});
}

/** Desktop, dark and phone on one picture: enough to judge a page at a glance for the price of one image. */
async function sheet(ctxOf: (o: any) => Promise<BrowserContext>, raw: Record<string, Buffer>, o: { title: string; deck: boolean; height: number }) {
  const ctx = await ctxOf({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1 });
  try {
    const tab = await ctx.newPage(), tall = !o.deck && o.height > 1000;
    const src = (k: string) => `data:image/jpeg;base64,${raw[k].toString("base64")}`;
    const fig = (cap: string, x: number, y: number, w: number, h: number, inner: string) => `<figure style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"><figcaption>${cap}</figcaption>${inner}</figure>`;
    const img = (k: string) => `<img src="${src(k)}">`;
    // Long pages are cut into columns; each shows 1,650px of the page.
    const cols = Math.min(6, Math.ceil(o.height / 1652));
    await tab.setContent(`<!doctype html><title>${escapeHtml(o.title)}</title><style>body{margin:0;width:1500px;height:900px;background:#6f6a6b;position:relative;font:600 14px system-ui;color:#fff}figure{position:absolute;margin:0}img{display:block;width:100%;height:100%;object-fit:cover;object-position:top}figcaption{position:absolute;top:-22px;left:0}</style>
${fig(o.deck ? "Every slide" : "Desktop, light", 24, 34, 1056, 660, img(o.deck ? "full" : "desktop"))}${fig("Phone", 1104, 34, 372, 805, img("phone"))}${fig("Dark", 24, 728, 256, 160, img("dark"))}
${o.deck ? fig("First slide", 304, 728, 256, 160, img("desktop")) : tall ? fig(`Whole page, ${o.height.toLocaleString("en")}px, in columns`, 304, 728, 776, 160, `<div style="display:flex;gap:6px;height:160px">${Array.from({ length: cols }, (_, i) => `<div style="width:124px;height:160px;overflow:hidden"><img src="${src("full")}" style="width:124px;height:auto;margin-top:-${i * 160}px"></div>`).join("")}</div>`) : ""}`);
    await tab.waitForTimeout(80);
    return await tab.screenshot({ type: "jpeg", quality: 84 });
  } finally { await ctx.close().catch(() => {}); }
}

export type Step = { click?: string; hover?: string; type?: { into: string; text: string }; press?: string; scroll?: string | number; wait?: number };
export interface LookInput { version?: number; width?: number; height?: number; theme?: "light" | "dark"; full?: boolean; selector?: string; steps?: Step[]; run?: string; brand?: string | null }

/** Opens the page, does what it's told, and reports what it sees. Data changes made here are thrown away. */
export async function look(p: Page, n: number, o: LookInput) {
  return turn(async () => {
    const v = await getVersion(p.id, n);
    const br = await platform().browser();
    if (!br) throw new Oops(503, "no_browser", "This server has no browser, so it can't look at pages.");
    const width = Math.min(2000, Math.max(280, o.width ?? 1280)), height = Math.min(2000, Math.max(300, o.height ?? (width < 600 ? 844 : 800)));
    try {
      const { ctx, tab, seen } = await open(p, v, { width, height, dark: o.theme === "dark", phone: width < 600 }, o.brand === undefined ? p.brand_id : o.brand, (x) => br.browser.newContext(x), br.local);
      try {
        /** Agents name things as CSS, as Playwright does (text=, role=), or by the words a person would see. */
        const at = async (s: string) => {
          if (/^(css|text|role|xpath|id|data-testid)=|^\/\/|>>/.test(s)) return tab.locator(s).first();
          if (/[#.[>:]|^[a-z][\w-]*$/.test(s)) { const n = await tab.locator(s).count().catch(() => -1); if (n > 0 || (n === 0 && /^[#.[]/.test(s))) return tab.locator(s).first(); }
          return tab.getByRole("button", { name: s }).or(tab.getByRole("link", { name: s })).or(tab.getByRole("tab", { name: s })).or(tab.getByLabel(s)).or(tab.getByPlaceholder(s)).or(tab.getByText(s)).first();
        };
        for (const [i, s] of (o.steps ?? []).slice(0, 20).entries()) {
          try {
            if (s.click) await (await at(s.click)).click();
            if (s.hover) await (await at(s.hover)).hover();
            if (s.type) await (await at(s.type.into)).fill(s.type.text);
            if (s.press) await tab.keyboard.press(s.press);
            if (typeof s.scroll === "number") await tab.evaluate(`scrollTo(0,${s.scroll})`);
            else if (s.scroll) await (await at(s.scroll)).scrollIntoViewIfNeeded();
            if (s.wait) await tab.waitForTimeout(Math.min(5000, s.wait));
            await tab.waitForTimeout(180);
          } catch (e) { throw new Oops(422, "step_failed", `Step ${i + 1} (${J(s)}) didn't work: ${String((e as Error).message).split("\n")[0].slice(0, 200)}`); }
        }
        await tab.waitForTimeout(o.steps?.length ? 350 : 0);
        let value: unknown;
        if (o.run) value = await tab.evaluate(o.run).catch((e) => `Error: ${String(e.message).split("\n")[0]}`);
        if (o.full) await walk(tab);
        const image = o.selector ? await (await at(o.selector)).screenshot({ type: "jpeg", quality: 85 }).catch(() => { throw new Oops(422, "not_found_on_page", `Nothing on the page matches "${o.selector}".`); }) : await tab.screenshot({ type: "jpeg", quality: 85, fullPage: o.full });
        const audit = (await tab.evaluate(`${await script()};__af.audit({phone:${width < 600}})`)) as Audit;
        return { image, value, audit, errors: [...new Set(seen.errors)], blocked: [...seen.blocked], failed: [...seen.failed].map(short), width, height };
      } finally { await ctx.close().catch(() => {}); }
    } finally { await br.done(); }
  });
}

/** The proof in words, for an agent. */
export function describe(pf: Proof | null, extra: { brand?: boolean } = {}): string {
  if (!pf) return "Not proofed: this server has no browser. Nobody has seen the page rendered yet.";
  const line = (i: Issue) => `- ${i.say}${i.count && i.count > 1 ? ` (${i.count} places)` : ""}${i.where?.length ? ` At: ${i.where.slice(0, 3).join("; ")}.` : ""}${i.in.length < 3 && !(i.in.length === 1 && i.in[0] === "desktop") ? ` [${i.in.join(", ")}]` : ""}`;
  const fix = pf.issues.filter((i) => i.level === "error"), warn = pf.issues.filter((i) => i.level !== "error");
  return [
    fix.length ? `Fix these ${fix.length === 1 ? "first" : `${fix.length}`}:\n${fix.map(line).join("\n")}` : "Proofed at desktop, dark and phone sizes: nothing broken.",
    warn.length ? `Worth fixing:\n${warn.map(line).join("\n")}` : "",
    pf.notes.length ? `On the design:\n${pf.notes.map((n) => `- ${n}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}
