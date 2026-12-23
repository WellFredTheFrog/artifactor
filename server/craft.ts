import type { User } from "./auth.ts";
import { contract, getBrand, listBrands, type Brand } from "./brands.ts";
import { parseColor, toLch } from "./color.ts";
import { KINDS } from "./pages.ts";
import { platform, q } from "./platform.ts";
import { complete, counterpart, type Palette } from "./tokens.ts";

/** The guidance an agent gets before it writes: how to design, how this place works, and a look to aim for. */
export interface Direction { id: string; name: string; for: string; light: Partial<Palette>; dark: Partial<Palette>; display: string; body: string; mono?: string; weight: number; radius: number; move: string; detail: string; avoid: string }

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

const css = (d: Direction) => {
  const l = complete(d.light, "light"), k = complete({ ...counterpart(d.light, "dark"), ...d.dark }, "dark");
  const vars = (p: Palette) => (["bg", "surface", "ink", "muted", "line", "accent", "on-accent", "accent-2"] as const).map((n) => `--${n}:${p[n]}`).join("; ");
  return `light: ${vars(l)}\ndark: ${vars(k)}`;
};
export const directionText = (d: Direction) => `### ${d.name} (direction: "${d.id}")\n${d.move}\nDetails: ${d.detail} Avoid: ${d.avoid}\nType: ${d.display} ${d.weight} for display${d.body === d.display ? " and text" : `, ${d.body} for text`}${d.mono ? `, ${d.mono} for figures` : ""} (Google Fonts). Corners ${d.radius >= 100 ? "fully round" : `${d.radius}px`}.\n${css(d)}`;

export interface StartInput { kind?: string; about?: string; brand?: string }
export async function start(u: User, i: StartInput): Promise<string> {
  const kind = (KINDS as readonly string[]).includes(i.kind ?? "") ? i.kind! : "page";
  let brand: Brand | null = null;
  if (i.brand && !/^(none|off)$/i.test(i.brand)) brand = await getBrand(u, i.brand);
  else if (!i.brand) brand = (await listBrands(u)).find((b) => b.is_default) ?? null;
  const others = (await listBrands(u)).filter((b) => b.id !== brand?.id).map((b) => b.name);
  const look = brand
    ? `${contract(brand)}\n\nThe brand settles colour, type and shape. Your job is composition, content and the one memorable idea.`
    : `# Three directions\nPick the one that suits the subject best, or combine a layout from one with nothing else, or set your own if you have a stronger idea. Don't mix palettes. Pass its id as "direction" when you publish so the next page gets a different set.\n\n${(await deal(`${i.about ?? ""} ${kind}`, await recentDirections(u))).map(directionText).join("\n\n")}`;
  const parts = [await read("core.md"), await read(`kinds/${kind}.md`), /dashboard|deck|explainer|doc|page/.test(kind) ? await read("kinds/chart.md") : "", /poster|site/.test(kind) || /mockup|wireframe|screens|storyboard|options/.test(i.about ?? "") ? await read("kinds/canvas.md") : "", look, await read("platform.md"), others.length ? `Other brands here: ${others.join(", ")}. Pass one by name as "brand".` : ""];
  return parts.filter(Boolean).join("\n\n---\n\n");
}
export const guide = (name: string) => (/^[a-z]+$/.test(name) ? (name === "core" || name === "platform" ? read(`${name}.md`) : read(`kinds/${name}.md`)) : Promise.resolve(""));
