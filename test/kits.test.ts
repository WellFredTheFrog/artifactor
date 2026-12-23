import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bench, doc, kit } from "./helpers.ts";

/** What the charts and slides promise, measured in a real page. */
let b: Awaited<ReturnType<typeof bench>>;
beforeAll(async () => { b = await bench(); });
afterAll(() => b.r.stop());
const tool: typeof b.tool = (...a) => b.tool(...a), ask: typeof b.ask = (...a) => b.ask(...a), check: typeof b.check = (...a) => b.check(...a);

describe("charts", () => {
  const D = (a: string, d: object) => `<af-chart ${a} height="240">${JSON.stringify(d)}</af-chart>`;
  it("draws every type, each with a table for screen readers and without a fault", async () => {
    const x = ["Mon", "Tue", "Wed"], two = [{ name: "A", values: [3, 5, 4] }, { name: "B", values: [2, 2, 6] }];
    const all: [string, object][] = [["line", { x, series: two }], ["area", { x, series: two }], ["bar", { x, series: two }], ["stack", { x, series: two }], ["hbar", { x, values: [3, 5, 4] }], ["split", { x, series: two }], ["range", { x, series: two }], ["slope", { x: ["2025", "2026"], series: [{ name: "A", values: [3, 5] }, { name: "B", values: [6, 2] }] }],
      ["waterfall", { x: ["Start", "Sales", "End"], values: [10, 4, 14], total: ["End"] }], ["funnel", { labels: x, values: [9, 5, 2] }], ["gauge", { value: 62, target: 70 }], ["donut", { labels: x, values: [3, 5, 4] }], ["units", { labels: x, values: [3, 5, 4] }], ["treemap", { labels: x, values: [3, 5, 4] }], ["flow", { links: [{ from: "a", to: "b", value: 3 }, { from: "a", to: "c", value: 2 }] }],
      ["scatter", { points: [{ x: 1, y: 2, label: "p" }, { x: 3, y: 4, label: "q" }] }], ["heat", { rows: ["a", "b"], cols: x, values: [[1, 2, 3], [4, 5, 6]] }], ["calendar", { x: ["2026-01-01", "2026-01-02", "2026-02-10"], values: [1, 2, 3] }], ["timeline", { spans: [{ name: "Build", from: "2026-01-05", to: "2026-02-10", note: "On site" }, { name: "Open", from: "2026-02-20" }] }]];
    const got = await ask(kit("chart", all.map(([t, d]) => D(`type="${t}" label="${t}"`, d)).join("")), `[...document.querySelectorAll("af-chart")].map((c) => { const s = c.shadowRoot.querySelector("svg"); return [c.getAttribute("type"), !!s && s.getBoundingClientRect().height > 60, c.shadowRoot.querySelectorAll(".err").length, !!c.shadowRoot.querySelector(".sr table")]; })`, { full: true });
    for (const [type, drawn, faults, table] of got) expect([type, drawn, faults, table]).toEqual([type, true, 0, true]);
  });
  it("draws from a table and follows it when a figure changes", async () => {
    const page = kit("chart", `<af-chart type="stack" from="#rota" columns="Early,Late" label="Rota"></af-chart><table id="rota"><tr><th>Day</th><th>Early</th><th>Late</th><th>Lead</th></tr><tr><td>Monday</td><td>18</td><td>1,017</td><td>A</td></tr><tr><td>Tuesday</td><td>16</td><td>15</td><td>B</td></tr><tr><td>Total</td><td>34</td><td>32</td><td></td></tr></table>`);
    expect(await ask(page, `document.querySelector("af-chart").data`)).toEqual({ x: ["Monday", "Tuesday"], series: [{ name: "Early", values: [18, 16] }, { name: "Late", values: [1017, 15] }] });
    expect(await ask(page, `(async () => { document.querySelector("#rota").rows[2].cells[1].textContent = "21"; await new Promise((r) => setTimeout(r, 500)); return document.querySelector("af-chart").data.series[0].values; })()`)).toEqual([18, 21]);
  });
  it("shortens days and months together when one doesn't fit", async () => {
    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
    const got = await ask(kit("chart", D('type="bar" label="x"', { x: days, values: [1, 2, 3, 4, 5] })), `[...document.querySelector("af-chart").shadowRoot.querySelectorAll("svg text")].map((t) => t.textContent)`, { width: 390 });
    expect(got).toEqual(expect.arrayContaining(["Mon", "Wed", "Thu"])); expect(got.join()).not.toContain("…");
  });
});

