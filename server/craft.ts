import type { User } from "./auth.ts";
import { contract, getBrand, listBrands, parts, type Brand } from "./brands.ts";
import { depth, fromLch, parseColor, toHex, toLch } from "./color.ts";
import { asKind, KINDS } from "./pages.ts";
import { platform, q } from "./platform.ts";
import { complete, counterpart, declare, themed, type Palette } from "./tokens.ts";

/** The guidance an agent gets before it writes: how to design, how this place works, and a look to aim for. */
type Look = Partial<Palette> & { band?: string; "on-band"?: string };
export interface Direction { id: string; name: string; for: string; light: Look; dark: Look; display: string; body: string; mono?: string; google: string[]; weight: number; radius: number; move: string; detail: string; avoid: string }

const read = async (path: string) => { const a = await platform().asset(`craft/${path}`); return a ? Buffer.from(a.body).toString("utf8").trim() : ""; };
let deck: Direction[] | undefined;
export const directions = async () => (deck ??= JSON.parse((await read("directions.json")) || "[]") as Direction[]);

/** Three looks that suit the subject, differ from each other, and weren't used lately. */
export async function deal(subject: string, recent: string[]): Promise<Direction[]> {
  const words = new Set(subject.toLowerCase().match(/[a-z]{3,}/g) ?? []);
  const all = (await directions()).map((d) => ({ d, score: d.for.split(" ").filter((w) => words.has(w) || [...words].some((x) => x.length > 4 && w.length > 4 && (x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5))))).length * 2 + Math.random() * 1.6 - (recent.includes(d.id) ? 4 : 0) })).sort((a, b) => b.score - a.score);
  const out: Direction[] = [];
  const hue = (d: Direction) => toLch(parseColor(d.light.accent!)!)[2];
  for (const { d } of all) { if (out.length === 3) break; if (out.every((o) => { const g = Math.abs(hue(o) - hue(d)); return Math.min(g, 360 - g) > 25 && o.display !== d.display; })) out.push(d); }
  return out;
}
export const recentDirections = async (u: User) => (await q<{ direction: string }>("select direction from pages where owner_id = ? and direction is not null order by changed desc limit 6", [u.id])).map((r) => r.direction);

/** A look's big colour, for either theme: the one it names, or a deep one of its own. */
const banded = (d: Direction, theme: "light" | "dark", p: Palette) => {
  const own = d[theme].band ?? d.light.band, on = d[theme]["on-band"] ?? d.light["on-band"];
  if (theme === "light" || d.dark.band || !own) return [own ?? toHex(depth(parseColor(p.accent)!, parseColor(p.ink)!, parseColor(p.bg)!)), on ?? "#ffffff"];
  const [l, c, h] = toLch(parseColor(own)!); return [toHex(fromLch([l < 0.6 ? Math.max(0.3, Math.min(l, 0.44)) : l, c * 0.92, h])), on ?? "#ffffff"];
};
const both = (d: Direction) => ({ light: complete(d.light, "light"), dark: complete({ ...counterpart(d.light, "dark"), ...d.dark }, "dark") });
const css = (d: Direction) => {
  const p = both(d), say = (t: "light" | "dark") => { const x = p[t], [band] = banded(d, t, x); return `${t}: page ${x.bg}, ink ${x.ink}, accent ${x.accent}, second ${x["accent-2"]}, band ${band}`; };
  return say("light");
};
/** A look as a stylesheet, for pages to link: every token in both themes, the fonts, and plain defaults the page can override. */
export async function lookCss(id: string, frame = false): Promise<string | null> {
  const d = (await directions()).find((x) => x.id === id); if (!d) return null;
  const p = both(d), sans = "ui-sans-serif, system-ui, sans-serif", vars = (t: "light" | "dark") => { const [band, on] = banded(d, t, p[t]); return `${declare(p[t])};--band:${band};--on-band:${on}`; };
  const type = `--font-display:"${d.display}", ${sans};--font-body:"${d.body}", ${sans};--font-mono:${d.mono ? `"${d.mono}", ` : ""}ui-monospace, SFMono-Regular, Menlo, monospace;--display-weight:${d.weight};--display-tracking:-.015em;--radius:${d.radius >= 100 ? 26 : d.radius}px;--radius-button:${d.radius}px;--border:1px`;
  const fonts = d.google.length ? `@import url("https://fonts.googleapis.com/css2?${d.google.join("&")}&display=swap");\n` : "";
  // The same look for one frame of a canvas: its tokens there and nowhere else, and the plain parts, which read them.
  if (frame) return `${fonts}${themed(`${vars("light")};${type}`, vars("dark"), { root: ":root", inside: `af-frame[look="${d.id}"]` })}\n@layer af-look{\naf-frame[look="${d.id}"]{font-family:var(--font-body);color:var(--ink)}\n${parts().split("\n").filter((l) => !l.startsWith("body{")).join("\n")}\n}\n`;
  return `${fonts}/* ${d.name}. Set any of these again in the page and yours wins. */\n${themed(`${vars("light")};${type}`, vars("dark"))}\n@layer af-look{\n${parts()}\nbody{line-height:1.55;font-size:17px}\n}\n`;
}
export { banded };
export const directionText = (d: Direction) => `### ${d.name}\n\`<link rel="stylesheet" href="/_look/${d.id}.css">\`\n${d.move}\nDetails: ${d.detail} Avoid: ${d.avoid}\nType: ${d.display} ${d.weight} for display${d.body === d.display ? " and text" : `, ${d.body} for text`}${d.mono ? `, ${d.mono} for figures` : ""}. Corners ${d.radius >= 100 ? "fully round" : `${d.radius}px`}.\n${css(d)}`;

