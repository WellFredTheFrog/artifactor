import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { doc, onPage, rig, type Account, type Rig } from "./helpers.ts";

/** Who can open, change and see what, and what a page can and can't do to the rest of the service. */
let r: Rig, ada: Account, ben: Account, cy: Account;
beforeAll(async () => { r = await rig({ ADMIN_EMAILS: "root@example.com", CHROMIUM_SANDBOX: "off", BROWSER: "off" }); [ada, ben, cy] = await Promise.all([r.as("ada@example.com"), r.as("ben@acme.test"), r.as("cy@example.net")]); });
afterAll(() => r.stop());
const HELLO = doc("<h1>Hello</h1>");

describe("sharing", () => {
  it("starts private, and looks the same as a page that doesn't exist", async () => {
    const p = await ada.page(HELLO), a = await ben.raw(`/pages/${p.id}`), b = await ben.raw("/pages/nosuchpage000000");
    expect(a.status).toBe(404);
    expect(a.body).toEqual(b.body);
  });
  it("gives each role what it says, by link, by address and by company", async () => {
    const p = await ada.page(HELLO), guest = r.guest();
    await ada.api(`/pages/${p.id}/share`, { visibility: "link" });
    expect((await guest.api(`/pages/${p.id}`)).role).toBe("viewer");
    expect((await guest.raw(`/pages/${p.id}/threads`, { body: "Hi" })).status).toBe(403);
    await ada.api(`/pages/${p.id}/share`, { role: "commenter", invite: [{ email: "*@acme.test", role: "editor" }] });
    expect((await guest.raw(`/pages/${p.id}/threads`, { body: "Hi" })).status).toBe(201);
    expect((await ben.api(`/pages/${p.id}`)).role).toBe("editor");
    expect((await cy.api(`/pages/${p.id}`)).role).toBe("commenter");
    await ben.put(p.id, doc("<h1>Ben was here</h1>"));
    expect((await ben.raw(`/pages/${p.id}/share`, { visibility: "public" })).status).toBe(403);
    expect((await cy.raw(`/pages/${p.id}/source`)).status).toBe(403);
    expect((await ada.raw(`/pages/${p.id}/share`, { invite: [{ email: "*@gmail.com" }] })).body.error.code).toBe("too_wide");
    expect((await ada.raw(`/pages/${p.id}/share`, { visibility: "everyone" })).status).toBe(400);
  });
  it("asks for the password once, and again when it changes", async () => {
    const p = await ada.page(HELLO), g = r.guest();
    await ada.api(`/pages/${p.id}/share`, { visibility: "link", password: "plum" });
    expect((await g.raw(`/pages/${p.id}`)).body.error.code).toBe("password_needed");
    expect((await g.raw(`/pages/${p.id}/unlock`, { password: "pear" })).status).toBe(403);
    await g.api(`/pages/${p.id}/unlock`, { password: "plum" });
    await g.api(`/pages/${p.id}`);
    await ada.api(`/pages/${p.id}/share`, { password: "peach" });
    expect((await g.raw(`/pages/${p.id}`)).status).toBe(401);
    const tries = await Promise.all(Array.from({ length: 14 }, () => g.raw(`/pages/${p.id}/unlock`, { password: "x" })));
    expect(tries.some((t) => t.status === 429)).toBe(true);
  });
  it("holds everyone else at a pinned version, and ends a link on its date", async () => {
    const p = await ada.page(HELLO), g = r.guest();
    await ada.api(`/pages/${p.id}/share`, { visibility: "link", pin: 1 });
    await ada.put(p.id, doc("<h1>Not yet</h1>"));
    expect((await g.api(`/pages/${p.id}`)).version.n).toBe(1);
    expect((await ada.api(`/pages/${p.id}`)).version.n).toBe(2);
    // Asking for a later version by number doesn't help.
    expect((await g.api(`/pages/${p.id}?v=2`)).version.n).toBe(1);
    await ada.api(`/pages/${p.id}/share`, { until: Date.now() - 1000 });
    expect((await g.raw(`/pages/${p.id}`)).status).toBe(404);
  });
  it("won't hand a page that asks for passwords or cards to strangers", async () => {
    const p = await ada.page(doc(`<form><input type="password"></form>`));
    expect((await ada.raw(`/pages/${p.id}/share`, { visibility: "public" })).body.error.code).toBe("asks_secrets");
    await ada.api(`/pages/${p.id}/share`, { invite: [{ email: "ben@acme.test" }] });
    const q = await ada.page(HELLO);
    await ada.api(`/pages/${q.id}/share`, { visibility: "link" });
    expect((await ada.raw(`/pages/${q.id}`, { html: doc(`<input autocomplete="cc-number">`), proof: false }, "PUT")).body.error.code).toBe("asks_secrets");
  });
  it("lets an admin take a page down, and nobody else", async () => {
    const root = await r.as("root@example.com"), p = await ada.page(HELLO), g = r.guest();
    await ada.api(`/pages/${p.id}/share`, { visibility: "public" });
    await g.api(`/pages/${p.id}/report`, { reason: "Not nice" });
    expect((await ben.raw("/admin/reports")).status).toBe(404);
    expect((await root.api("/admin/reports")).reports).toHaveLength(1);
    await root.api(`/admin/pages/${p.id}`, { hold: true, reason: "Not nice" });
    expect((await g.raw(`/pages/${p.id}`)).status).toBe(404);
  });
});

