import { af, calm, clamp, css, define, lum, parsed, rgb, type RGB } from "./_base.ts";

/**
 * <af-art kind="terrain" seed="anything">: a drawing that fills the element it's put in, made from the
 * page's own colours. The same seed always draws the same picture.
 */
type Rand = () => number;
type Draw = (w: number, h: number, r: Rand, o: Opt) => string;
interface Opt { k: number; density: number; night: boolean; noise: (x: number, y: number) => number }

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const random = (a: number): Rand => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Smooth noise from -1 to 1. */
function noiseOf(r: Rand) {
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  const at = (i: number) => p[i & 255], g = p.map((_, i) => { const a = (i / 256) * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; });
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return (x: number, y: number) => {
    const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y;
    const d = (i: number, j: number) => { const q = g[at(at(X + i) + Y + j)]; return q[0] * (u - i) + q[1] * (v - j); };
    return mix(mix(d(0, 0), d(1, 0), f(u)), mix(d(0, 1), d(1, 1), f(u)), f(v)) * 1.5;
  };
}
const fbm = (n: Opt["noise"], x: number, y: number, oct = 3) => { let s = 0, a = 1, t = 0; for (let i = 0; i < oct; i++) { s += n(x * 2 ** i, y * 2 ** i) * a; t += a; a *= 0.5; } return s / t; };
const mixed = (c: string, p: number, on = "var(--art-0)") => `color-mix(in oklab,${c} ${Math.round(p)}%,${on})`;
const A = "var(--art-1)", B = "var(--art-2)", G = "var(--art-0)", INK = "var(--art-3)";
const n1 = (v: number) => v.toFixed(1);
/** A soft line through points. */
const soft = (p: number[][], close = false) => { if (p.length < 3) return `M${p.map((q) => `${n1(q[0])} ${n1(q[1])}`).join("L")}`; let d = `M${n1(p[0][0])} ${n1(p[0][1])}`; for (let i = 1; i < p.length - 1; i++) d += `Q${n1(p[i][0])} ${n1(p[i][1])} ${n1((p[i][0] + p[i + 1][0]) / 2)} ${n1((p[i][1] + p[i + 1][1]) / 2)}`; const e = p.at(-1)!; return `${d}L${n1(e[0])} ${n1(e[1])}${close ? "Z" : ""}`; };

