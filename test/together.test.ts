import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { doc, rig, until, type Account, type Rig } from "./helpers.ts";

/** Comments, text editing, tweaks and brands, with two people looking. */
let r: Rig, ada: Account, ben: Account;
beforeAll(async () => { r = await rig(); [ada, ben] = await Promise.all([r.as("ada@example.com"), r.as("ben@example.org")]); });
afterAll(() => r.stop());

describe("working on a page together", () => {
  const PAGE = doc(`<h1>Plan for spring</h1><p id="a">We open on the first of <em>April</em>.</p><p id="b">Bring a coat.</p>`, { tweaks: [{ label: "Heading size", type: "range", var: "--big", min: 20, max: 90, unit: "px", value: 40 }] }, `<style>h1{font-size:var(--big)}</style>`);

  it("pins a comment to an element, shows it to the owner, and finds it again after an edit", async () => {
    const p = await ada.page(PAGE);
    await ada.api(`/pages/${p.id}/share`, { visibility: "link", role: "commenter" });
    const [a, b] = await Promise.all([r.open(ada, `/a/${p.id}?panel=comments`), r.open(ben, `/a/${p.id}?panel=comments`)]);
    await b.page.locator("#b").waitFor();
    await b.tab.getByRole("button", { name: "Point at it" }).click();
    await b.page.locator("#b").click();
    await b.tab.getByRole("textbox", { name: "Comment" }).fill("Or an umbrella?");
    await b.tab.getByRole("button", { name: "Comment", exact: true }).last().click();
    await a.tab.getByText("Or an umbrella?").waitFor();
    const { threads } = await ada.api(`/pages/${p.id}/threads`);
    expect(threads[0].anchor).toMatchObject({ path: "#b", text: "Bring a coat." });
    // The element moves and loses its id, but the words still lead to it.
    await ada.put(p.id, PAGE.replace(`<p id="b">Bring a coat.</p>`, "").replace("<h1>", "<p>Bring a coat.</p><h1>"));
    await a.page.locator("p").first().getByText("Bring a coat.").waitFor();
    expect(await a.tab.getByText("no longer on the page").count()).toBe(0);
    await a.tab.getByRole("button", { name: /Bring a coat/ }).click();
    await a.tab.getByRole("textbox", { name: "Reply" }).fill("Good idea");
    await a.tab.getByRole("textbox", { name: "Reply" }).press("Enter");
    await b.tab.getByText("Good idea").waitFor();
    await a.tab.getByRole("button", { name: "Resolve" }).click();
    await b.tab.getByText("Show 1 resolved").waitFor();
    expect([...a.problems, ...b.problems]).toEqual([]);
    await Promise.all([a.ctx.close(), b.ctx.close()]);
  });

  it("edits words on the page and writes them back to the source", async () => {
    const p = await ada.page(PAGE), a = await r.open(ada, `/a/${p.id}`);
    await a.page.locator("#a").waitFor();
    await a.tab.getByRole("button", { name: "More" }).click();
    await a.tab.getByRole("menuitemcheckbox", { name: /Edit text/ }).click();
    await a.page.locator("[data-af-src]").first().waitFor();
    await a.page.locator("#b").dblclick();
    await a.tab.keyboard.type("Bring boots & a hat.");
    await a.tab.keyboard.press("Enter");
    await until(async () => (await ada.api(`/pages/${p.id}`)).version.n === 2);
    const src = (await ada.raw(`/pages/${p.id}/source`)).body as string;
    expect(src).toBe(PAGE.replace("Bring a coat.", "Bring boots &amp; a hat."));
    expect(a.problems).toEqual([]);
    await a.ctx.close();
  });

  it("previews a tweak for the editor alone, then saves it for everyone", async () => {
    const p = await ada.page(PAGE);
    await ada.api(`/pages/${p.id}/share`, { visibility: "link" });
    const [a, b] = await Promise.all([r.open(ada, `/a/${p.id}?panel=tweaks`), r.open(ben, `/a/${p.id}`)]);
    const size = (s: typeof a) => s.page.locator("h1").evaluate((e) => getComputedStyle(e).fontSize);
    expect(await size(b)).toBe("40px");
    await a.tab.getByRole("slider", { name: "Heading size" }).fill("72");
    expect(await until(async () => (await size(a)) === "72px")).toBe(true);
    expect(await size(b)).toBe("40px");
    await a.tab.getByRole("button", { name: "Save for everyone" }).click();
    expect(await until(async () => { try { return (await size(b)) === "72px"; } catch { return false; } })).toBe(true);
    await Promise.all([a.ctx.close(), b.ctx.close()]);
  });

  it("leaves the page's own dark colours alone until a tweak is changed, and keeps attribute tweaks for everyone", async () => {
    const p = await ada.page(doc(`<h1 style="color:var(--accent)">Hello</h1>`, { tweaks: [{ label: "Accent", type: "color", var: "--accent", value: "#b93420" }, { label: "Compact", type: "toggle", attr: "data-compact", value: false }] }, "<style>:root{--accent:#b93420}@media(prefers-color-scheme:dark){:root{--accent:#ff8d72}}[data-compact] h1{font-size:19px}</style>"));
    const a = await r.open(ada, `/a/${p.id}?panel=tweaks`, { colorScheme: "dark" }), h1 = (s: typeof a, k: "color" | "fontSize") => s.page.locator("h1").evaluate((e, k) => getComputedStyle(e)[k], k);
    expect(await h1(a, "color")).toBe("rgb(255, 141, 114)");
    await a.tab.getByRole("switch", { name: "Compact" }).click();
    expect(await until(async () => (await h1(a, "fontSize")) === "19px")).toBe(true);
    await a.tab.getByRole("button", { name: "Save for everyone" }).click();
    await a.tab.getByText("Saved for everyone").waitFor();
    await ada.api(`/pages/${p.id}/share`, { visibility: "link" });
    const b = await r.open(ben, `/a/${p.id}`, { colorScheme: "dark" });
    expect(await h1(b, "fontSize")).toBe("19px");
    expect(await h1(b, "color")).toBe("rgb(255, 141, 114)");
    await Promise.all([a.ctx.close(), b.ctx.close()]);
  });

  it("repaints open pages when their brand changes, without reloading them", async () => {
    const { brand } = await ada.api("/brands", { name: "Fern", spec: { light: { accent: "#0a7a5a" } } });
    const p = await ada.page(doc(`<h1 style="color:var(--accent)">Hello</h1>`), { brand: brand.id });
    const a = await r.open(ada, `/a/${p.id}`), color = () => a.page.locator("h1").evaluate((e) => getComputedStyle(e).color);
    expect(await until(async () => (await color()) === "rgb(10, 122, 90)")).toBe(true);
    await a.page.locator("h1").evaluate(() => { (window as any).still = true; });
    await ada.api(`/brands/${brand.id}`, { spec: { ...brand.spec, light: { ...brand.spec.light, accent: "#a01f5c" } } }, "PUT");
    expect(await until(async () => (await color()) === "rgb(160, 31, 92)")).toBe(true);
    expect(await a.page.locator("h1").evaluate(() => (window as any).still)).toBe(true);
    await a.ctx.close();
  });
});