export interface StartInput { kind?: string; about?: string; brand?: string }
const words = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whether a text mentions a brand by its name, as a word of its own. */
export const names = (text: string, brand: string) => brand.trim().length > 1 && new RegExp(`(^|[^\\p{L}\\p{N}])${words(brand.trim())}([^\\p{L}\\p{N}]|$)`, "iu").test(text);
const site = (s: string) => /^(https?:\/\/|[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/|$))/i.test(s.trim());
const bare = (s: string) => s.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

/** Which brand a page should wear: the one asked for, else one the request names, else the person's default. */
export async function brandFor(u: User, i: { brand?: string; about?: string }): Promise<{ brand: Brand | null; missing?: string; none?: boolean }> {
  if (i.brand && /^(none|off)$/i.test(i.brand)) return { brand: null, none: true };
  const mine = await listBrands(u);
  if (i.brand) {
    const ref = i.brand.trim(), hit = mine.find((b) => b.id === ref || b.name.toLowerCase() === ref.toLowerCase()) ?? (site(ref) ? mine.find((b) => b.spec.source && bare(b.spec.source) === bare(ref)) : undefined);
    return hit ? { brand: hit } : { brand: null, missing: ref };
  }
  return { brand: mine.find((b) => names(i.about ?? "", b.name)) ?? mine.find((b) => b.is_default) ?? null };
}
const SETTLE = (missing: string | undefined, others: string[]) => `# Whose page is this?
${missing ? (site(missing) ? `There's no brand from ${missing} here yet.` : `There's no brand called "${missing}" here yet.`) : others.length ? "No brand is set for this page." : "No brand is saved here yet."}${others.length ? ` Saved brands: ${others.join(", ")}. If one of them fits, pass its name as "brand".` : ""}

**A company, product, team or event that already has a look:** the page must look like theirs, however good it is otherwise. Before you design, call \`brand\` with ${missing && !site(missing) ? `name "${missing}"` : "a name"} and \`from_url\`, their website${missing && site(missing) ? ` (${missing})` : ""}; if you're working in their code, send \`tokens\` instead, their CSS variables or theme file. You get their colours, type, shape and logo, and a picture of the real site: take its character too, how large the type gets, how dense it is, where the big colour goes. Then publish with that name as \`brand\`. Don't know the website? Look in what the person sent, in the code around you, or search. If you can't find it, ask. Never guess a company's colours.

**Theirs, but with no look yet** (a new business, a one-off event): you are making the look. Start from a direction below or set your own. When the page is right, keep it: \`brand\` with their name and your page's CSS as \`tokens\`, then publish with that brand.

**Nobody's in particular:** pick a direction below.`;

