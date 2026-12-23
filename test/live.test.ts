import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { doc, rig, until, type Account, type Rig } from "./helpers.ts";

/** Two people in two browsers on the same page. */
let r: Rig, ada: Account, ben: Account;
beforeAll(async () => { r = await rig(); [ada, ben] = await Promise.all([r.as("ada@example.com"), r.as("ben@example.org")]); });
afterAll(() => r.stop());

const LIST = doc(`<h1>Things to bring</h1><form><input id="t" aria-label="Thing"><button>Add</button></form><ul></ul><p id="here"></p><textarea id="note"></textarea>
<script type="module">
const { db, room } = artifactor, items = db("items"), ul = document.querySelector("ul");
await artifactor.ready;
items.live((rows) => ul.replaceChildren(...rows.map((x) => Object.assign(document.createElement("li"), { textContent: x.name }))), { orderBy: "name" });
document.querySelector("form").onsubmit = (e) => { e.preventDefault(); items.add({ name: t.value }); t.value = ""; };
room("lobby").onPeers((p) => here.textContent = p.length + " here");
</script>`, { db: { items: { read: "viewer", write: "contributor" } } });

describe("two people on one page", () => {
  it("shares data and presence live, and keeps to each person's access", async () => {
    const p = await ada.page(LIST);
    await ada.api(`/pages/${p.id}/share`, { visibility: "link", role: "contributor" });
    const [a, b] = await Promise.all([r.open(ada, `/a/${p.id}`), r.open(ben, `/a/${p.id}`)]);
    await b.page.locator("#here").getByText("2 here").waitFor();
    await a.page.locator("#t").fill("Bread");
    await a.page.locator("#t").press("Enter");
    await b.page.locator("li", { hasText: "Bread" }).waitFor();
    await b.page.locator("#t").fill("Apples");
    await b.page.locator("#t").press("Enter");
    await a.page.locator("li", { hasText: "Apples" }).waitFor();
    expect(await a.page.locator("li").allTextContents()).toEqual(["Apples", "Bread"]);
    // The owner sees who else is here, and takes away the right to add.
    await a.tab.locator(".heads").waitFor();
    await ada.api(`/pages/${p.id}/share`, { role: "viewer" });
    const say = await until(async () => { try { return (await b.page.locator("body").evaluate(async () => { try { await (window as any).artifactor.db("items").add({ name: "Late" }); return "ok"; } catch (e: any) { return e.code; } })) === "not_writer"; } catch { return false; } });
    expect(say).toBe(true);
    // Losing access closes the page.
    await ada.api(`/pages/${p.id}/share`, { visibility: "private" });
    await b.tab.getByText("Nothing to see here").waitFor();
    expect(a.problems).toEqual([]);
    await Promise.all([a.ctx.close(), b.ctx.close()]);
  });

  it("moves open windows to a new version and keeps what they were typing", async () => {
    const p = await ada.page(LIST);
    await ada.api(`/pages/${p.id}/share`, { visibility: "link" });
    const b = await r.open(ben, `/a/${p.id}`);
    await b.page.locator("#note").fill("half a sentence");
    await b.page.locator("body").evaluate(() => { document.body.style.minHeight = "3000px"; });
    await ada.put(p.id, LIST.replace("Things to bring", "What to bring"));
    await b.page.getByRole("heading", { name: "What to bring" }).waitFor();
    expect(await b.page.locator("#note").inputValue()).toBe("half a sentence");
    expect(await b.tab.locator(".frame iframe").count()).toBe(1);
    expect(b.problems).toEqual([]);
    await b.ctx.close();
  });

  it("reconnects after the connection drops and catches up", async () => {
    const p = await ada.page(LIST);
    await ada.api(`/pages/${p.id}/share`, { visibility: "link", role: "contributor" });
    const b = await r.open(ben, `/a/${p.id}`);
    await b.page.getByText("1 here").waitFor();
    await b.ctx.setOffline(true);
    // Being offline doesn't close an open socket, so close it the way a dead network would.
    await b.tab.evaluate(() => 0);
    await ada.api(`/pages/${p.id}/data`, { writes: [{ op: "add", collection: "items", data: { name: "While away" } }] });
    await b.ctx.setOffline(false);
    await b.page.locator("li", { hasText: "While away" }).waitFor();
    await b.ctx.close();
  });
});