describe("charts that are given a size", () => {
  it("keep to it, whatever the type", async () => {
    const x = ["Mon", "Tue", "Wed"], all: [string, object][] = [["heat", { rows: ["a", "b", "c", "d", "e", "f", "g", "h"], cols: x, values: Array(8).fill([1, 2, 3]) }], ["units", { labels: ["Never got their data in", "Could not get any help", "All of the other reasons together"], values: [48, 9, 33] }], ["calendar", { x: ["2026-01-01", "2026-01-02", "2026-03-10"], values: [1, 2, 3] }], ["hbar", { x, values: [3, 5, 4] }], ["treemap", { labels: x, values: [3, 5, 4] }]];
    const got = await ask(kit("chart", all.map(([t, d]) => `<af-chart type="${t}" label="${t}" height="260">${JSON.stringify(d)}</af-chart>`).join("")), `[...document.querySelectorAll("af-chart")].map((c) => [c.getAttribute("type"), Math.round(c.shadowRoot.querySelector("svg").getBoundingClientRect().height)])`, { full: true });
    for (const [type, h] of got) expect(h, type).toBeLessThanOrEqual(262);
  });
  it("draw figures that jump about as straight lines, and gentle ones as a curve", async () => {
    const line = (v: number[]) => `<af-chart type="line" label="l" height="240">${JSON.stringify({ x: v.map((_, i) => `d${i}`), values: v })}</af-chart>`;
    expect(await ask(kit("chart", line([2, 9, 1, 8, 3, 9, 2]) + line([1, 2, 4, 7, 9, 10, 10])), `[...document.querySelectorAll("af-chart")].map((c) => [...c.shadowRoot.querySelectorAll("path")].some((p) => /C/.test(p.getAttribute("d"))))`)).toEqual([false, true]);
  });
});

describe("slides", () => {
  const deck = (s: string) => kit("deck", `<af-deck>${s}</af-deck>`);
  it("keeps a long title inside the slide, whichever way it grows", async () => {
    const got = await ask(deck(`<section data-layout="cover" data-tone="band"><h1>Most of the new customers who left us this year had never managed to get started in the first place</h1><p>Two hundred and twelve answers</p></section>`), `(() => { const s = document.querySelector("af-deck section").getBoundingClientRect(), h = document.querySelector("h1").getBoundingClientRect(); return [h.top >= s.top, h.bottom <= s.bottom]; })()`);
    expect(got).toEqual([true, true]);
  });
  it("lets a short quote, a short table and a single figure fill the room", async () => {
    const got = await ask(deck(`<section data-layout="quote"><blockquote>Error 14.</blockquote><p>A customer</p></section><section data-layout="chart"><h2>Costs</h2><div><table><tr><th>Rent</th><td data-num>£900</td></tr><tr><th>Light</th><td data-num>£80</td></tr></table></div></section><section data-layout="number"><b>14</b><h2>months empty</h2></section>`), `[...document.querySelectorAll("blockquote,td,section>b")].map((e) => Math.round(parseFloat(getComputedStyle(e).fontSize)))`);
    expect(got[0]).toBeGreaterThan(150); expect(got[1]).toBeGreaterThan(44); expect(got.at(-1)).toBeGreaterThan(400);
  });
  it("keeps a chart off the running line, even one that was given a height", async () => {
    const page = `<af-deck foot="Survey"><section data-layout="cover"><h1>A</h1></section><section data-layout="chart"><h2>A finding that runs on to a second line because it has a good deal to say for itself</h2><af-chart type="units" label="Why" height="900">{"labels":["One","Two"],"values":[60,40]}</af-chart></section></af-deck>`;
    expect(await check(kit("deck", page), "deck")).not.toMatch(/runs \d+px past/);
  });
  it("draws quote marks once, though they were typed as well", async () => {
    expect(await ask(deck(`<section data-layout="quote"><blockquote>“Error 14. That was <em>it</em>.”</blockquote><p>A customer</p></section>`), `document.querySelector("blockquote").textContent`)).toBe("Error 14. That was it.");
  });
  it("keeps who does what by when, typed on the slide", async () => {
    const page = deck(`<section data-layout="actions"><h2>By Friday</h2><ul><li data-who="Ana"><b>Call the landlord</b><p>Ask about the lease.</p></li><li><b>Order the oven</b></li></ul></section>`), all = `[...document.querySelectorAll("[data-ask]")].map((e) => e.textContent)`;
    expect(await ask(page, all)).toEqual(["Ana", "", "", ""]);
    expect(await ask(page, all, { steps: [{ click: "[aria-label='By when: Order the oven']" }, { press: "9" }, { press: "Enter" }, { wait: 700 }, { reload: true }] })).toEqual(["Ana", "", "", "9"]);
    expect(await ask(page, `document.querySelector("[data-ask]").isContentEditable`, { as: "viewer" })).toBe(false);
  });
  it("says when a deck is only words", async () => {
    const words = (n: number) => `<section data-layout="list"><h2>Point ${n}</h2><ul><li><b>One</b> thing</li><li><b>Two</b> things</li></ul></section>`;
    const text = await check(deck(`<section data-layout="cover"><h1>Plan</h1></section>${[1, 2, 3, 4].map(words).join("")}`), "deck");
    expect(text).toMatch(/cover is words on a flat colour/); expect(text).toMatch(/Slides \d to \d are words on the same ground/);
  });
});