const KINDS: Record<string, Draw> = {
  /** Map lines of a landscape that doesn't exist. */
  contours(w, h, _r, { k, density, noise }) {
    const c = Math.max(7, 9 * k), nx = Math.ceil(w / c) + 1, ny = Math.ceil(h / c) + 1, sc = 1 / (330 * k), levels = Math.round(9 + density * 13);
    const f: number[][] = []; let lo = 9, hi = -9;
    for (let j = 0; j <= ny; j++) { f.push([]); for (let i = 0; i <= nx; i++) { const v = fbm(noise, i * c * sc, j * c * sc, 2); f[j].push(v); lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    let out = "";
    for (let l = 1; l < levels; l++) {
      const t = lo + ((hi - lo) * l) / levels, next = new Map<string, string[]>(), pos = new Map<string, number[]>();
      const cut = (a: number, b: number) => clamp((t - a) / (b - a || 1e-9), 0, 1);
      const link = (a: string, b: string) => { (next.get(a) ?? next.set(a, []).get(a)!).push(b); (next.get(b) ?? next.set(b, []).get(b)!).push(a); };
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = f[j][i], b = f[j][i + 1], d = f[j + 1][i], e = f[j + 1][i + 1], hits: string[] = [];
        const put = (id: string, x: number, y: number) => { pos.set(id, [x * c, y * c]); hits.push(id); };
        if (a > t !== b > t) put(`h${i},${j}`, i + cut(a, b), j);
        if (b > t !== e > t) put(`v${i + 1},${j}`, i + 1, j + cut(b, e));
        if (d > t !== e > t) put(`h${i},${j + 1}`, i + cut(d, e), j + 1);
        if (a > t !== d > t) put(`v${i},${j}`, i, j + cut(a, d));
        for (let q = 0; q + 1 < hits.length; q += 2) link(hits[q], hits[q + 1]);
      }
      const seen = new Set<string>(); let d = "";
      const trace = (id: string) => { const line = [pos.get(id)!]; seen.add(id); for (let cur = id; ; ) { const to = next.get(cur)!.find((x) => !seen.has(x)); if (!to) break; seen.add(to); line.push(pos.get(to)!); cur = to; } return line; };
      const ends = [...next.keys()].filter((q) => next.get(q)!.length === 1);
      for (const id of [...ends, ...next.keys()]) if (!seen.has(id)) { const p = trace(id); if (p.length > 5) { const ring = !ends.includes(id); d += soft(ring ? [...p, p[0]] : p); } }
      const main = l % 4 === 0;
      out += `<path d="${d}" stroke="${l > levels * 0.72 ? B : A}" stroke-width="${n1((main ? 2.3 : 1.05) * k)}" opacity="${main ? 0.95 : 0.55}"/>`;
    }
    return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${out}</g>`;
  },
  /** Mountains, fading with distance, and one sun. */
  terrain(w, h, r, { noise, density, night }) {
    const n = Math.round(5 + density * 3), sx = w * (0.58 + r() * 0.26), sr = Math.min(w, h) * (0.12 + r() * 0.06), sy = h * (0.26 + r() * 0.08);
    let out = `<defs><radialGradient id="g"><stop stop-color="${B}" stop-opacity=".55"/><stop offset="1" stop-color="${B}" stop-opacity="0"/></radialGradient></defs><circle cx="${n1(sx)}" cy="${n1(sy)}" r="${n1(sr * 3.2)}" fill="url(#g)"/><circle cx="${n1(sx)}" cy="${n1(sy)}" r="${n1(sr)}" fill="${B}"/>`;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), base = h * (0.44 + t * 0.44), amp = h * (0.2 - t * 0.06), f = (1.5 + t * 1.2) / Math.min(w, h * 1.8), pts: string[] = [];
      for (let x = 0; x <= w + 6; x += 6) { const rough = 1 - Math.abs(fbm(noise, x * f * 1.6 + i * 31.7, i * 9.1, 5)) * 1.9; pts.push(`${x} ${n1(base - amp * rough + amp * 0.4)}`); }
      // By day the far hills are pale; by night they glow and the near ones are nearly black.
      const c = night ? mixed(A, 62 - t * 50) : mixed(t > 0.72 ? mixed(A, 100 - (t - 0.72) * 190, INK) : A, 16 + t * 84), foot = night ? mixed(A, 40 - t * 36) : mixed(A, 6 + t * 74);
      out += `<linearGradient id="m${i}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="${foot}"/></linearGradient><path d="M0 ${h}L${pts.join("L")}L${w} ${h}Z" fill="url(#m${i})"/>`;
    }
    return out;
  },
  /** Deep, slow water: ribbons that swell and cross. */
  waves(w, h, r, { density }) {
    const n = Math.round(7 + density * 7), ph = [r() * 6, r() * 6, r() * 6];
    let out = "";
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), y0 = h * (0.2 + t * 0.78), am = h * (0.05 + 0.035 * Math.sin(t * 3 + ph[0])), p: number[][] = [];
      for (let x = -20; x <= w + 40; x += w / 42) p.push([x, y0 + Math.sin(x / (w * 0.17) + ph[0] + t * 2.6) * am + Math.sin(x / (w * 0.071) + ph[1] - t * 3.4) * am * 0.32 + Math.sin(x / (w * 0.4) + ph[2] + t) * am * 0.9]);
      const two = i === Math.round(n * 0.4), c = two ? B : mixed(A, 10 + t * 90);
      out += `<path d="${soft(p)}L${w + 40} ${h + 10}L-20 ${h + 10}Z" fill="${c}"/><path d="${soft(p)}" fill="none" stroke="${mixed(c, 55, G)}" stroke-width="${n1(Math.max(1, h / 420))}" opacity=".8"/>`;
    }
    return out;
  },
  /** Lines carried by an invisible current. */
  flow(w, h, r, { k, density, noise }) {
    const gap = (15 - density * 7) * k, cols = Math.ceil(w / gap), rows = Math.ceil(h / gap), taken = new Uint8Array((cols + 2) * (rows + 2)), sc = 1 / (420 * k), step = gap * 0.8;
    const cell = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : Math.floor(y / gap) * (cols + 1) + Math.floor(x / gap));
    const ang = (x: number, y: number) => fbm(noise, x * sc, y * sc, 2) * Math.PI * 2.3;
    let out = "";
    const starts: number[][] = [];
    for (let i = 0; i < cols * rows * 0.8; i++) starts.push([r() * w, r() * h]);
    for (const [sx, sy] of starts) {
      if (taken[cell(sx, sy)]) continue;
      const mine = new Set<number>(), run = (dir: number) => { const p: number[][] = []; let x = sx, y = sy; for (let i = 0; i < 70; i++) { const a = ang(x, y); x += Math.cos(a) * step * dir; y += Math.sin(a) * step * dir; const c = cell(x, y); if (c < 0) { p.push([x, y]); break; } if (taken[c] && !mine.has(c)) break; mine.add(c); p.push([x, y]); } return p; };
      const line = [...run(-1).reverse(), [sx, sy], ...run(1)];
      if (line.length < 7) continue;
      mine.forEach((c) => (taken[c] = 1));
      const q = r(), v = fbm(noise, sx * sc * 1.7 + 40, sy * sc * 1.7, 2);
      out += `<path d="${soft(line)}" stroke="${v > 0.16 ? B : v < -0.3 ? INK : A}" stroke-width="${n1((1.1 + q * q * 4.4) * k)}" opacity="${(0.45 + q * 0.55).toFixed(2)}"/>`;
    }
    return `<g fill="none" stroke-linecap="round">${out}</g>`;
  },
  /** A picture made of dots of one ink. */
  halftone(w, h, r, { k, density, noise }) {
    const s = (19 - density * 8) * k, a = 0.42, cx = w * (0.55 + r() * 0.35), cy = h * (0.25 + r() * 0.5), R = Math.hypot(w, h) * 0.62, D = Math.hypot(w, h);
    let one = "", two = "";
    for (let v = -D; v < D; v += s) for (let u = -D; u < D; u += s) {
      const x = w / 2 + u * Math.cos(a) - v * Math.sin(a), y = h / 2 + u * Math.sin(a) + v * Math.cos(a);
      if (x < -s || y < -s || x > w + s || y > h + s) continue;
      const g = clamp(1.05 - Math.hypot(x - cx, y - cy) / R + fbm(noise, x / (260 * k), y / (260 * k), 2) * 0.7, 0, 1.06), q = s * 0.66 * g ** 0.85;
      if (q < s * 0.06) continue;
      const dot = `M${n1(x - q)} ${n1(y)}a${n1(q)} ${n1(q)} 0 1 0 ${n1(q * 2)} 0a${n1(q)} ${n1(q)} 0 1 0 ${n1(-q * 2)} 0`;
      if (fbm(noise, x / (520 * k) + 9, y / (520 * k), 1) > 0.24) two += dot; else one += dot;
    }
    return `<path d="${one}" fill="${A}"/><path d="${two}" fill="${B}"/>`;
  },
  /** Geometry in flat colour, cut from circles and squares. */
  tiles(w, h, r, { density }) {
    const n = Math.round(3 + density * 4), s = Math.max(w, h) / Math.max(n, Math.round((Math.max(w, h) / Math.min(w, h)) * n)), cols = Math.ceil(w / s - 0.02), rows = Math.ceil(h / s - 0.02);
    const pal = [A, B, INK, mixed(A, 24), mixed(B, 34), G, mixed(A, 62, INK), G], pick = (not?: string) => { let c; do c = pal[Math.floor(r() * pal.length)]; while (c === not); return c; };
    let out = "", last = "";
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const bg = pick(last), c = pick(bg), d = pick(bg), t = Math.floor(r() * 9), q = Math.floor(r() * 4) * 90, u = 100; last = bg;
      const shape = [
        `<path d="M0 0H${u}A${u} ${u} 0 0 1 0 ${u}Z" fill="${c}"/>`,
        `<path d="M0 0H${u}A${u} ${u} 0 0 1 0 ${u}Z" fill="${c}"/><path d="M0 0H50A50 50 0 0 1 0 50Z" fill="${d}"/>`,
        `<circle cx="50" cy="50" r="50" fill="${c}"/><circle cx="50" cy="50" r="22" fill="${d}"/>`,
        `<path d="M0 0A${u} ${u} 0 0 1 ${u} ${u}A${u} ${u} 0 0 1 0 0" fill="${c}"/>`,
        `<path d="M0 50A50 50 0 0 1 100 50Z" fill="${c}"/><path d="M0 100A50 50 0 0 1 100 100Z" fill="${d}"/>`,
        `<path d="M0 0L100 100H0Z" fill="${c}"/>`,
        [0, 1, 2, 3].map((z) => `<rect x="${z * 25}" width="12.500" height="100" fill="${c}"/>`).join(""),
        [100, 78, 56, 34].map((z, e) => `<path d="M0 0H${z}A${z} ${z} 0 0 1 0 ${z}Z" fill="${e % 2 ? bg : c}"/>`).join(""),
        `<circle cx="0" cy="50" r="50" fill="${c}"/><circle cx="100" cy="50" r="50" fill="${d}"/>`,
      ][t];
      out += `<svg x="${n1(i * s)}" y="${n1(j * s)}" width="${n1(s + 0.6)}" height="${n1(s + 0.6)}" viewBox="0 0 100 100"><rect width="101" height="101" fill="${bg}"/><g transform="rotate(${q} 50 50)">${shape}</g></svg>`;
    }
    return out;
  },
  /** First light: beams and rings from one point. */
  rays(w, h, r, { density }) {
    const cx = w * (0.5 + (r() - 0.35) * 0.5), cy = h * (0.86 + r() * 0.2), R = Math.hypot(w, h) * 1.1, n = Math.round(18 + density * 22), base = Math.min(w, h);
    let out = "";
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = a + Math.PI / n; out += `<path d="M${n1(cx)} ${n1(cy)}L${n1(cx + Math.cos(a) * R)} ${n1(cy + Math.sin(a) * R)}L${n1(cx + Math.cos(b) * R)} ${n1(cy + Math.sin(b) * R)}Z"/>`; }
    return `<defs><radialGradient id="b" gradientUnits="userSpaceOnUse" cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(R * 0.8)}"><stop stop-color="${A}"/><stop offset="1" stop-color="${mixed(A, 12)}"/></radialGradient></defs><g fill="url(#b)">${out}</g>${[0.62, 0.48, 0.35, 0.23].map((q, i) => `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(base * q)}" fill="${[mixed(B, 28), mixed(B, 52), mixed(B, 78), B][i]}"/>`).join("")}`;
  },
  /** Things held in place by something larger. */
  orbits(w, h, r, { k, density }) {
    const cx = w * (0.6 + r() * 0.2), cy = h * (0.42 + r() * 0.2), n = Math.round(6 + density * 6), base = Math.min(w, h), tilt = -18 + r() * 12, sq = 0.42 + r() * 0.2;
    let out = `<defs><radialGradient id="p" cx=".34" cy=".3" r=".85"><stop stop-color="${mixed(B, 60, "#fff")}"/><stop offset=".55" stop-color="${B}"/><stop offset="1" stop-color="${mixed(B, 45, INK)}"/></radialGradient></defs>`, front = "";
    for (let i = 0; i < n; i++) {
      const R = base * (0.2 + (i + 1) * 0.13), a = r() * Math.PI * 2, q = (3 + r() * r() * 17) * k, x = Math.cos(a) * R, y = Math.sin(a) * R * sq;
      out += `<ellipse rx="${n1(R)}" ry="${n1(R * sq)}" fill="none" stroke="${A}" stroke-width="${n1((i % 3 ? 1 : 2) * k)}" opacity="${(0.9 - (i / n) * 0.62).toFixed(2)}"${i % 4 === 2 ? ` stroke-dasharray="${n1(2 * k)} ${n1(9 * k)}" stroke-linecap="round"` : ""}/>`;
      front += `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(q)}" fill="${i % 3 === 1 ? INK : i % 3 ? mixed(A, 60) : A}"/>`;
    }
    const R = base * 0.15;
    return `<g transform="translate(${n1(cx)} ${n1(cy)}) rotate(${n1(tilt)})">${out}<circle r="${n1(R)}" fill="url(#p)"/>${front}<path d="M${n1(-base * 0.33)} 0A${n1(base * 0.33)} ${n1(base * 0.33 * sq)} 0 0 0 ${n1(base * 0.33)} 0" fill="none" stroke="${A}" stroke-width="${n1(2 * k)}"/></g>`;
  },
  /** Flowers drawn as overlapping sheets of colour. */
  bloom(w, h, r, { density }) {
    const base = Math.min(w, h), n = Math.round(4 + density * 5);
    const flower = (x: number, y: number, R: number, c: string, d: string) => {
      const p = 5 + Math.floor(r() * 5), wide = 0.42 + r() * 0.3, turn = r() * 360; let s = "";
      const petal = (L: number, W: number, f: string, a: number, o: number) => `<path d="M0 0C${n1(W)} ${n1(-L * 0.25)} ${n1(W * 0.95)} ${n1(-L * 0.95)} 0 ${n1(-L)}C${n1(-W * 0.95)} ${n1(-L * 0.95)} ${n1(-W)} ${n1(-L * 0.25)} 0 0Z" transform="rotate(${n1(a)})" fill="${f}" opacity="${o}"/>`;
      for (let i = 0; i < p; i++) s += petal(R, R * wide, i % 2 ? c : mixed(c, 82, INK), (i / p) * 360, 0.8);
      for (let i = 0; i < p; i++) s += petal(R * 0.62, R * wide * 0.62, d, ((i + 0.5) / p) * 360, 0.85);
      for (let i = 0; i < p * 3; i++) { const a = (i / (p * 3)) * Math.PI * 2, q = R * (0.2 + (i % 2) * 0.07); s += `<path d="M0 0L${n1(Math.cos(a) * q)} ${n1(Math.sin(a) * q)}" stroke="${INK}" stroke-width="${n1(R * 0.012)}"/><circle cx="${n1(Math.cos(a) * q)}" cy="${n1(Math.sin(a) * q)}" r="${n1(R * 0.028)}" fill="${INK}"/>`; }
      return `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${n1(turn)})">${s}<circle r="${n1(R * 0.1)}" fill="${INK}"/></g>`;
    };
    let stems = "", heads = "";
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1), x = w * (0.08 + t * 0.86) + (r() - 0.5) * w * 0.07, R = base * (0.12 + r() * 0.15), y = h * (0.3 + r() * 0.42), foot = x + (r() - 0.5) * w * 0.1, bend = (r() - 0.5) * w * 0.08;
      stems += `<path d="M${n1(x)} ${n1(y)}Q${n1(x + bend)} ${n1((y + h) / 2)} ${n1(foot)} ${n1(h + 10)}" fill="none" stroke="${mixed(A, 58, INK)}" stroke-width="${n1(base * 0.008)}"/>`;
      for (let l = 0; l < 3; l++) { const q = 0.35 + l * 0.22, lx = x + (foot - x) * q + bend * 0.5, ly = y + (h - y) * q, L = base * (0.1 + r() * 0.08), s = l % 2 ? 1 : -1; stems += `<path d="M0 0C${n1(L * 0.4)} ${n1(-L * 0.34)} ${n1(L * 0.8)} ${n1(-L * 0.24)} ${n1(L)} 0C${n1(L * 0.7)} ${n1(L * 0.16)} ${n1(L * 0.3)} ${n1(L * 0.14)} 0 0Z" fill="${mixed(A, l % 2 ? 46 : 70, l % 2 ? G : INK)}" transform="translate(${n1(lx)} ${n1(ly)}) rotate(${n1(s > 0 ? -28 - r() * 22 : 208 + r() * 22)})"/>`; }
      const [c, d] = i % 3 === 0 ? [B, mixed(B, 45)] : i % 3 === 1 ? [A, B] : [mixed(B, 55), A];
      heads += flower(x, y, R, c, d);
    }
    return stems + heads;
  },
  /** A signal, forty times over, each line hiding what's behind it. */
  ridges(w, h, _r, { k, density, noise }) {
    const n = Math.round(20 + density * 26), top = h * 0.2; let out = "";
    for (let i = 0; i < n; i++) {
      const y = top + ((h * 0.86 - top) * i) / (n - 1), p: number[][] = [];
      for (let x = 0; x <= w; x += Math.max(4, w / 190)) { const e = Math.exp(-(((x / w - 0.56) / 0.2) ** 2)), v = Math.abs(fbm(noise, (x / w) * 11, i * 0.33, 4)); p.push([x, y - (v * 1.5 + 0.05) * e * h * 0.23 - Math.abs(noise(x / (w * 0.03), i * 3.1)) * 2 * k]); }
      out += `<path d="${soft(p)}L${w} ${n1(y + h * 0.1)}L0 ${n1(y + h * 0.1)}Z" fill="${G}"/><path d="${soft(p)}" fill="none" stroke="${i % 9 === 4 ? B : A}" stroke-width="${n1(1.7 * k)}" stroke-linejoin="round"/>`;
    }
    return out;
  },
  /** A city of columns seen from above. */
  blocks(w, h, _r, { density, noise }) {
    const s = Math.min(w, h) / (5 + density * 7), a = s * 0.866, b = s * 0.5, cols = Math.ceil(w / a) + 3, rows = Math.ceil(h / b) + 8; let out = "";
    for (let j = -2; j < rows; j++) for (let i = -1; i < cols; i++) {
      if ((i + j) % 2) continue;
      const x = i * a, y = j * b, v = clamp(fbm(noise, i * 0.19, j * 0.12, 3) * 1.4 + 0.42, 0.04, 1), H = v * s * 2.6, hot = v > 0.86, c = hot ? B : A, p = (dx: number, dy: number) => `${n1(x + dx)} ${n1(y + dy - H)}`;
      out += `<path d="M${p(0, 0)}L${p(a, -b)}L${p(2 * a, 0)}L${p(a, b)}Z" fill="${mixed(c, hot ? 100 : 18 + v * 60)}"/><path d="M${p(0, 0)}L${p(a, b)}V${n1(y + b + s)}H${n1(x)}Z" fill="${mixed(mixed(c, 78, INK), hot ? 100 : 30 + v * 65)}"/><path d="M${p(a, b)}L${p(2 * a, 0)}V${n1(y + b + s)}H${n1(x + a)}Z" fill="${mixed(mixed(c, 55, INK), hot ? 100 : 38 + v * 62)}"/>`;
    }
    return out;
  },
};
const ALL = ["mesh", ...Object.keys(KINDS)];

