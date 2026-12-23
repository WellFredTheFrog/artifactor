import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bench, doc, kit } from "./helpers.ts";

/** What an agent can try on a page for itself, before trusting it. */
let b: Awaited<ReturnType<typeof bench>>;
beforeAll(async () => { b = await bench(); });
afterAll(() => b.r.stop());
const tool: typeof b.tool = (...a) => b.tool(...a), ask: typeof b.ask = (...a) => b.ask(...a), check: typeof b.check = (...a) => b.check(...a);

describe("trying a page", () => {
  it("holds, drags, moves sliders, loads again, and shows every step", async () => {
    const page = await b.ada.page(doc(`<h1>Try</h1><button id="b">Hold me</button><input type="range" id="s" min="0" max="100" value="10" aria-label="Seats"><div id="k" style="width:40px;height:40px;background:#333"></div><output id="o"></output><script>let t;b.onpointerdown=()=>t=setTimeout(()=>o.textContent="held",300);b.onpointerup=()=>clearTimeout(t);let on=0;k.onpointerdown=()=>on=1;addEventListener("pointermove",(e)=>{if(on)k.style.translate=e.clientX+"px"});addEventListener("pointerup",()=>on=0)</script>`));
    const a = await tool("look", { id: page.id, steps: [{ hold: "Hold me", for: 500 }, { type: { into: "Seats", text: "60" } }, { drag: { from: "#k", to: "200,0" } }], run: "[o.textContent, s.value, k.style.translate !== '']", each: true });
    expect(a.text).toContain('["held","60",true]'); expect(a.images).toHaveLength(1);
  });
  it("takes the exact words over words that contain them, and says when they fit several things", async () => {
    const page = await b.ada.page(doc(`<button onclick="o.textContent='wrong'">Change or remove this line</button><button onclick="o.textContent='right'">Remove this line</button><button>Add a guest</button><button>Add a table</button><output id="o"></output>`));
    expect((await tool("look", { id: page.id, steps: [{ click: "Remove this line" }], run: "o.textContent" })).text).toContain('"right"');
    expect((await tool("look", { id: page.id, steps: [{ click: "Add a" }] })).text).toMatch(/"Add a" fits 2 things/);
  });
  it("finds words whichever apostrophe they're set with, and lists what can be pressed when it can't", async () => {
    const page = await b.ada.page(doc(`<button onclick="o.textContent='yes'">I’ll be there</button><button>I can’t make it</button><output id="o"></output>`));
    expect((await tool("look", { id: page.id, steps: [{ click: "I'll be there" }], run: "o.textContent" })).text).toContain('"yes"');
    await expect(tool("look", { id: page.id, steps: [{ click: "Maybe" }] })).rejects.toThrow(/nothing visible says "Maybe"\. What can be pressed: "I’ll be there"/);
  });
  it("won't press what a person couldn't, and says what's in the way", async () => {
    const page = await b.ada.page(doc(`<button id="a">Under</button><div id="veil" style="position:fixed;inset:0;background:#0008"></div><button id="z" disabled style="position:relative;z-index:2">Off</button>`));
    await expect(tool("look", { id: page.id, steps: [{ click: "#a" }] })).rejects.toThrow(/covers it.*veil/);
    await expect(tool("look", { id: page.id, steps: [{ click: "#z" }] })).rejects.toThrow(/disabled/);
  });
  it("sees the page as somebody else would", async () => {
    const page = await b.ada.page(doc(`<output id="o"></output><script>artifactor.ready.then(()=>o.textContent=String(artifactor.me.can.write))</script>`, { db: { notes: {} } }));
    expect((await tool("look", { id: page.id, run: "o.textContent" })).text).toContain('"true"');
    expect((await tool("look", { id: page.id, as: "viewer", run: "o.textContent" })).text).toContain('"false"');
  });
});
