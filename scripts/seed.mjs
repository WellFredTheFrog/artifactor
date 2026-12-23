// Publishes the showcase to a running server through its ordinary API: node scripts/seed.mjs https://your.server TOKEN
// Use a token from the admin's account: those pages are starred, listed in Explore, and shown on the front page.
// With --pictures it also refreshes the pictures the landing page ships with.
import { mkdir, readFile, writeFile } from "node:fs/promises";

const [url, token] = process.argv.slice(2).filter((a) => !a.startsWith("--")), pictures = process.argv.includes("--pictures");
if (!url || !token) { console.error("Usage: node scripts/seed.mjs URL TOKEN [--pictures]"); process.exit(1); }
const call = async (path, body, method = body ? "POST" : "GET") => { const r = await fetch(`${url}/api${path}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body && JSON.stringify(body) }), j = await r.json(); if (!r.ok) throw new Error(`${path}: ${j.error?.message}`); return j; };
const mine = (await call("/pages?limit=200")).pages;
const save = async (shots, name) => { if (!pictures) return; await mkdir("web/public/showcase", { recursive: true }); for (const [k, v] of Object.entries({ desktop: "", phone: ".phone" })) if (shots?.[k]) await writeFile(`web/public/showcase/${name}${v}.jpg`, Buffer.from(await (await fetch(shots[k])).arrayBuffer())); };
/** Looks at a page once more: the same answer as publishing gives, with addresses for its pictures. */
const again = async (id) => { const { proof } = await call(`/pages/${id}/proof`, {}); return { ...proof, shots: Object.fromEntries(Object.entries(proof?.shots ?? {}).map(([k, h]) => [k, `${url}/shot/${h}.jpg`])) }; };
const put = async (file, o = {}) => {
  const html = await readFile(`showcase/${file}.html`, "utf8"), had = mine.find((p) => p.slug === (o.slug ?? file) || (!p.slug && p.about === `${o.slug ?? file} (demo)`));
  const r = had ? await call(`/pages/${had.id}`, { html, brand: o.brand ?? "none" }, "PUT") : await call("/pages", { html, kind: o.kind, about: o.slug || /^(before|after)$/.test(file) ? `${o.slug ?? file} (demo)` : undefined, brand: o.brand ?? "none" });
  // An unchanged page keeps the check it had, so for new pictures it's looked at again.
  if (pictures && had) r.proof = await again(r.id);
  await save(r.proof?.shots, o.slug ?? file);
  const bad = r.proof?.issues ?? [];
  console.log(`${file.padEnd(14)} ${r.url}  ${bad.length ? bad.map((i) => i.say).join(" ") : "clean"}`);
  return { ...r, fresh: !had };
};
const DISHES = [["Peas and mint on toast", "start", 1, "Ines, 12"], ["Smoked mackerel dip", "start", 0, "Col"], ["Pickled everything", "start", 1, "The Okafors"], ["Lamb shoulder, seven hours", "main", 0, "Marta, 31"], ["Big pan of paella", "main", 0, "Teo and Jun"], ["Chickpea curry", "main", 1, "Number 9"], ["Tomatoes, just tomatoes", "side", 1, "Hal"], ["Potato salad, no mayonnaise", "side", 1, "Birgit"], ["Plum cake", "sweet", 1, "Nadia"], ["Lemon squares", "sweet", 1, "Sam, 22"], ["Elderflower, home made", "drink", 1, "Ros"]];
const SHOW = [["potluck", "app", "contributor"], ["daylight", "explainer"], ["how-it-works", "deck"], ["supper", "poster"], ["queue", "explainer"], ["harbour", "game", "contributor"], ["cafe", "dashboard"], ["retro", "board"], ["cabin", "sheet"], ["memo", "doc"]];
/** A few at a time: the server proofs three pages at once. */
const each = async (list, fn) => { const todo = [...list.entries()], out = []; await Promise.all([1, 2, 3].map(async () => { for (let x; (x = todo.shift()); ) out[x[0]] = await fn(x[1], x[0]); })); return out; };
const made = await each(SHOW, async ([file, kind]) => {
  const r = await put(file, { kind });
  if (file === "potluck" && r.fresh) {
    await call(`/pages/${r.id}/data`, { writes: DISHES.map(([dish, course, veg, from]) => ({ op: "add", collection: "dishes", data: { dish, course, veg: !!veg, from } })) });
    await save((await again(r.id)).shots, file);
  }
  return r;
});
for (const [i, [file, , role]] of [...SHOW.entries()].reverse()) {
  await call(`/pages/${made[i].id}/share`, { visibility: "public", role: role ?? "viewer", slug: file, listed: true });
  await call(`/pages/${made[i].id}`, { starred: true }, "PATCH");
}
if (pictures) {
  const LOOKS = [
    ["Harbour Bakery", { light: { bg: "#fffaf0", surface: "#fdeecb", ink: "#3a1f12", accent: "#0f5c4a", "accent-2": "#f2a516", line: "#ecd9ae" }, fonts: { display: { family: "Young Serif" }, body: { family: "Karla" } }, shape: { radius: 18, button: 999, border: "none", weight: 400, tracking: -0.02 } }],
    ["Northline Rail", { light: { bg: "#ffffff", surface: "#f1f3f5", ink: "#10151c", accent: "#ffd400", "on-accent": "#10151c", "accent-2": "#0057b8", line: "#c9d0d8", c1: "#0057b8", "accent-ink": "#0057b8" }, fonts: { display: { family: "Barlow Condensed" }, body: { family: "Barlow" } }, shape: { radius: 0, button: 0, border: "bold", weight: 700, tracking: -0.01, caps: true } }],
    ["Studio Oda", { light: { bg: "#f7eef6", surface: "#ffffff", ink: "#2b1030", accent: "#e6007e", "on-accent": "#ffffff", "accent-2": "#4a2bd6", line: "#e2cfe2" }, fonts: { display: { family: "Unbounded" }, body: { family: "Instrument Sans" } }, shape: { radius: 28, button: 12, border: "none", weight: 300, tracking: -0.05 } }],
  ];
  const have = (await call("/brands")).brands;
  await each(LOOKS, async ([name, spec], i) => { const b = have.find((x) => x.name === name) ?? (await call("/brands", { name, spec })).brand; await put("notice", { slug: `brand${i + 1}`, brand: b.id }); });
  await each(["before", "after"], (f) => put(f));
}
