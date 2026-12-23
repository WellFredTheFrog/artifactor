import { contrast, fromLch, mix, parseColor, readable, toHex, toLch, type Rgb } from "./color.ts";

/**
 * The names every brand, art direction and kit agrees on. A page written against these can change
 * brand without changing a line.
 */
export const COLOR_TOKENS = ["bg", "surface", "ink", "muted", "line", "accent", "on-accent", "accent-ink", "accent-2", "good", "warn", "bad"] as const;
export const SERIES = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number] | (typeof SERIES)[number];
export type Palette = Record<ColorToken, string>;
export type Theme = "light" | "dark";

const SERIES_DEFAULT: Record<Theme, string[]> = {
  light: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
  dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"],
};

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
  const surface = c("surface") ?? (onLight ? mix(bg, white, 0.75) : mix(bg, ink, 0.06));
  const out: Record<string, Rgb> = {
    bg, ink, accent,
    surface,
    muted: c("muted") ?? readable(readable(mix(ink, bg, 0.42), bg, 4.6), surface, 4.6),
    line: c("line") ?? mix(bg, ink, onLight ? 0.13 : 0.17),
    "on-accent": c("on-accent") ?? (contrast(white, accent) >= 4.3 || contrast(white, accent) >= contrast(black, accent) ? white : black),
    // The accent as text: the same colour when that's readable, and a deeper or lighter one when it isn't.
    "accent-ink": c("accent-ink") ?? readable(readable(accent, bg, 4.5), surface, 4.5),
    "accent-2": c("accent-2") ?? readable(fromLch([onLight ? 0.6 : 0.75, 0.13, (hue + 150) % 360]), bg, 3),
    good: c("good") ?? status(0.54, 0.14, 150), warn: c("warn") ?? status(0.58, 0.13, 70), bad: c("bad") ?? status(0.55, 0.19, 27),
  };
  const all = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, given[k as ColorToken] ?? toHex(v)])) as Palette;
  // A brand that names some data colours gets those and only those first; the defaults follow.
  const named = SERIES.map((s) => given[s]).filter(Boolean) as string[];
  const rest = named.length ? SERIES_DEFAULT[theme] : [toHex(readable(accent, bg, 3)), ...SERIES_DEFAULT[theme]];
  const taken: Rgb[] = [];
  const series = [...named, ...rest].filter((h) => {
    const x = parseColor(h);
    if (!x) return false;
    const [, , hx] = toLch(x);
    if (taken.some((t) => { const d = Math.abs(toLch(t)[2] - hx); return Math.min(d, 360 - d) < 18 && Math.abs(toLch(t)[0] - toLch(x)[0]) < 0.14; })) return false;
    taken.push(x);
    return true;
  });
  SERIES.forEach((s, i) => (all[s] = series[i] ?? SERIES_DEFAULT[theme][i]));
  return all;
}

/** Turns a light palette into a dark one with the same character, and the other way round. */
export function counterpart(p: Partial<Palette>, to: Theme): Partial<Palette> {
  const accent = parseColor(p.accent ?? "#257de0")!, bg = parseColor(p.bg ?? (to === "dark" ? "#ffffff" : "#111111"))!;
  const [l, c, h] = toLch(accent), [, bc, bh] = toLch(bg);
  const hue = bc > 0.004 ? bh : h;
  const nbg = fromLch(to === "dark" ? [0.185, Math.min(0.03, Math.max(bc, 0.01)), hue] : [0.982, Math.min(0.02, bc), hue]);
  const na = to === "dark" ? readable(fromLch([Math.max(l, 0.62), c, h]), nbg, 4.5) : readable(fromLch([Math.min(l, 0.6), c, h]), nbg, 4.5);
  const second = p["accent-2"] ? parseColor(p["accent-2"]) : null;
  return { bg: toHex(nbg), accent: toHex(na), ...(second ? { "accent-2": toHex(readable(second, nbg, 3)) } : {}) };
}

export const declare = (p: Partial<Palette>) => Object.entries(p).map(([k, v]) => `--${k}:${v}`).join(";");
/** Both themes, following the system unless the viewer picked one. */
export const themed = (light: string, dark: string, root = ":root") =>
  `${root}{color-scheme:light;${light}}\n@media (prefers-color-scheme:dark){${root}:not([data-theme=light]){color-scheme:dark;${dark}}}\n${root}[data-theme=dark]{color-scheme:dark;${dark}}`;
