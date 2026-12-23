import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bench, doc, kit } from "./helpers.ts";

/** What the check after publishing notices. */
let b: Awaited<ReturnType<typeof bench>>;
beforeAll(async () => { b = await bench({ PROOFS_AT_ONCE: "5" }); });
afterAll(() => b.r.stop());
const tool: typeof b.tool = (...a) => b.tool(...a), ask: typeof b.ask = (...a) => b.ask(...a), check: typeof b.check = (...a) => b.check(...a);

describe.concurrent("what the check notices", () => {
  it.each([
    ["a pale edge left round the page", `<main style="background:#123;color:#fff;min-height:100vh"><h1>Night</h1></main>`, /edge of #ffffff shows all the way round/],
    ["figures that run together", `<style>td{padding:0}</style><table><tr><td>1,200</td><td>3,400</td></tr></table>`, /cells run into each other/],
    ["words lost on a picture", `<canvas id="c" width="800" height="400" style="position:absolute;inset:0"></canvas><h1 style="position:relative;color:#fff;margin:60px">Pale on pale</h1><script>const x=c.getContext("2d");x.fillStyle="#cde8f7";x.fillRect(0,0,800,400)</script>`, /get lost in it/],
    ["words that sit on other words", `<p style="position:absolute;top:40px;left:20px;font-size:30px">First line here</p><p style="position:absolute;top:44px;left:24px;font-size:30px">Second line here</p>`, /on top of each other/],
    ["words against the side of their box", `<div style="margin:40px;background:#114;color:#fff;padding:20px 0"><p>Tickets go on sale on Friday at nine</p></div>`, /touch the side/],
    ["blanks left to fill in", `<p>With [Manager's name] and [fill in]</p>`, /Still to be filled in.*Manager's name.*fill in/],
    ["words below a screen that doesn't scroll", `<style>html,body{height:100%;overflow:hidden}</style><h1>Queue</h1><div style="height:900px"></div><p style="margin-top:-60px">Nobody sees this line</p>`, /doesn't scroll/],
    ["a token nobody set", `<p style="color:var(--brnad)">Hi</p>`, /var\(--brnad\)/],
  ])("%s", async (_, body, say) => { expect(await check(doc(body).replace(/<style>body\{[^<]*<\/style>/, ""))).toMatch(say); });
  it("a document with nothing to look at, and leaves one alone that has something", async () => {
    const para = `<h2>Part</h2><p>${"Plain words that go on. ".repeat(40)}</p>`, long = para.repeat(6);
    expect(await check(kit("doc", `<af-doc><h1>Report</h1>${long}</af-doc>`), "doc")).toMatch(/nothing to look at/);
    expect(await check(kit("doc", `<af-doc><h1>Report</h1><p class="huge">£212k<small>a year</small></p>${long}</af-doc>`), "doc")).not.toMatch(/nothing to look at/);
  });
  it("the screens a page names, and says when one can't be reached", async () => {
    const page = doc(`<h1>Game</h1><button onclick="document.body.insertAdjacentHTML('beforeend','<p style=\\'color:#eee;background:#fff\\'>You lost this round</p>')">Lose</button>`, { screens: { Lost: [{ click: "Lose" }], Won: "win()" } });
    const a = await tool("publish", { files: { "index.html": page }, kind: "game", brand: "none" });
    expect(a.text).toMatch(/Lost: p/); expect(a.text).toMatch(/"Won" couldn't be reached.*win is not defined/); expect(a.images.length).toBeGreaterThanOrEqual(2);
    expect(await check(doc("<h1>Game</h1>"), "game")).toMatch(/Only the first screen was checked/);
  });
  it("takes steps and JavaScript in one list, and says plainly when a screen is written wrongly", async () => {
    const mixed = doc(`<button onclick="this.textContent='Go on'">Start</button><output id="o"></output>`, { screens: { Later: [{ click: "Start" }, "o.textContent = 'Level 9'"] } });
    expect(await check(mixed, "game")).not.toMatch(/couldn't be reached/);
    await expect(check(doc("<h1>Game</h1>", { screens: { Later: [{ clik: "Start" }] } }), "game")).rejects.toThrow(/screens\.Later should be JavaScript in a string, one step, or a list/);
  });
  it("a first screen of one flat colour, and words hidden behind what's drawn on them", async () => {
    expect(await check(doc(`<style>body{margin:0;background:#123}main{height:100vh;opacity:0}</style><main><h1>Jazz night</h1></main>`))).toMatch(/one flat colour/);
    expect(await check(doc(`<h1>Doors at eight</h1><p style="position:relative;font-size:30px;color:#fff;background:#111;padding:30px">Seen <span style="position:relative;display:inline-block;background:#fff">Lost words here</span></p>`))).toMatch(/Lost words here/);
  });
  it("a grid of cards with a hole in it, and leaves full rows alone", async () => {
    const cards = (n: number) => doc(`<style>.g{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}.g>div{background:#eef;padding:30px;border-radius:12px}</style><h1>Breads</h1><div class="g">${`<div><h3>Rye</h3><p>Dark and close</p></div>`.repeat(n)}</div>`);
    expect(await check(cards(4))).toMatch(/4 boxes in 3 columns leave a hole/);
    expect(await check(cards(6))).not.toMatch(/leave a hole/);
  });
  it("a page that asks an AI model, since there isn't one here", async () => {
    expect(await check(doc(`<h1>Ask</h1><button onclick="go()">Go</button><script>const go = async () => { document.querySelector("h1").textContent = await window.claude.complete("Hi"); };</script>`))).toMatch(/asks an AI model/);
    const p = await b.ada.page(doc(`<h1>Ask</h1><script>artifactor.ready.then(() => window.claude.complete("Hi")).catch((e) => { document.querySelector("h1").textContent = e.message; });</script>`));
    expect((await tool("look", { id: p.id, run: "document.querySelector('h1').textContent" })).text).toMatch(/no AI model/);
  });
  it("a weekday that isn't that date's", async () => {
    expect(await check(doc(`<h1>Market</h1><p>Monday 25 December 2026, from nine</p>`))).toMatch(/2026 is a Friday/);
    expect(await check(doc(`<h1>Market</h1><p>Friday 25 December 2026, from nine</p>`))).not.toMatch(/don't agree/);
  });
  it("how it prints: the sheets, what's cut off, and a poster that takes two", async () => {
    const wide = await tool("publish", { files: { "index.html": kit("doc", `<af-doc><h1>Report</h1><p>${"Plain words that go on. ".repeat(60)}</p></af-doc>`) }, kind: "doc", brand: "none" });
    expect(wide.text).toMatch(/and on paper/);
    const p = await check(doc(`<style>@page{size:A3;margin:0}body{margin:0}main{height:3000px;background:#fd3}</style><main><h1>Jazz</h1><p style="margin-top:2000px">Doors at eight</p></main>`), "poster");
    expect(p).toMatch(/Printed, this poster takes \d sheets/);
  });
  it("a page as if it already held records", async () => {
    const a = await tool("publish", { files: { "index.html": doc(`<ul></ul><script type="module">artifactor.db("jobs").live((x) => { document.querySelector("ul").innerHTML = x.map((j) => "<li>" + j.name + "</li>").join(""); });</script>`, { db: { jobs: {} } }) }, kind: "app", brand: "none" });
    const seen = await tool("look", { id: a.id, data: { jobs: [{ name: "Bins" }, { name: "Dishes" }] }, run: "document.querySelector('ul').textContent" });
    expect(seen.text).toContain("BinsDishes");
    expect((await tool("look", { id: a.id, run: "document.querySelector('ul').textContent" })).text).not.toContain("Bins");
  });
  it("every page of a site, not only the first", async () => {
    const a = await tool("publish", { files: { "index.html": doc("<h1>Home</h1>"), "prices.html": doc(`<h1>Prices</h1><p style="color:#eee;background:#fff">Adults £13 a visit</p>`) }, kind: "site", brand: "none" });
    expect(a.text).toMatch(/hard to read.*prices\.html: p/); expect(a.images.length).toBeGreaterThanOrEqual(2);
    expect((await tool("look", { id: a.id, path: "prices.html", run: "document.querySelector('h1').textContent" })).text).toContain('"Prices"');
    await expect(tool("look", { id: a.id, path: "menu.html" })).rejects.toThrow(/no "menu\.html".*prices\.html/);
  });
  it("what guests see, when that isn't what the owner sees, and uses it for the preview", async () => {
    const a = await tool("publish", { files: { "index.html": doc(`<h1>Party</h1><div id="host" hidden>Only the host reads this long line of notes to self</div><p id="g" hidden style="color:#eee;background:#fff">Hello guest</p><script>artifactor.ready.then(()=>{(artifactor.me.can.edit?host:g).hidden=false})</script>`, { db: { replies: {} } }) }, kind: "page", brand: "none" });
    expect(a.text).toMatch(/see something else than you do/); expect(a.text).toMatch(/hard to read.*\[as a contributor\]/);
    const { page } = await b.ada.api(`/pages/${a.id}`), v = await b.ada.api(`/pages/${a.id}/versions`); expect(page.thumb ?? null).not.toBe(v.versions[0].thumb);
  });
  it("words with something drawn over them, and not a button that floats above the page", async () => {
    expect(await check(doc(`<h1 style="margin:60px">Doors at eight</h1><div style="position:absolute;left:0;top:0;width:60%;height:300px;background:#c30"></div>`))).toMatch(/Something is drawn over these words/);
    expect(await check(doc(`<h1>Doors at eight</h1><div style="height:2600px"></div><p>That's all</p><a href="#x" style="position:fixed;left:20px;bottom:20px;background:#111;color:#fff;padding:14px 20px">Book now</a>`))).not.toMatch(/drawn over/);
  });
  it("words the colour of the drawing behind them, on each frame of a canvas", async () => {
    const story = (y: number) => kit("canvas", `<af-canvas><af-frame name="Square" size="square"><h2 style="font-size:90px;padding:80px">Half price</h2></af-frame><af-frame name="Story" width="1080" height="1920" bare><div style="position:relative;height:100%;background:#0b2f4e"><svg viewBox="0 0 1080 1920" style="position:absolute;inset:0;width:100%;height:100%"><rect y="1200" width="1080" height="720" fill="#ff5a3c"/><symbol id="hull" viewBox="0 0 960 260"><path d="M0 0h960v260H0z" fill="#0b2239"/></symbol><use href="#hull" x="60" y="1300" width="960" height="260"/></svg><b style="position:absolute;left:100px;top:${y}px;font:800 110px sans-serif;color:#0b2239">6 Jan to 14 Feb</b></div></af-frame></af-canvas>`);
    expect(await check(story(1360), "design")).toMatch(/(can't be seen|hard to make out).*6 Jan to 14 Feb/); expect(await check(story(1640), "design")).not.toMatch(/can't be seen|hard to make out/);
  });
  it("words that run off the side of a drawing, a chart with nothing in it, and type the page didn't bring", async () => {
    const text = await check(kit("chart", `<h1 style="font-family:Georgia;font-size:80px">Four days</h1><svg viewBox="0 0 400 100" width="800"><text x="330" y="60" font-size="22">High water at noon</text></svg><af-chart type="bar" label="Sales">{"x":[],"values":[]}</af-chart>`));
    expect(text).toMatch(/cut off/); expect(text).toMatch(/chart/i); expect(text).toMatch(/set in Georgia/);
  });
  it("what's written on a kit's element that it doesn't know, and elements that don't exist", async () => {
    const text = await check(kit("chart", `<h1>Sales</h1><af-chart type="bar" label="Sales" legend="top">{"x":["A","B"],"values":[1,2]}</af-chart><af-card>Hello</af-card>`));
    expect(text).toMatch(/<af-chart> has no "legend".*It knows: .*highlight/); expect(text).toMatch(/There is no <af-card>/);
  });
});