export async function start(u: User, i: StartInput): Promise<string> {
  const about = i.about ?? "", short = asKind(i.kind) === "doc" && /\b(one|single|1)[- ]?(page|pager|sider)\b|\bone side of (a4|paper)\b/i.test(about), kind = short ? "page" : asKind(i.kind) ?? "page";
  const { brand, missing, none } = await brandFor(u, i), dealt = brand ? [] : await deal(`${about} ${kind}`, await recentDirections(u));
  const others = (await listBrands(u)).filter((b) => b.id !== brand?.id).map((b) => b.name);
  const chosen = brand && !i.brand && !names(i.about ?? "", brand.name);
  const look = brand
    ? `${contract(brand)}\n\nThe brand settles colour, type and shape. Your job is composition, content and the one memorable idea. Publish with \`brand\`: "${brand.name}".${brand.spec.source ? ` It was read from ${brand.spec.source}; the picture shows that site. The page should look like it came from the same people: match its scale, its density, its use of the big colour, and how it treats the logo.` : ""}${chosen ? `\n\nThis is the person's default brand. If the page is for somebody else, don't dress it as ${brand.name}: make that brand first with \`brand\` and \`from_url\`, or pass "none".` : ""}`
    : `${none ? "" : `${SETTLE(missing, others)}\n\n`}# Three directions\nFor a page without a look of its own. Pick the one that suits the subject best. Link its stylesheet first thing in the head: that one line sets every token in light and dark and loads the fonts. Then use \`var(--…)\` throughout; to change something, set that token again in your own CSS. The colours are only so you can picture it.\n\n${dealt.map(directionText).join("\n\n")}\n\n**None of them?** The rest, by what they're made for: ${(await directions()).filter((d) => !dealt.includes(d)).map((d) => `\`${d.id}\` ${d.for.split(" ").slice(0, 3).join(", ")}`).join("; ")}. Link \`/_look/ID.css\` the same way. Any look can take your own accent or page colour: set that token after the link. Inventing everything instead means choosing and loading typefaces too; a page in Georgia or system-ui looks like nobody chose.`;
  const said = short ? "You asked for a document of one page. That's made as kind: page, so it can be composed. If people should write in it together, use doc and ask again without \"one page\"." : i.kind && asKind(i.kind) !== i.kind.toLowerCase().trim() ? `You asked for "${i.kind}". That's made as kind: ${kind}.` : "";
  // The essentials come first and the reference last, so a guide that gets cut off is still a guide.
  const wants = (WITH[kind] ?? []).filter((k) => k !== "chart" || kind !== "page" || (FIGURES.test(about) && !/^(invit|menu|landing|launch|notice|poster|card|greeting)/i.test(i.kind ?? "")));
  const live = LIVE.has(kind) || (/^(dashboard|page|explainer|site|design)$/.test(kind) && TOGETHER.test(about)), last = await read("platform.md");
  const parts = [await read("core.md"), `This is the guide for \`kind: ${kind}\`. Publish with the same kind.${said ? ` ${said}` : ""}`, look, await read(`kinds/${kind}.md`), ...(await Promise.all(wants.map((k) => read(`kinds/${k}.md`)))), live ? last : still(last), brand && others.length ? `Other brands here: ${others.join(", ")}. Pass one by name as "brand".` : ""];
  return parts.filter(Boolean).join("\n\n---\n\n").replace(/<!--\/?live-->\n?/g, "");
}
/** Words that say a page has figures to draw, or people doing something on it together. */
const FIGURES = /\b(charts?|graphs?|data|numbers?|figures?|costs?|pric(e|es|ing)|budget|spend|revenue|sales|takings|results?|surveys?|statistics|stats|percent|compar\w+|growth|trends?|years?|months?|weekly|quarter\w*|report|plan|timeline|schedule|roadmap)\b|%|\d{3,}/i;
const TOGETHER = /\b(vote|votes|voting|poll|sign[- ]?ups?|rsvp|book(ing)?|order(s|ing)?|track(s|er|ing)?|log|enter|add|tick|share[sd]?|together|team|everyone|live|leaderboard|comments?|form|upload)\b/i;
/** Kinds people do things on together. The rest are mostly read, so they get one line about data in place of a page. */
const LIVE = new Set(["app", "game"]);
const still = (t: string) => t.replace(/<!--live-->[\s\S]*<!--\/live-->/, "**It can be alive too.** Shared records with live updates (`artifactor.db`), who's here now (`artifactor.room`), uploads, and APIs whose keys stay on the server. If this page needs any of it, read the guide called `platform` first. The other kits have guides as well: `ui` controls and forms, `chart`, `art` drawings.");
/** The kits, each with a guide of its own, and the ones worth knowing before making each kind of page. */
export const KITS = ["ui", "chart", "art", "deck", "doc", "board", "sheet", "design", "platform"] as const;
const WITH: Record<string, string[]> = { page: ["art", "chart"], dashboard: ["chart", "ui"], deck: ["chart"], doc: ["chart"], sheet: ["chart"], app: ["ui"], explainer: ["ui", "art"], poster: ["art"], site: ["art", "ui"], design: ["ui", "art"] };
const page = (name: string) => (name === "core" || name === "platform" ? name : (KITS as readonly string[]).includes(name) ? `kinds/${name}` : `kinds/${asKind(name) ?? name}`);
export const guide = (name: string) => (/^[a-z]+$/.test(name) ? read(`${page(name)}.md`).then((t) => t.replace(/<!--\/?live-->\n?/g, "")) : Promise.resolve(""));
/** Everything about one kind of page: how to design it, and the kits that suit it. */
export const guides = async (kind: string) => (await Promise.all([kind, ...(WITH[kind] ?? [])].map(guide))).filter(Boolean).join("\n\n---\n\n");