describe("the wall between pages and the service", () => {
  it("refuses changes that come from anywhere but our own pages", async () => {
    const p = await ada.page(HELLO);
    for (const origin of ["https://evil.test", `http://${p.id}.view.localhost:${r.port}`]) expect((await ada.raw(`/pages/${p.id}`, { title: "Mine" }, "PATCH", { origin })).status).toBe(403);
    const { origin: _, ...none } = { origin: "" };
    const bare = await fetch(`${r.url}/api/pages/${p.id}`, { method: "PATCH", headers: { cookie: ada.cookie, "content-type": "application/json", ...none }, body: "{}" });
    expect(bare.status).toBe(403);
  });
  it("serves a page only to someone holding its token, and only that page", async () => {
    const p = await ada.page(HELLO), q = await ada.page(doc("<h1>Other</h1>"));
    const { url } = await ada.api(`/pages/${p.id}`);
    const ok = await onPage(url, { headers: { "sec-fetch-dest": "iframe" } });
    expect(ok.status).toBe(200);
    expect(ok.headers["content-security-policy"]).toContain(`frame-ancestors 'self' ${r.url}`);
    expect(ok.headers["set-cookie"]).toBeUndefined();
    // The token names the page, so it opens nothing else.
    expect((await onPage(url.replace(p.id, q.id))).status).toBe(302);
    expect((await onPage(url.replace(/~./, "~x"))).status).toBe(302);
    // Opened on its own, it goes to its viewer instead.
    expect((await onPage(url, { headers: { "sec-fetch-dest": "document" } })).headers.location).toBe(`${r.url}/a/${p.id}`);
    expect((await onPage(`${url.replace(/\/[^/]*$/, "")}/_op`, { method: "POST", body: `{"op":"db.query","x":{"collection":"a"}}` })).status).toBe(405);
  });
  it("blocks hosts the page didn't ask for", async () => {
    const p = await ada.page(doc("<h1>Hi</h1>", { connect: ["https://api.weather.test"] })), { url } = await ada.api(`/pages/${p.id}`);
    const csp = (await onPage(url, { headers: { "sec-fetch-dest": "iframe" } })).headers["content-security-policy"] as string, connect = csp.match(/connect-src ([^;]+)/)![1];
    expect(connect).toContain("https://api.weather.test");
    expect(connect).not.toMatch(/(^| )(\*|https:)( |$)/);
    expect(csp).toContain("form-action 'none'");
  });
  it("opens the live connection only from the viewer, and only to people with access", async () => {
    const { default: WebSocket } = await import("ws"), p = await ada.page(HELLO);
    const dial = (headers: Record<string, string>) => new Promise<number>((ok) => { const w = new WebSocket(`ws://localhost:${r.port}/api/pages/${p.id}/live`, { headers }); w.on("open", () => { w.close(); ok(101); }); w.on("unexpected-response", (_q, s) => ok(s.statusCode!)); w.on("error", () => {}); });
    expect(await dial({ origin: r.url, cookie: ada.cookie })).toBe(101);
    expect(await dial({ origin: "https://evil.test", cookie: ada.cookie })).toBe(403);
    expect(await dial({ origin: r.url, cookie: ben.cookie })).toBe(403);
    expect(await dial({ origin: r.url })).toBe(403);
  });
  it("keeps records to the people the page's rules name", async () => {
    const p = await ada.page(doc("<h1>Votes</h1>", { db: { votes: { perPerson: true, read: "own", write: "own" }, notes: { read: "editor", write: "contributor" } } }));
    await ada.api(`/pages/${p.id}/share`, { visibility: "link", role: "contributor" });
    const { default: WebSocket } = await import("ws");
    const line = async (a: Account) => { const w = new WebSocket(`ws://localhost:${r.port}/api/pages/${p.id}/live`, { headers: { origin: r.url, cookie: a.cookie } }); await new Promise((ok) => w.on("open", ok)); let n = 0; return { ask: (op: string, x: any) => new Promise<any>((ok) => { const i = ++n; const f = (d: any) => { const m = JSON.parse(String(d)); if (m.i === i) { w.off("message", f); ok(m); } }; w.on("message", f); w.send(JSON.stringify({ i, op, x })); }), end: () => w.close() }; };
    const [b, c] = await Promise.all([line(ben), line(cy)]);
    const mine = await b.ask("db.write", { writes: [{ op: "add", collection: "votes", data: { pick: "red" } }] });
    expect(mine.r[0].id).toBe(ben.user.id);
    expect((await c.ask("db.query", { collection: "votes" })).r).toEqual([]);
    expect((await c.ask("db.write", { writes: [{ op: "set", collection: "votes", id: ben.user.id, data: { pick: "blue" } }] })).ok).toBe(0);
    expect((await b.ask("db.write", { writes: [{ op: "add", collection: "notes", data: { t: 1 } }] })).ok).toBe(1);
    expect((await b.ask("db.query", { collection: "notes" })).ok).toBe(0);
    // Two writes, one of them not allowed: neither happens.
    expect((await c.ask("db.write", { writes: [{ op: "add", collection: "votes", data: { pick: "green" } }, { op: "remove", collection: "votes", id: ben.user.id }] })).ok).toBe(0);
    expect((await c.ask("db.query", { collection: "votes" })).r).toEqual([]);
    // Whoever runs the page reads every answer: that's what they were collected for.
    const a = await line(ada); expect((await a.ask("db.query", { collection: "votes" })).r.map((x: any) => (x.data ?? x).pick)).toEqual(["red"]); a.end();
    b.end(); c.end();
  });
  it("keeps a read-only token from changing anything", async () => {
    const t = await ada.token("read"), h = { authorization: `Bearer ${t}`, "content-type": "application/json" };
    expect((await fetch(`${r.url}/api/pages`, { headers: h })).status).toBe(200);
    expect((await fetch(`${r.url}/api/pages`, { method: "POST", headers: h, body: JSON.stringify({ html: HELLO }) })).status).toBe(403);
  });
});

