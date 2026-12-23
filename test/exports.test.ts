import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { strFromU8, unzipSync } from "fflate";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { doc, rig, type Account, type Rig } from "./helpers.ts";

/** Taking a page somewhere else: files that work without this service, and pages that came from another. */
let r: Rig, ada: Account;
beforeAll(async () => { r = await rig(); ada = await r.as("ada@example.com"); });
afterAll(() => r.stop());
const get = async (id: string, f: string) => { const x = await fetch(`${r.url}/api/pages/${id}/export/${f}`, { headers: { cookie: ada.cookie } }); if (!x.ok) throw new Error(await x.text()); return { name: x.headers.get("content-disposition")!, body: new Uint8Array(await x.arrayBuffer()) }; };
const LIST = doc(`<h1>Jobs &amp; <em>chores</em></h1><img src="dot.svg" alt="A dot" width="20"><table><tr><th>What</th><th>Who</th></tr><tr><td>Sweep</td><td>Mo</td></tr></table><ul></ul><button>Add</button><script type="module">
const jobs = artifactor.db("jobs"), ul = document.querySelector("ul");
jobs.live((x) => ul.replaceChildren(...x.map((j) => Object.assign(document.createElement("li"), { textContent: j.name }))));
document.querySelector("button").onclick = () => jobs.add({ name: "New job" });
</script>`, { db: { jobs: {} } }, `<link rel="stylesheet" href="css/site.css">`);

describe("exports", () => {
  it("makes one HTML file that opens from a disk, with its data, and keeps working there", async () => {
    const p = await ada.page(LIST, { files: { "css/site.css": "h1{color:rgb(12,34,56)}", "dot.svg": `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="9"/></svg>` } });
    await ada.api(`/pages/${p.id}/data`, { writes: [{ op: "add", collection: "jobs", data: { name: "Water the plants" } }] });
    const f = join(r.dir, "saved.html");
    writeFileSync(f, (await get(p.id, "html")).body);
    const ctx = await (await r.browser()).newContext({ offline: true }), tab = await ctx.newPage(), bad: string[] = [];
    ctx.setDefaultTimeout(6000);
    tab.on("pageerror", (e) => bad.push(e.message));
    tab.on("requestfailed", (q) => bad.push(q.url()));
    await tab.goto(pathToFileURL(f).href);
    await tab.getByText("Water the plants").waitFor();
    expect(await tab.locator("h1").evaluate((e) => getComputedStyle(e).color)).toBe("rgb(12, 34, 56)");
    expect(await tab.locator("img").evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(0);
    await tab.getByRole("button", { name: "Add" }).click();
    await tab.getByText("New job").waitFor();
    // Chromium often shows a reloaded file its old localStorage, so once isn't proof.
    for (let i = 2; i < 12; i++) {
      await tab.waitForTimeout(100);
      await tab.reload();
      await expect.poll(() => tab.getByText("New job").count(), { timeout: 3000 }).toBe(i - 1);
      await tab.getByRole("button", { name: "Add" }).click();
      await expect.poll(() => tab.getByText("New job").count()).toBe(i);
    }
    expect(bad).toEqual([]);
    await ctx.close();
    const zip = unzipSync((await get(p.id, "zip")).body);
    expect(strFromU8(zip["index.html"])).toBe(LIST);
    expect(Object.keys(zip).sort()).toEqual(["css/site.css", "dot.svg", "index.html"]);
    expect(JSON.parse(strFromU8((await get(p.id, "json")).body)).jobs[0].data.name).toBe("Water the plants");
    const md = strFromU8((await get(p.id, "md")).body);
    expect(md).toContain("# Jobs & *chores*");
    expect(md).toContain("| Sweep | Mo |");
  });

  it("turns a deck into a PDF with a page per slide and a PowerPoint whose words can be edited", async () => {
    const p = await ada.page(readFileSync("showcase/how-it-works.html", "utf8"), { kind: "deck" });
    const [pdf, pptx, png] = await Promise.all([get(p.id, "pdf"), get(p.id, "pptx"), get(p.id, "png")]);
    const raw = Buffer.from(pdf.body).toString("latin1");
    expect(raw.slice(0, 5)).toBe("%PDF-");
    expect(raw.match(/\/Type\s*\/Page\b(?!s)/g)).toHaveLength(9);
    const z = unzipSync(pptx.body), slides = Object.keys(z).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k));
    expect(slides).toHaveLength(9);
    const words = strFromU8(z["ppt/slides/slide1.xml"]).match(/<a:t>[^<]+/g)!.map((t) => t.slice(5)).join(" ");
    expect(words.length).toBeGreaterThan(10);
    expect([...png.body.slice(1, 4)]).toEqual([80, 78, 71]);
  });
});

describe("a page written for Claude's artifacts", () => {
  it("runs unchanged: documents, queries, live updates, rooms, people and saved state", async () => {
    const p = await ada.page(doc(`<h1>Tasks</h1><ul></ul><p id="who"></p><p id="room"></p><p id="tx"></p><script type="module">
const db = await claude.use("db"), user = await claude.use("user"), room = await claude.use("room");
const me = await user.me(); who.textContent = me.name + (me.isOwner ? " owns this" : "");
const list = db.collection("tasks");
list.where("done", "==", false).orderBy("n", "desc").onSnapshot((s) => { document.querySelector("ul").innerHTML = s.docs.map((d) => "<li>" + d.id + ":" + d.data().n + "</li>").join(""); });
await db.doc("tasks/a").set({ n: 1, done: false }); await db.doc("tasks/b").set({ n: 5, done: false }); await db.doc("tasks/c").set({ n: 9, done: true });
await db.doc("tasks/a").update({ n: db.increment(2) });
const d = await db.doc("tasks/a").get(); tx.textContent = d.exists + " " + d.data().n + " " + (await db.doc("locks/x").acquire({ by: me.id })) + " " + (await db.doc("locks/x").acquire({ by: "other" }));
room.on("ping", (x) => { document.querySelector("#room").textContent = "heard " + x.n; });
await new Promise((r) => setTimeout(r, 100)); room.emit("ping", { n: 7 });
</script>`));
    const a = await r.open(ada, `/a/${p.id}`);
    await a.page.getByText("owns this").waitFor();
    await a.page.getByText("true 3 true false").waitFor();
    await a.page.getByText("heard 7").waitFor();
    expect(await a.page.locator("li").allTextContents()).toEqual(["b:5", "a:3"]);
    expect(a.problems).toEqual([]);
    await a.ctx.close();
  });
});
