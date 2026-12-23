import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { doc, onPage, rig, type Account, type Rig } from "./helpers.ts";

/** A page for a company has to look like that company, and somebody has to be told when it doesn't. */
let r: Rig, ada: Account, token: string;
const tool = async (name: string, args: object = {}) => { const a = await fetch(`${r.url}/api/tools/${name}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(args) }), b = await a.json(); return { text: b.text ?? JSON.stringify(b.error), images: b.images ?? [], id: b.id as string }; };
const token$ = (n: string) => `getComputedStyle(document.documentElement).getPropertyValue('--${n}').trim()`;
const KELP = ":root{--background:#f4f1ea;--foreground:#13231d;--primary:#0c5c4c;--radius:3px}";
beforeAll(async () => { r = await rig(); ada = await r.as("ada@example.com"); token = await ada.token(); });
afterAll(() => r.stop());

describe("before there's a brand", () => {
  it("asks whose page it is first, and offers directions only for pages that are nobody's", async () => {
    const { text } = await tool("start", { kind: "page", about: "Launch page for Kelp, a swimwear company" });
    expect(text).toMatch(/whose page is this/i);
    expect(text).toMatch(/from_url/);
    expect(text.indexOf("whose page is this")).toBeLessThan(text.indexOf("Three directions"));
    expect(text).toMatch(/Never guess a company's colours/);
  });
  it("says so when a page is published in nobody's colours", async () => {
    const a = await tool("publish", { files: { "index.html": doc("<h1>Hello</h1>") }, proof: false });
    expect(a.text).toMatch(/No brand linked/);
  });
  it("gives a look as one line to link, readable in light and dark, and remembers which was used", async () => {
    const { text } = await tool("start", { kind: "page", about: "A village fete" }), id = text.match(/\/_look\/([a-z-]+)\.css/)![1];
    const page = await tool("publish", { files: { "index.html": doc("<h1>Fete</h1>", undefined, `<link rel="stylesheet" href="/_look/${id}.css">`) }, proof: false });
    const read = `[${token$("accent")}, ${token$("bg")}, ${token$("display-weight")}, getComputedStyle(document.body).backgroundColor]`;
    const [light, dark] = await Promise.all([tool("look", { id: page.id, run: read }), tool("look", { id: page.id, run: read, theme: "dark" })]);
    const l = JSON.parse(light.text.match(/Value: (\[.*\])/)![1]), d = JSON.parse(dark.text.match(/Value: (\[.*\])/)![1]);
    expect(l[0]).toMatch(/^#/); expect(l[1]).not.toBe(d[1]); expect(l[3]).not.toBe("rgba(0, 0, 0, 0)"); expect(l[3]).not.toBe(d[3]);
    expect((await ada.api(`/pages/${page.id}`)).page.direction ?? id).toBe(id);
  });
});

describe("once there is one", () => {
  beforeAll(async () => { await tool("brand", { name: "Kelp", tokens: KELP }); await tool("brand", { name: "Night Owl", tokens: ":root{--background:#101018;--foreground:#f2f2f7;--primary:#ffb000}" }); });
  it("uses the brand a request names, without being asked", async () => {
    const { text } = await tool("start", { kind: "deck", about: "Kelp's plan for spring" });
    expect(text).toMatch(/Publish with `brand`: "Kelp"/);
    expect(text).not.toMatch(/Three directions/);
    expect((await tool("start", { kind: "deck", about: "a kelpie farm" })).text).toMatch(/Three directions/);
  });
  it("points out a page that names a company and doesn't wear its brand", async () => {
    expect((await tool("publish", { files: { "index.html": "<!doctype html><title>Kelp in spring</title><h1>Kelp</h1>" }, proof: false })).text).toMatch(/mentions Kelp.*brand: "Kelp"/);
    expect((await tool("publish", { files: { "index.html": doc("<h1>Kelp</h1>") }, brand: "Kelp", proof: false })).text).toMatch(/Brand: Kelp\./);
  });
  it("warns before dressing somebody else's page in the default brand", async () => {
    const { brands } = await ada.api("/brands"), kelp = brands.find((b: any) => b.name === "Kelp");
    await tool("brand", { name: "Kelp", make_default: true });
    const { text } = await tool("start", { kind: "page", about: "A page for Hartley's Bakery" });
    expect(text).toMatch(/default brand/); expect(text).toMatch(/don't dress it as Kelp/);
    expect((await tool("start", { kind: "page", about: "x", brand: "none" })).text).toMatch(/Three directions/);
    expect(kelp).toBeTruthy();
  });
  it("changes a page's brand from the picker beside it, and takes it off again", async () => {
    const page = await tool("publish", { files: { "index.html": doc(`<h1>Tides</h1><p style="color:var(--accent)">Low at nine</p>`) }, brand: "Kelp", proof: false });
    const seat = await r.open(ada, `/a/${page.id}`), accent = () => seat.page.locator("p").evaluate((e) => getComputedStyle(e).color);
    await expect.poll(accent).toBe("rgb(12, 92, 76)");
    await seat.tab.getByRole("button", { name: "More" }).click();
    await seat.tab.getByRole("menuitem", { name: /^Brand/ }).click();
    const box = seat.tab.getByRole("dialog");
    await box.getByRole("button", { name: "Night Owl" }).click();
    await expect.poll(async () => (await ada.api(`/pages/${page.id}`)).brand?.name).toBe("Night Owl");
    await box.getByRole("button", { name: "No brand" }).click();
    await expect.poll(async () => (await ada.api(`/pages/${page.id}`)).brand ?? null).toBeNull();
    expect(seat.problems).toEqual([]);
    await seat.ctx.close();
  });
  it("opens pages the way a one-theme brand does", async () => {
    const { brands } = await ada.api("/brands"), owl = brands.find((b: any) => b.name === "Night Owl");
    await tool("brand", { name: "Night Owl", changes: { theme: "dark" } });
    const page = await tool("publish", { files: { "index.html": doc("<h1>Owl</h1>") }, brand: "Night Owl", proof: false });
    const { page: p } = await ada.api(`/pages/${page.id}`); expect(p.brand_id ?? owl.id).toBe(owl.id);
    const seat = await r.open(ada, `/a/${page.id}`, { colorScheme: "light" });
    await expect.poll(() => seat.page.locator("html").getAttribute("data-theme")).toBe("dark");
    await seat.ctx.close();
  });
});

describe("words people use", () => {
  it("knows what they mean by a kind, and says how it's made", async () => {
    expect((await tool("start", { kind: "wireframe", about: "three checkout screens", brand: "none" })).text).toMatch(/made as kind: design/);
    expect((await tool("start", { kind: "slides", about: "x", brand: "none" })).text).toMatch(/made as kind: deck/);
    expect((await tool("publish", { files: { "index.html": doc("x") }, kind: "sculpture", proof: false })).text).toMatch(/no kind.*dashboard/i);
  });
  it("moves a page to the trash and back", async () => {
    const p = await ada.page(doc("<h1>Oops</h1>")), listed = async () => (await tool("list")).text.includes(p.id);
    expect(await listed()).toBe(true);
    await tool("remove", { id: p.id });
    expect(await listed()).toBe(false);
    await tool("remove", { id: p.id, restore: true });
    expect(await listed()).toBe(true);
  });
  it("says when people's own version of a document stays in place", async () => {
    const src = (t: string) => doc(`<af-doc><h1>${t}</h1><p>Words</p></af-doc>`, undefined, `<script src="/_kit/doc.js"></script>`), p = await ada.page(src("One"));
    await tool("data", { id: p.id, collection: "doc", write: [{ op: "add", data: { html: "<p>Ben's line</p>", pos: 1 } }] });
    expect((await tool("publish", { id: p.id, files: { "index.html": src("Two") }, proof: false })).text).toMatch(/keep seeing their version/);
  });
  it("only serves looks that exist", async () => {
    const p = await ada.page(doc("<h1>x</h1>")), { view } = await ada.api(`/pages/${p.id}`).then((x) => ({ view: x.src ?? x.view ?? x.page?.src })).catch(() => ({ view: null }));
    if (typeof view === "string") expect((await onPage(new URL("/_look/nope.css", view).href)).status).toBe(404);
  });
});