describe("what else the kits promise", () => {
  it("a chart takes what to highlight from its tag", async () => {
    const got = await ask(kit("chart", `<af-chart type="hbar" label="x" highlight="Actual">{"x":["Plan","Actual"],"values":[9,10]}</af-chart>`), `[...document.querySelector("af-chart").shadowRoot.querySelectorAll("path")].map((p) => p.getAttribute("fill"))`);
    expect(got[0]).toMatch(/color-mix/); expect(got[1]).not.toMatch(/color-mix/);
  });
  it("a chart keeps its figures in a document whose scripts come last", async () => {
    const page = doc(`<af-doc><h1>Plan</h1><af-chart type="bar" label="Sales">{"x":["A","B"],"values":[1,2]}</af-chart></af-doc><script src="/_kit/chart.js"></script><script src="/_kit/doc.js"></script>`);
    expect(await ask(page, `document.querySelector("af-chart").data?.values`)).toEqual([1, 2]);
  });
  it("a document keeps a drawing that uses a shape twice, and drops uses inside uses", async () => {
    const page = kit("doc", `<af-doc><h1>Bread</h1><svg viewBox="0 0 100 40" role="img" aria-label="Loaves"><defs><g id="l"><rect width="20" height="20"/></g></defs><use href="#l"/><use href="#l" x="30"/><g id="deep"><use href="#l" x="60"/></g></svg></af-doc>`);
    expect(await ask(page, `[...document.querySelectorAll("use")].map((u) => u.getAttribute("href") + (u.getAttribute("x") ?? ""))`)).toEqual(["#l", "#l30"]);
  });
  it("a figure shrinks to the column it's in", async () => {
    const got = await ask(kit("chart", `<div style="width:170px"><af-stat label="Takings" value="1284000" format="£0,0"></af-stat></div>`), `(() => { const s = document.querySelector("af-stat"); return [...s.shadowRoot.querySelectorAll("*")].every((e) => e.getBoundingClientRect().right <= s.getBoundingClientRect().right + 1); })()`);
    expect(got).toBe(true);
  });
  it("a sheet reads bars from a heading cell, parts columns narrowly, and answers before it's ready", async () => {
    const page = kit("sheet", `<af-sheet label="Costs"><table><tr><th data-k="head">Item</th><th data-k="head" data-bar>Cost</th><th data-k="head"></th><th data-k="head">Who</th></tr><tr><td>Hall</td><td>240</td><td></td><td>Ana</td></tr><tr><td>Food</td><td>120</td><td></td><td>Ben</td></tr></table></af-sheet><script>window.early = document.querySelector("af-sheet").value?.("B2") ?? null</script>`);
    const got = await ask(page, `(() => { const g = document.querySelector("af-sheet").shadowRoot, w = [...g.querySelectorAll("col")].map((c) => parseFloat(c.style.width)); return [g.querySelectorAll("td.bar").length, w[3] < 50, document.querySelector("af-sheet").value("B2"), window.early]; })()`);
    expect(got).toEqual([2, true, 240, null]);
  });
  it("a board stands a few columns side by side, though an arrow runs between two of them", async () => {
    const page = kit("board", `<af-board label="Retro"><script type="application/json">${JSON.stringify({ items: [{ id: "a", type: "frame", text: "Keep" }, { id: "b", type: "frame", text: "Hurt" }, { id: "c", type: "frame", text: "Try" }, ...["a", "a", "a", "b", "b", "b"].map((f, i) => ({ id: `n${i}`, type: "note", in: f, text: `Note ${i}` })), { id: "t", type: "box", in: "c", text: "Do it" }], arrows: ["n4 -> t"] })}</script></af-board>`);
    const y = await ask(page, `[...document.querySelector("af-board").shadowRoot.querySelectorAll(".frame")].map((f) => f.style.top)`);
    expect(new Set(y).size).toBe(1); expect(y).toHaveLength(3);
  });
  it("a few words on a deck's stairs are set large enough to read", async () => {
    const got = await ask(kit("deck", `<af-deck><section data-layout="steps"><h2>It is fixed</h2><ol><li><b>October</b><p>A bad batch.</p></li><li><b>Now</b><p>Fixed.</p></li><li><b>Next</b><p>We watch it.</p></li></ol></section></af-deck>`), `parseFloat(getComputedStyle(document.querySelector("li p")).fontSize)`);
    expect(got).toBeGreaterThan(36);
  });
  it("a code to scan opens this page, or wherever it's told", async () => {
    const page = kit("qr", `<af-qr label="Join" address></af-qr><af-qr value="https://a.example/x"></af-qr><script type="module">window.at = artifactor.url</script>`);
    const got = await ask(page, `[window.at, ...[...document.querySelectorAll("af-qr")].map((q) => q.shadowRoot.querySelector("svg").getAttribute("aria-label"))]`);
    expect(got[0]).toMatch(/^https?:\/\/[^/]+\/a\/\w+/); expect(got[1]).toBe(`Join. Code to scan: opens ${got[0]}`); expect(got[2]).toBe("Code to scan: opens https://a.example/x");
  });
});