const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lab = ([r, g, b]: RGB) => { const R = lin(r), G = lin(g), B = lin(b), l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
const back = ([L, a, b]: number[]) => { const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055)); };

class Art extends HTMLElement {
  static observedAttributes = ["kind", "seed", "density", "still"];
  private size = "";
  private frame = 0;
  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" });
    this.setAttribute("aria-hidden", "true");
    this.dataset.bleed = "";
    css(this as any, `:host{--art-0:var(--bg);--art-1:var(--accent);--art-2:var(--accent-2);--art-3:var(--ink);position:absolute;inset:0;z-index:-1;display:block;overflow:hidden;pointer-events:none;border-radius:inherit}
:host([inline]){position:relative;inset:auto;z-index:auto;width:100%;aspect-ratio:16/9}
svg,canvas{display:block;position:absolute;inset:0;width:100%;height:100%}.grain{mix-blend-mode:soft-light;opacity:.55}
:host([fade=left]){mask-image:linear-gradient(to right,transparent 6%,#000 78%)}:host([fade=right]){mask-image:linear-gradient(to left,transparent 6%,#000 78%)}:host([fade=top]){mask-image:linear-gradient(to bottom,transparent 6%,#000 78%)}:host([fade=bottom]){mask-image:linear-gradient(to top,transparent 6%,#000 78%)}:host([fade=center]){mask-image:radial-gradient(closest-side,transparent 20%,#000 96%)}
:host([soft]){opacity:.4}`);
    // Put behind the words of whatever it's in, without asking the page to arrange that.
    const p = this.parentElement;
    if (p && !this.hasAttribute("inline")) { const c = getComputedStyle(p); if (c.position === "static") p.style.position = "relative"; if (c.isolation !== "isolate") p.style.isolation = "isolate"; }
    new ResizeObserver(() => { const s = `${this.offsetWidth}x${this.offsetHeight}`; if (s !== this.size) { this.size = s; this.draw(); } }).observe(this);
    af?.onTheme?.(() => { if (/^(mesh|terrain)$/.test(this.getAttribute("kind") ?? "mesh")) this.draw(); });
    parsed(() => this.draw());
  }
  attributeChangedCallback() { if (this.size) this.draw(); }
  private draw() {
    const w = this.offsetWidth, h = this.offsetHeight, kind = this.getAttribute("kind") ?? "mesh";
    cancelAnimationFrame(this.frame);
    if (w < 4 || h < 4 || !this.shadowRoot) return;
    const r = random(hash(`${kind}/${this.getAttribute("seed") ?? document.title}`)), noise = noiseOf(r), density = clamp(Number(this.getAttribute("density") ?? 0.5), 0, 1), k = clamp(Math.min(w, h) / 620, 0.62, 2.2);
    if (kind === "mesh") return this.mesh(w, h, r, noise);
    const f = KINDS[kind];
    if (!f) { console.error(`af-art has no kind "${kind}". Kinds: ${ALL.join(", ")}.`); return; }
    const t = document.createElement("template");
    t.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${f(w, h, r, { k, density, noise, night: lum(rgb("var(--art-0)", this)) < 0.18 })}</svg>`;
    this.shadowRoot.replaceChildren(t.content);
  }
  /** Colour that has been poured, not drawn: the page's colours folded into each other, with a little grain. */
  private mesh(w: number, h: number, r: Rand, noise: Opt["noise"]) {
    const c = document.createElement("canvas"), g = c.getContext("2d")!, W = 128, H = Math.max(24, Math.round((W * h) / w));
    c.width = W; c.height = H;
    const col = (v: string) => lab(rgb(v, this)), g0 = col("var(--art-0)"), a = col("var(--art-1)"), b = col("var(--art-2)"), e = [a[0] * 0.74, a[1] * 0.96, a[2] * 0.96];
    // Two strong colours meet through a pale one, so they never turn to mud on the way.
    const pale = col("color-mix(in oklab,var(--art-1) 42%,var(--art-0))"), wash = col("color-mix(in oklab,var(--art-2) 40%,var(--art-0))"), stops = [g0, pale, a, e, a, pale, wash, b, wash];
    const img = g.createImageData(W, H), ox = r() * 50, oy = r() * 50;
    const paint = (t: number) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const u = (x / W) * 1.5 * Math.max(1, w / h / 1.6), v = (y / W) * 1.5, q1 = noise(u + ox + t * 0.05, v + oy), q2 = noise(u + ox + 7.7, v + oy - t * 0.04);
        const s = noise(u * 0.7 + q1 * 1.15 + ox, v * 0.9 + q2 * 1.15 + oy + t * 0.03), m = clamp((s * 0.62 + 0.42 + (x / W) * 0.28 - (y / H) * 0.12) * (stops.length - 1), 0, stops.length - 1.001);
        const i = Math.floor(m), f0 = m - i, f = f0 * f0 * (3 - 2 * f0), z = stops[i].map((p, n) => p + (stops[i + 1][n] - p) * f), o = back(z), n = (y * W + x) * 4;
        img.data[n] = o[0]; img.data[n + 1] = o[1]; img.data[n + 2] = o[2]; img.data[n + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    };
    paint(0);
    c.style.cssText = "image-rendering:auto;filter:blur(6px);transform:scale(1.04)";
    const grain = document.createElement("canvas"); grain.className = "grain"; grain.width = Math.min(900, w); grain.height = Math.min(900, h);
    const gg = grain.getContext("2d")!, d = gg.createImageData(grain.width, grain.height);
    for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (r() - 0.5) * 110; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    gg.putImageData(d, 0, 0);
    this.shadowRoot!.replaceChildren(c, grain);
    if (this.hasAttribute("live") && !calm.matches && af?.mode !== "proof") {
      let last = 0, on = true;
      new IntersectionObserver((x) => { on = x[0].isIntersecting; }).observe(this);
      const tick = (t: number) => { if (!this.isConnected) return; this.frame = requestAnimationFrame(tick); if (!on || document.hidden || t - last < 60) return; last = t; paint(t / 1000); };
      this.frame = requestAnimationFrame(tick);
    }
  }
}
define("af-art", Art);
