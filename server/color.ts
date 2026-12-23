/** Just enough colour science: parsing, OKLCH both ways, WCAG contrast, perceptual distance. */
export type Rgb = [number, number, number]; // 0..1
export type Lch = [l: number, c: number, h: number];

const NAMED: Record<string, string> = { white: "#ffffff", black: "#000000", red: "#ff0000", blue: "#0000ff", green: "#008000", gray: "#808080", grey: "#808080", navy: "#000080", teal: "#008080", orange: "#ffa500", purple: "#800080", tomato: "#ff6347", gold: "#ffd700", ivory: "#fffff0", snow: "#fffafa", beige: "#f5f5dc", indigo: "#4b0082", violet: "#ee82ee", coral: "#ff7f50", crimson: "#dc143c", salmon: "#fa8072", whitesmoke: "#f5f5f5" };
const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

/** Reads hex, rgb(), hsl(), oklch() and common names. Null for anything else, and for transparent colours. */
export function parseColor(input: string): Rgb | null {
  const s = input.trim().toLowerCase();
  if (NAMED[s]) return parseColor(NAMED[s]);
  const hex = s.match(/^#([0-9a-f]{3,8})$/)?.[1];
  if (hex && [3, 4, 6, 8].includes(hex.length)) {
    const h = hex.length < 6 ? [...hex].map((c) => c + c).join("") : hex;
    if (h.length === 8 && parseInt(h.slice(6), 16) < 128) return null;
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
  }
  const fn = s.match(/^(rgba?|hsla?|oklch)\(([^)]+)\)$/);
  if (!fn) return null;
  const parts = fn[2].split(/[\s,/]+/).filter(Boolean);
  const num = (x: string, pct = 1) => (x.endsWith("%") ? (parseFloat(x) / 100) * pct : parseFloat(x));
  if (parts.length > 3 && num(parts[3]) < 0.5) return null;
  if (fn[1].startsWith("rgb")) return parts.slice(0, 3).map((p) => clamp(num(p, 255) / 255)) as Rgb;
  if (fn[1] === "oklch") return fromLch([num(parts[0]), num(parts[1], 0.4), parseFloat(parts[2]) || 0]);
  const [h, sat, l] = [parseFloat(parts[0]), num(parts[1]), num(parts[2])];
  const f = (n: number) => { const k = (n + h / 30) % 12; return l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
}
export const toHex = (c: Rgb) => "#" + c.map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, "0")).join("");

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export function toLab(c: Rgb): [number, number, number] {
  const [r, g, b] = c.map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export function toLch(c: Rgb): Lch {
  const [l, a, b] = toLab(c);
  return [l, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360];
}
function raw([L, C, H]: Lch): Rgb {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
/** Lowers chroma until the colour fits in sRGB, so hue and lightness survive. */
export function fromLch(c: Lch): Rgb {
  const fits = (x: Rgb) => x.every((v) => v >= -0.0005 && v <= 1.0005 && !Number.isNaN(v));
  let out = raw(c);
  if (!fits(out)) {
    let lo = 0, hi = c[1];
    for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (fits(raw([c[0], mid, c[2]]))) lo = mid; else hi = mid; }
    out = raw([c[0], lo, c[2]]);
  }
  return out.map((v) => clamp(v)) as Rgb;
}
export const luminance = (c: Rgb) => { const [r, g, b] = c.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export function contrast(a: Rgb, b: Rgb) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** 0 is identical, about 0.02 is just noticeable, 0.1 is clearly different. */
export const distance = (a: Rgb, b: Rgb) => { const x = toLab(a), y = toLab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

/** Moves lightness, keeping hue, until the colour reaches a contrast against a background. */
export function readable(c: Rgb, bg: Rgb, target: number): Rgb {
  if (contrast(c, bg) >= target) return c;
  const [l, ch, h] = toLch(c), dir = luminance(bg) > 0.18 ? -1 : 1;
  for (let L = l; L >= 0 && L <= 1; L += dir * 0.01) { const x = fromLch([L, ch, h]); if (contrast(x, bg) >= target) return x; }
  return dir < 0 ? [0, 0, 0] : [1, 1, 1];
}
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => { const x = toLab(a), y = toLab(b), m = x.map((v, i) => v + (y[i] - v) * t); return fromLch([m[0], Math.hypot(m[1], m[2]), ((Math.atan2(m[2], m[1]) * 180) / Math.PI + 360) % 360]); };

/** Roughly what a colour looks like to someone who can't tell red from green. */
const dull = (c: Rgb): Rgb => { const [r, g, b] = c; return [0.367 * r + 0.861 * g - 0.228 * b, 0.28 * r + 0.673 * g + 0.047 * b, -0.012 * r + 0.043 * g + 0.969 * b].map((v) => clamp(v)) as Rgb; };
const apart = (a: Rgb, b: Rgb) => Math.min(distance(a, b), distance(dull(a), dull(b)) * 1.35);
/**
 * Data colours that belong together: the ones given come first, and the rest are as strong as those
 * are, clear of the page behind them, and each as different as possible from all before it.
 */
export function family(given: Rgb[], bg: Rgb, n = 8): Rgb[] {
  const out = given.slice(0, n), pale = toLch(bg)[0] > 0.6, strong = out.map((c) => toLch(c)[1]).filter((c) => c > 0.05);
  const c = Math.min(0.175, Math.max(0.105, strong.length ? strong.reduce((a, b) => a + b, 0) / strong.length : 0.14));
  const pool: Rgb[] = [];
  for (let h = 8; h < 368; h += 12) for (const l of pale ? [0.45, 0.58, 0.68] : [0.6, 0.71, 0.82]) {
    // Dark yellow is mud and lime is loud next to anything: those parts of the wheel sit out.
    if (h > 98 && h < 146) continue;
    if (h > 74 && h <= 98 && l < (pale ? 0.66 : 0.78)) continue;
    const x = fromLch([l, c, h]); if (contrast(x, bg) >= (h > 48 && h < 132 ? 2.2 : 2.9)) pool.push(x);
  }
  while (out.length < n && pool.length) { let best = 0, far = -1; pool.forEach((p, i) => { const d = Math.min(1, ...out.map((o) => apart(o, p))); if (d > far) { far = d; best = i; } }); out.push(pool.splice(best, 1)[0]); }
  return out;
}
/** A deep, full ground in the colour of the page: for one big area, with light words on it. */
export function depth(accent: Rgb, ink: Rgb, bg: Rgb): Rgb {
  const [, c, h] = toLch(accent), dark = toLch(ink)[0] < toLch(bg)[0] ? ink : bg, [dl, dc, dh] = toLch(dark);
  // A neutral page has a neutral band; otherwise it's the accent's hue, or the ink's if that has one.
  if (c < 0.04) return fromLch([Math.max(0.2, Math.min(dl, 0.3)), dc, dh]);
  const own = dc > 0.045 ? dh : h; return fromLch([pale(bg) ? 0.33 : 0.27, Math.min(0.13, Math.max(0.06, c * 0.7)), own]);
}
const pale = (c: Rgb) => toLch(c)[0] > 0.6;