describe("pages without an account", () => {
  const anon = (b: object) => fetch(`${r.url}/api/pages`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ proof: false, ...b }) }).then((x) => x.json());
  it("publishes at once, lasts a day, and moves into the account that claims it", async () => {
    const p = await anon({ html: HELLO });
    expect(p.ends).toBeGreaterThan(Date.now() + 23 * 3600_000);
    expect((await r.guest().api(`/pages/${p.id}`)).role).toBe("viewer");
    const again = await fetch(`${r.url}/api/pages/${p.id}`, { method: "PUT", headers: { "content-type": "application/json", authorization: `Bearer ${p.token}` }, body: JSON.stringify({ html: doc("<h1>Better</h1>"), proof: false }) });
    expect(again.status).toBe(200);
    const claim = `/claim/${p.claim_url.split("/claim/")[1]}`;
    expect((await cy.api(claim)).pages[0].id).toBe(p.id);
    await cy.api(claim, {});
    const kept = await cy.api(`/pages/${p.id}`);
    expect([kept.role, kept.page.ends]).toEqual(["owner", null]);
    // Neither the claim link nor the agent's token opens Cy's account now.
    expect((await ben.raw(claim, {})).status).toBe(410);
    expect((await fetch(`${r.url}/api/pages/${p.id}`, { headers: { authorization: `Bearer ${p.token}` } })).status).toBe(401);
  });
  it("refuses a body far larger than the address needs, with or without its length given", async () => {
    const big = `{"kind":"page","about":"${"a".repeat(6_000_000)}"}`, to = (body: any, more = {}) => fetch(`${r.url}/api/tools/start`, { method: "POST", headers: { "content-type": "application/json" }, body, ...more }).then((x) => x.status);
    expect(await Promise.all(Array.from({ length: 8 }, () => to(big)))).toEqual(Array(8).fill(413));
    expect(await to(new Blob([big]).stream(), { duplex: "half" })).toBe(413);
    expect(await to(new Blob([`{"kind":"page","about":"a bakery"}`]).stream(), { duplex: "half" })).toBe(200);
    expect((await fetch(`${r.url}/api/tools/start`, { method: "POST", headers: { "content-type": "application/json" }, body: `{"kind":"page","about":"a bakery"}` })).status).toBe(200);
  });
  it("shows a sign-in code only to someone at the server's own machine", async () => {
    const s = await rig({ SHOW_CODES: "off" });
    const ask = async (headers: Record<string, string>, email: string) => (await fetch(`${s.url}/api/login`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ email }) })).json() as Promise<{ sent: boolean; code?: string }>;
    expect((await ask({}, "here@example.com")).code).toMatch(/^\d{6}$/);
    // Anything that came through a proxy came from somewhere else.
    for (const h of ["x-forwarded-for", "x-real-ip", "forwarded", "via"]) expect(await ask({ [h]: "203.0.113.9" }, `${h}@example.com`)).toEqual({ sent: false });
    // Whoever runs the server can still read them.
    expect(s.log()).toMatch(/Sign-in code for via@example\.com: \d{6}/);
    await s.stop();
  });
  it("keeps a guest's work when they sign in", async () => {
    const g = r.guest(), p = await g.page(HELLO), { code } = await g.api("/login", { email: "new@example.com" });
    await g.api("/login/verify", { email: "new@example.com", code });
    expect((await g.api(`/pages/${p.id}`)).role).toBe("owner");
  });
});
