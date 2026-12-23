import { contrast, distance, family, fromLch, mix, parseColor, readable, toHex, toLch, type Rgb } from "./color.ts";

/**
 * The names every brand, art direction and kit agrees on. A page written against these can change
 * brand without changing a line.
 */
export const COLOR_TOKENS = ["bg", "surface", "ink", "muted", "line", "accent", "on-accent", "accent-ink", "accent-2", "good", "warn", "bad"] as const;
export const SERIES = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number] | (typeof SERIES)[number];
export type Palette = Record<ColorToken, string>;
export type Theme = "light" | "dark";

/**
 * Fills in whatever wasn't given, from what was. One accent is enough. Text colours are moved until
 * they're readable; colours that were given explicitly are left exactly as they are.
 */
export function complete(given: Partial<Palette>, theme: Theme): Palette {
  const c = (k: ColorToken) => (given[k] ? parseColor(given[k]!) : null);
  const accent = c("accent") ?? parseColor("#257de0")!;
  const hue = toLch(accent)[2];
  const light = theme === "light";
  const bg = c("bg") ?? fromLch(light ? [0.985, 0.004, hue] : [0.18, 0.012, hue]);
  const ink = c("ink") ?? fromLch(toLch(bg)[0] > 0.6 ? [0.22, 0.02, hue] : [0.95, 0.008, hue]);
  const onLight = toLch(bg)[0] > 0.6;
  const white: Rgb = [1, 1, 1], black: Rgb = [0.07, 0.06, 0.06];
  const status = (l: number, ch: number, h: number) => readable(fromLch([onLight ? l : l + 0.16, ch, h]), bg, 4.5);
  // On a white page a white card is no card: it gets a breath of the ink instead.
  const surface = c("surface") ?? (!onLight ? mix(bg, ink, 0.06) : toLch(bg)[0] > 0.985 ? mix(bg, ink, 0.035) : mix(bg, white, 0.75));
  const out: Record<string, Rgb> = {
    bg, ink, accent,
    surface,
    muted: c("muted") ?? readable(readable(mix(ink, bg, 0.34), bg, 5.4), surface, 5.2),
    line: c("line") ?? mix(bg, ink, onLight ? 0.13 : 0.17),
    "on-accent": c("on-accent") ?? (contrast(white, accent) >= 4.3 || contrast(white, accent) >= contrast(black, accent) ? white : black),
    // The accent as text: the same colour when that's readable, and a deeper or lighter one when it isn't.
    "accent-ink": c("accent-ink") ?? readable(readable(accent, bg, 4.5), surface, 4.5),
    "accent-2": c("accent-2") ?? readable(fromLch([onLight ? 0.6 : 0.75, 0.13, (hue + 150) % 360]), bg, 3),
    good: c("good") ?? status(0.54, 0.14, 150), warn: c("warn") ?? status(0.58, 0.13, 70), bad: c("bad") ?? status(0.55, 0.19, 27),
  };
  const all = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, given[k as ColorToken] ?? toHex(v)])) as Palette;
  // A brand that names some data colours gets those first; the rest are chosen to go with them.
  const named = SERIES.map((s) => given[s]).filter(Boolean).map((x) => parseColor(x!)).filter((x): x is Rgb => !!x);
  const second = given["accent-2"] ? parseColor(given["accent-2"]!) : null;
  const first: Rgb[] = named.length ? named : [readable(accent, bg, 3)];
  // A second colour too close to the first would draw two series that look the same.
  if (!named.length && second) { const x = readable(second, bg, 3); if (distance(x, first[0]) > 0.12) first.push(x); }
  family(first, bg, SERIES.length).forEach((x, i) => (all[SERIES[i]] = toHex(x)));
  return all;
}

/** Turns a light palette into a dark one with the same character, and the other way round. */
export function counterpart(p: Partial<Palette>, to: Theme, band?: string): Partial<Palette> {
  const accent = parseColor(p.accent ?? "#257de0")!, bg = parseColor(p.bg ?? (to === "dark" ? "#ffffff" : "#111111"))!;
  const [l, c, h] = toLch(accent), [, bc, bh] = toLch(bg);
  // A company known for its navy is navy in the dark too, not a brown made from its orange button.
  const deep = [band, p.ink].map((x) => x && parseColor(x)).filter((x): x is Rgb => !!x).map(toLch).find(([dl, dc]) => dl < 0.45 && dc > 0.022);
  const hue = to === "dark" && deep ? deep[2] : bc > 0.004 ? bh : h;
  const nbg = fromLch(to === "dark" ? [deep ? 0.2 : 0.185, deep ? Math.min(0.045, deep[1] * 0.75) : Math.min(0.03, Math.max(bc, 0.01)), hue] : [0.982, Math.min(0.02, bc), hue]);
  // A bright accent stays itself on a light page: it fills buttons, and accent-ink does the reading.
  const na = to === "light" && c > 0.12 && l > 0.6 ? accent : to === "dark" ? readable(fromLch([Math.max(l, 0.62), c, h]), nbg, 4.5) : readable(fromLch([Math.min(l, 0.6), c, h]), nbg, 4.5);
  const second = p["accent-2"] ? parseColor(p["accent-2"]) : null;
  return { bg: toHex(nbg), accent: toHex(na), ...(second ? { "accent-2": toHex(readable(second, nbg, 3)) } : {}) };
}

export const declare = (p: Partial<Palette>) => Object.entries(p).map(([k, v]) => `--${k}:${v}`).join(";");
/** Both themes, following the system unless the viewer picked one. */
export const themed = (light: string, dark: string, at: string | { root: string; inside: string } = ":root") => {
  const root = typeof at === "string" ? at : at.root, to = typeof at === "string" ? "" : ` ${at.inside}`;
  return `${root}${to}{color-scheme:light;${light}}\n@media (prefers-color-scheme:dark){${root}:not([data-theme=light])${to}{color-scheme:dark;${dark}}}\n${root}[data-theme=dark]${to}{color-scheme:dark;${dark}}`;
};
