import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { doc, rig, until, type Account, type Rig } from "./helpers.ts";
import { model } from "./model.ts";

/** Pages made and helped by a model. The model is a stand-in; everything around it is real. */
let r: Rig, ada: Account, ben: Account, m: Awaited<ReturnType<typeof model>>;
const KEY = `sk-ant-${"test".repeat(8)}`;
beforeAll(async () => { m = await model([]); r = await rig({ ANTHROPIC_BASE_URL: m.url }); [ada, ben] = await Promise.all([r.as("ada@example.com"), r.as("ben@example.org")]); });
afterAll(async () => { await r.stop(); m.stop(); });
const page = (h: string) => doc(`<h1>${h}</h1><p>Baked every morning, sold until it's gone.</p>`);

describe("the studio", () => {
  it("says what's needed when there's no key, and never gives a saved key back", async () => {
    expect((await ben.raw("/studio", { prompt: "A page" })).body.error.code).toBe("no_key");
    await ada.api("/me", { key: KEY }, "PATCH");
    expect(JSON.stringify(await ada.api("/me"))).not.toContain(KEY);
    expect((await ada.api("/me")).user.hasKey).toBe(true);
  });

  it("writes a page while you watch, shows the model its proof, and lets it correct itself", async () => {
    // Slow enough to be seen, as real models are.
    m.script.push(
      { blocks: [{ say: "I'll lead with the hours." }, { use: "write_page", input: { html: page("Good bread, “early”"), title: "Bakery", kind: "page", note: "First version" } }], slow: 220 },
      { blocks: [{ use: "edit_page", input: { edits: [{ find: "Good bread", replace: "Warm bread" }], note: "A better first word" } }] },
      { blocks: [{ say: "Done: the bakery page is up." }] },
    );
    const a = await r.open(ada, "/new");
    await a.tab.getByRole("textbox", { name: /making|make/i }).fill("A page for my bakery");
    await a.tab.keyboard.press("Enter");
    // The page appears while it's still being written.
    await a.tab.frameLocator("iframe.draft").frameLocator("iframe").getByText("Good bread").waitFor();
    await a.tab.getByText("Done: the bakery page is up.").waitFor({ timeout: 15000 });
    expect(await until(() => /\/a\//.test(a.tab.url()))).toBe(true);
    await a.page.getByRole("heading", { name: "Warm bread, “early”" }).waitFor();
    expect(a.problems).toEqual([]);

    const [one, two] = m.asked;
    expect(m.keys[0]).toBe(KEY);
    expect(one.tools.map((t: any) => t.name)).toContain("write_page");
    expect(JSON.stringify(one.messages)).toContain("A page for my bakery");
    expect(JSON.stringify(one.messages)).toContain("<directions>");
    const result = two.messages.at(-1).content[0];
    expect(result.type).toBe("tool_result");
    expect(result.content.map((c: any) => c.type)).toEqual(["text", "image"]);
    // The conversation is still there after a reload, and the next question carries it.
    const id = a.tab.url().match(/\/a\/([\w-]+)/)![1];
    expect((await ada.api(`/studio/${id}`)).log.map((l: any) => l.text ?? l.did)).toEqual(["A page for my bakery", "I'll lead with the hours.", "First version", "A better first word", "Done: the bakery page is up."]);
    m.script.push({ blocks: [{ say: "It says Warm bread." }] });
    await ada.raw("/studio", { page: id, prompt: "What does it say?" });
    expect(m.asked.at(-1).messages.length).toBeGreaterThan(5);
    await a.ctx.close();
  });

  it("explains a refused key, a refusal and a full conversation in plain words", async () => {
    const p = await ada.page(page("Hello")), ask = async () => { const b = (await ada.raw("/studio", { page: p.id, prompt: "Change it" })).body; return typeof b === "string" ? b.trim().split("\n").map((l) => JSON.parse(l)).map((x) => x.text ?? x.message ?? "").join("") : JSON.stringify(b); };
    expect(await ask()).toMatch(/key/i);
    m.script.push({ blocks: [{ say: "No." }], stop: "refusal" });
    expect(await ask()).toMatch(/declined/);
    m.script.push({ blocks: [{ use: "write_page", input: { html: page("Cut") } }], stop: "max_tokens" }, { blocks: [{ say: "Shorter now." }] });
    expect(await ask()).toContain("Shorter now.");
    // Half a page was never published.
    expect((await ada.api(`/pages/${p.id}`)).version.n).toBe(1);
  });
  it("keeps other people out of the conversation", async () => {
    const p = await ada.page(page("Hello"));
    await ada.api(`/pages/${p.id}/share`, { visibility: "link" });
    expect((await ben.raw(`/studio/${p.id}`)).status).toBe(403);
    expect((await ben.raw("/studio", { page: p.id, prompt: "Mine now" })).status).not.toBe(200);
  });
});

describe("a page that asks the model", () => {
  it("streams answers to visitors on the owner's key, and returns data when given a shape", async () => {
    const p = await ada.page(doc(`<button>Ask</button><p id="a"></p><p id="b"></p><script>
document.querySelector("button").onclick = async () => {
  let n = 0;
  a.textContent = await artifactor.ai("Name a fruit", { onText: () => n++ }) + " in " + (n > 1 ? "pieces" : "one go");
  const o = await artifactor.ai("Give me a number", { schema: { type: "object", properties: { n: { type: "number" } } } });
  b.textContent = o.n + 1;
};</script>`, { ai: true }));
    await ada.api(`/pages/${p.id}/share`, { visibility: "link" });
    m.script.push({ blocks: [{ say: "A quince, of course" }] }, { blocks: [{ say: `{"n": 41}` }] });
    const b = await r.open(ben, `/a/${p.id}`);
    await b.page.getByRole("button", { name: "Ask" }).click();
    await b.page.getByText("A quince, of course in pieces").waitFor();
    await b.page.getByText("42", { exact: true }).waitFor();
    expect(m.keys.at(-1)).toBe(KEY);
    expect(m.asked.at(-1).output_config.format.type).toBe("json_schema");
    await b.ctx.close();
  });
});
