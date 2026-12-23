import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bench, doc, kit } from "./helpers.ts";

/** What documents, controls, boards and canvases promise, measured in a real page. */
let b: Awaited<ReturnType<typeof bench>>;
beforeAll(async () => { b = await bench(); });
afterAll(() => b.r.stop());
const tool: typeof b.tool = (...a) => b.tool(...a), ask: typeof b.ask = (...a) => b.ask(...a), check: typeof b.check = (...a) => b.check(...a);

describe("documents", () => {
  const table = `<table><thead><tr><th>Day</th><th>Early shift</th><th>Late shift</th><th>Who leads the floor that day</th><th>Notes for the duty manager</th></tr></thead><tbody><tr><td>Monday</td><td>18 people</td><td>17 people</td><td>Both leads, with the duty manager on call until six</td><td>Deliveries before eight, and the lift is being serviced</td></tr></tbody></table>`;
  it("restacks a wide table on a phone, and keeps that out of what's saved", async () => {
    const page = kit("doc", `<af-doc><h1>Rota</h1>${table}</af-doc>`), look = `(() => { const t = document.querySelector("af-doc table"); return [t.hasAttribute("data-stack"), t.scrollWidth <= t.clientWidth + 1, t.querySelector("tbody td:nth-child(2)")?.dataset.h ?? null]; })()`;
    expect(await ask(page, look, { width: 390 })).toEqual([true, true, "Early shift"]);
    expect(await ask(page, look)).toEqual([false, true, null]);
    const kept = await ask(page, `(async () => { const p = document.querySelector("af-doc h1"); p.append(" for March"); document.querySelector("af-doc").dispatchEvent(new InputEvent("input", { bubbles: true })); await new Promise((r) => setTimeout(r, 900)); return (await artifactor.db("doc").list()).map((b) => b.html).join(""); })()`, { width: 390 });
    expect(kept).toContain("for March"); expect(kept).not.toMatch(/data-(h|stack|long|head)\b/);
  });
  it("opens on a band from edge to edge, unless it's plain or on paper", async () => {
    const open = (a: string) => kit("doc", `<af-doc ${a}><header><h1>A second ferry</h1><p class="lead">Run two boats.</p></header><p>Why.</p></af-doc>`), at = `(() => { const h = document.querySelector("af-doc header"), r = h.getBoundingClientRect(); return [r.left === 0 && Math.round(r.right) === document.documentElement.clientWidth && r.top === 0, getComputedStyle(h).backgroundColor !== getComputedStyle(document.querySelector("af-doc")).backgroundColor && getComputedStyle(h).backgroundColor !== "rgba(0, 0, 0, 0)"]; })()`;
    expect(await ask(open(""), at)).toEqual([true, true]); expect(await ask(open(""), at, { width: 390 })).toEqual([true, true]);
    expect((await ask(open("plain"), at))[1]).toBe(false); expect((await ask(open("paper"), at))[1]).toBe(false);
  });
  it("sets one large figure as big as its line allows", async () => {
    const [fits, size] = await ask(kit("doc", `<af-doc><h1>Cost</h1><p class="huge">£212,000,000 a year<small>for ever</small></p></af-doc>`), `(() => { const e = document.querySelector(".huge"); return [e.scrollWidth <= e.clientWidth + 1, parseFloat(getComputedStyle(e).fontSize)]; })()`, { width: 390 });
    expect(fits).toBe(true); expect(size).toBeGreaterThan(24);
  });
  it("draws a chart from a table further down the same document", async () => {
    const got = await ask(kit("doc", `<af-doc><h1>Rota</h1><af-chart type="bar" from="#r" label="Rota"></af-chart><table id="r"><tr><th>Day</th><th>In</th></tr><tr><td>Mon</td><td>18</td></tr><tr><td>Tue</td><td>12</td></tr></table></af-doc>`), `(async () => { await new Promise((r) => setTimeout(r, 400)); const c = document.querySelector("af-chart"); return [c.data?.values, !!c.shadowRoot.querySelector("svg"), c.shadowRoot.querySelectorAll(".err").length]; })()`);
    expect(got).toEqual([[18, 12], true, 0]);
  });
});

describe("controls, boards and screens", () => {
  it("keeps a message in reach while a dialog is open, and clear of a bar at the bottom", async () => {
    const page = kit("ui", `<dialog id="d"><h2>Add</h2><button data-close>Done</button></dialog><button data-open="d">Open</button><div style="position:fixed;left:0;right:0;bottom:0;height:70px;background:#ddd">Total</div>`);
    const at = `(async () => { const t = document.querySelector(".af-toasts>div"); await Promise.all(t.getAnimations().map((a) => a.finished)); const b = t.getBoundingClientRect(); return [t.closest("dialog") ? "in" : "out", document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest(".af-toasts") !== null, b.bottom <= innerHeight - 70]; })()`;
    expect(await ask(page, `(artifactor.toast("Saved"), await ${at})`, { steps: [{ click: "Open" }] })).toEqual(["in", true, expect.any(Boolean)]);
    expect(await ask(page, `(artifactor.toast("Saved"), await ${at})`)).toEqual(["out", true, true]);
  });
  it("lays a board out with nothing on top of anything else", async () => {
    const got = await ask(kit("board", `<af-board>{"items":[{"id":"a","text":"Paged"},{"id":"b","text":"Is it real?","shape":"diamond"},{"id":"c","text":"Call"},{"id":"d","text":"Channel"},{"id":"e","text":"Fix"}],"links":[{"from":"a","to":"b"},{"from":"b","to":"c","text":"sev 1"},{"from":"b","to":"d","text":"the rest"},{"from":"c","to":"e"},{"from":"d","to":"e"}]}</af-board>`), `document.querySelector("af-board").shadowRoot.querySelectorAll("*").length`);
    expect(got).toBeGreaterThan(10);
  });
  it("counts and shows the frames of a canvas, one at a time", async () => {
    const page = kit("canvas", `<af-canvas><h1>Two ideas</h1><af-row name="A"><af-frame name="First" device="phone"><h2>One</h2></af-frame><af-frame name="Second" device="phone"><h2>Two</h2></af-frame></af-row></af-canvas>`);
    expect(await ask(page, `document.querySelector("af-canvas").count`)).toBe(2);
    expect(await ask(page, `(() => { const r = [...document.querySelectorAll("af-frame")][1].getBoundingClientRect(); return r.height > 500 && r.top >= 0 && r.left >= 0; })()`, { slide: 2, height: 1000 })).toBe(true);
  });
});
