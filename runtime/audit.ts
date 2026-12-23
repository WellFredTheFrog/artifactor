/**
 * Runs inside a rendered page and measures it. Used by the proof, and to read a brand from a website.
 * It only reads: nothing on the page changes.
 */
export interface Finding { rule: string; level: "error" | "warn" | "note"; say: string; where?: string[]; count?: number }
export interface Audit { findings: Finding[]; bg: string; height: number; words: number; colors: { color: string; share: number; what: string }[]; fonts: string[]; outline: string[]; tells: string[] }

import { KNOWN, strays } from "./known";

type C = [number, number, number, number];
const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
const memo = new Map<string, C>();
/** The browser itself resolves any CSS colour, oklch and color-mix included. */
function rgba(css: string): C {
  let c = memo.get(css);
  if (!c) {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    c = [d[0], d[1], d[2], d[3] / 255];
    memo.set(css, c);
  }
  return c;
}
const over = (a: C, b: C): C => { const k = a[3] + b[3] * (1 - a[3]); return k ? [0, 1, 2].map((i) => (a[i] * a[3] + b[i] * b[3] * (1 - a[3])) / k).concat(k) as C : [0, 0, 0, 0]; };
const hex = (c: C) => "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const lum = (c: C) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: C, b: C) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hsl = (c: C) => { const [r, g, b] = c.map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2; const h = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return { h: h * 60, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l }; };

const name = (el: Element) => {
  const t = ((el.textContent ?? "").trim() || el.getAttribute("aria-label") || el.getAttribute("title") || el.getAttribute("name") || "").replace(/\s+/g, " ").slice(0, 40);
  const cls = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
  const deck = el.closest("af-deck"), slide = deck && [...deck.querySelectorAll(":scope > section")].findIndex((s) => s.contains(el)) + 1;
  return `${slide ? `slide ${slide}, ` : ""}${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : cls}${t ? ` "${t}"` : ""}`;
};
const styles = new Map<Element, CSSStyleDeclaration>();
const cs = (el: Element) => styles.get(el) ?? (styles.set(el, getComputedStyle(el)), styles.get(el)!);
function* parents(el: Element) { for (let e: Element | null = el; e && e instanceof SVGElement; e = e.parentElement) yield e; }
const parentOf = (el: Element): Element | null => el.assignedSlot ?? el.parentElement ?? ((el.getRootNode() as ShadowRoot).host ?? null);

function* all(root: Document | ShadowRoot | Element = document.body): Generator<Element> {
  for (const el of root.querySelectorAll("*")) { yield el; if (el.shadowRoot) yield* all(el.shadowRoot); }
}
function shown(el: Element) {
  let o = 1;
  // Folded away: what's in a closed <details> has a place on the page and isn't on it.
  if (cs(el).display !== "contents" && (el as any).checkVisibility?.({ contentVisibilityAuto: false }) === false) return false;
  for (let e: Element | null = el; e; e = parentOf(e)) {
    const s = cs(e);
    if (s.display === "none" || s.visibility === "hidden" || s.contentVisibility === "hidden") return false;
    if (e.hasAttribute("inert") && !e.closest("af-deck[overview]")) return false;
    // Kept for screen readers only.
    if (/inset\((50|100)%/.test(s.clipPath) || (s.position === "absolute" && /hidden|clip/.test(s.overflowX) && (e as HTMLElement).clientWidth <= 2)) return false;
    o *= Number(s.opacity);
  }
  return o > 0.15;
}
const SHAPES = "rect,circle,ellipse,path,polygon";
/** Whether something sits inside an element, seen through the walls of custom elements. */
const within = (el: Element, sel: string): boolean => { for (let e: Element | null = el; e; e = parentOf(e)) if (e.matches(sel)) return true; return false; };
/** What's painted under a label in the same drawing: the last filled shape before it that covers a point `along` its length. */
function underSvg(el: Element, along = 0.5): C | null | undefined {
  const r = el.getBoundingClientRect();
  return painted((el as SVGElement).ownerSVGElement, r.x + r.width * along, r.y + r.height / 2, el);
}
/** The colour a drawing shows at a point, counting only what's drawn before `el` when it's in the same drawing. */
function painted(svg: SVGSVGElement | null, x: number, y: number, el?: Element): C | null | undefined {
  let hit: C | null | undefined;
  for (const q of svg?.querySelectorAll<SVGGraphicsElement>(SHAPES) ?? []) {
    if ((el && !(q.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) || q.closest("defs,marker,clipPath,mask,pattern")) continue;
    const b = q.getBoundingClientRect(), s = cs(q);
    if (s.fill === "none" || b.left > x || b.right < x || b.top > y || b.bottom < y) continue;
    if (/path|polygon|circle|ellipse/.test(q.tagName)) { const m = q.getScreenCTM()?.inverse(); if (m && !(q as SVGGeometryElement).isPointInFill(new DOMPoint(x, y).matrixTransform(m))) continue; }
    if (/^url/.test(s.fill)) { hit = null; continue; }
    const c = rgba(s.fill), a = c[3] * Number(s.fillOpacity) * Number(s.opacity);
    if (a > 0.95) hit = [c[0], c[1], c[2], 1]; else if (a > 0.02) { const under = hit ?? behind(svg!); hit = under && over([c[0], c[1], c[2], a], under); }
  }
  return hit;
}
const zooms = (el: Element): boolean => { for (let e: Element | null = el; e; e = parentOf(e)) if (e.hasAttribute("data-zooms")) return true; return false; };
/** What the browser paints when the page sets no background. */
const canvas = () => (/dark/.test(cs(document.documentElement).colorScheme) && matchMedia("(prefers-color-scheme: dark)").matches ? "#121212" : "#ffffff");
/** The colour behind an element, or null when it's a picture or gradient and can't be known. */
function behind(el: Element): C | null {
  if (el instanceof SVGElement && !(el instanceof SVGSVGElement)) { const u = underSvg(el); if (u !== undefined) return u; }
  const layers: C[] = [];
  let base: Element = document.body;
  for (let e: Element | null = el; e; e = parentOf(e)) {
    const s = cs(e);
    if (e instanceof SVGElement && !(e instanceof SVGSVGElement)) continue;
    if (s.backgroundImage !== "none" && s.backgroundClip !== "text" && !/^linear-gradient\((rgba?\([^)]*, 0\.0\d)/.test(s.backgroundImage)) return null;
    if (s.backdropFilter && s.backdropFilter !== "none") return null;
    const c = rgba(s.backgroundColor);
    if (c[3] > 0) layers.push(c);
    if (c[3] >= 0.99) { base = e; break; }
    if (s.position === "absolute" || s.position === "fixed") { // It may sit on something that isn't its parent.
      const r = el.getBoundingClientRect(), under = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const next = under.find((u) => !e!.contains(u) && !u.contains(e!) && u !== e);
      if (next && (next instanceof HTMLImageElement || next instanceof HTMLCanvasElement || next instanceof HTMLVideoElement || next instanceof SVGElement || cs(next).backgroundImage !== "none" || rgba(cs(next).backgroundColor)[3] > 0)) return null;
    }
  }
  // A picture or drawing laid between the words and the colour they'd otherwise sit on.
  if (!(el instanceof SVGElement)) {
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    for (const p of pictures ??= [...all()].filter((e) => e.matches("svg,img,canvas,video") && !(e as SVGElement).ownerSVGElement && shown(e)).map((e) => ({ e, r: e.getBoundingClientRect() })).filter((p) => p.r.width > 60 && p.r.height > 40)) {
      if (p.r.left > x || p.r.right < x || p.r.top > y || p.r.bottom < y || !base.contains(p.e) || el.contains(p.e) || Number(cs(p.e).opacity) < 0.3) continue;
      if (!(p.e instanceof SVGSVGElement)) return null;
      const c = painted(p.e, x, y);
      if (c !== undefined) return c;
    }
  }
  return layers.reverse().reduce((a, b) => over(b, a), rgba(canvas()));
}
let pictures: { e: Element; r: DOMRect }[] | null = null;
const lens = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
lens.canvas.width = 14; lens.canvas.height = 6;
/** How much of the picture directly under some words is too close to their colour, from 0 to 1. */
function onPicture(el: Element, ink: C, min: number): number {
  const range = document.createRange(); range.selectNodeContents(el);
  const r = range.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  if (r.width < 4 || y < 0 || y > innerHeight || x < 0 || x > innerWidth) return 0;
  const pile = document.elementsFromPoint(x, y), p = pile.find((e) => e !== el && (e.matches("canvas,img") || rgba(cs(e).backgroundColor)[3] > 0.5 || cs(e).backgroundImage !== "none"));
  if (!p?.matches("canvas,img")) return 0;
  const pic = p as HTMLCanvasElement | HTMLImageElement, b = pic.getBoundingClientRect(), W = "naturalWidth" in pic ? pic.naturalWidth : pic.width, H = "naturalHeight" in pic ? pic.naturalHeight : pic.height;
  if (!W || !H) return 0;
  // Where the picture's own pixels fall: stretched to the box, or scaled to cover or fit it.
  const fit = cs(pic).objectFit, kx = b.width / W, ky = b.height / H, k = fit === "cover" ? Math.max(kx, ky) : fit === "contain" ? Math.min(kx, ky) : 0, sx = k || kx, sy = k || ky, ox = b.x + (b.width - W * sx) / 2, oy = b.y + (b.height - H * sy) / 2;
  try {
    lens.clearRect(0, 0, 14, 6);
    lens.drawImage(pic, (r.x - ox) / sx, (r.y - oy) / sy, r.width / sx, r.height / sy, 0, 0, 14, 6);
    const d = lens.getImageData(0, 0, 14, 6).data; let bad = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; n++; const c: C = [d[i], d[i + 1], d[i + 2], 1]; if (ratio(over(ink, c), c) < min) bad++; }
    return n < 20 ? 0 : bad / n;
  } catch { return 0; } // A picture from elsewhere can't be read.
}
/** Everything stacked at a point, looking inside custom elements too. */
function pileAt(x: number, y: number, root: Document | ShadowRoot = document): Element[] {
  return root.elementsFromPoint(x, y).filter((e) => root === document || root.contains(e)).flatMap((e) => (e.shadowRoot && e.shadowRoot !== root ? [...pileAt(x, y, e.shadowRoot), e] : [e]));
}
const SYSTEM = /^(system-ui|ui-|sans-serif|serif|monospace|cursive|fantasy|math|emoji|-apple-system|blinkmacsystemfont|arial|helvetica|georgia|times|courier|verdana|tahoma|trebuchet|menlo|consolas|segoe|sf |sfmono|impact|palatino|garamond|baskerville|gill|futura|optima|avenir|didot|charter|iowan|apple|noto color|roboto mono$)/i;
const first = (stack: string) => stack.split(",")[0].replace(/["']/g, "").trim();

interface Leaf { el: Element; rect: DOMRect; size: number }
function leaves(): Leaf[] {
  const out: Leaf[] = [];
  for (const el of all()) {
    if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION|TITLE|DESC)$/i.test(el.tagName)) continue;
    const texts = [...el.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue!.trim());
    if (!texts.length || !shown(el)) continue;
    const h = el as HTMLElement, k = h.offsetHeight ? h.getBoundingClientRect().height / h.offsetHeight : 1, size = parseFloat(cs(el).fontSize) * (k > 0.02 && k < 1.05 ? k : 1);
    for (const t of texts) {
      const r = document.createRange();
      r.selectNodeContents(t);
      for (const rect of r.getClientRects()) if (rect.width > 1 && rect.height > 1) out.push({ el, rect, size });
      if (out.length > 4000) return out;
    }
  }
  return out;
}
const clipper = (el: Element) => { for (let e = parentOf(el); e && e !== document.documentElement; e = parentOf(e)) if (e !== document.body && /(auto|scroll|hidden|clip)/.test(cs(e).overflowX)) return e; return null; };
const group = <T,>(xs: T[], key: (x: T) => string) => { const m = new Map<string, T[]>(); for (const x of xs) (m.get(key(x)) ?? (m.set(key(x), []), m.get(key(x))!)).push(x); return m; };

/** Variables the page uses without a fallback and nobody ever sets: the declaration silently does nothing. */
function unset(): string[] {
  const used = new Set<string>(), set = new Set<string>();
  const read = (rules: CSSRuleList) => { for (const r of rules) { const t = r.cssText; for (const m of t.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)) used.add(m[1]); for (const m of t.matchAll(/(?:^|[;{\s])(--[\w-]+)\s*:/g)) set.add(m[1]); if (r instanceof CSSPropertyRule) set.add(r.name); } };
  for (const s of document.styleSheets) try { read(s.cssRules); } catch {}
  for (const e of document.querySelectorAll<HTMLElement>("[style*='--']")) { const t = e.getAttribute("style")!; for (const m of t.matchAll(/(--[\w-]+)\s*:/g)) set.add(m[1]); for (const m of t.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)) used.add(m[1]); }
  const root = getComputedStyle(document.documentElement);
  return [...used].filter((n) => !set.has(n) && !root.getPropertyValue(n).trim());
}

export function audit(opts: { phone?: boolean; kind?: string } = {}): Audit {
  styles.clear(); pictures = null;
  const f: Finding[] = [];
  const add = (rule: string, level: Finding["level"], say: string, els: Element[] = []) => { const w = [...new Set(els.map(name))]; if (/^(contrast|crosses)$/.test(rule)) for (const e of els) told.add(e); f.push({ rule, level, say, where: w.slice(0, 5), count: w.length || undefined }); };
  const W = document.documentElement.clientWidth, H = innerHeight;
  const text = leaves();

  // Sideways scrolling.
  const wide = document.documentElement.scrollWidth;
  if (wide > W + 1 && !/(hidden|clip)/.test(cs(document.documentElement).overflowX + cs(document.body).overflowX)) {
    const out = [...all()].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > W + 1 && r.left < wide && !clipper(el) && shown(el); });
    const roots = out.filter((el) => !out.includes(parentOf(el)!));
    add("sideways", "error", `The page is ${wide - W}px wider than a ${W}px screen, so it scrolls sideways.`, roots.length ? roots : out.slice(0, 3));
  }

  // The browser's own margin on body, showing as a pale frame round a page that has a colour of its own.
  const edge = parseFloat(cs(document.body).marginLeft);
  if (edge > 0 && edge < 24) {
    const outside = canvas(), inner = [...document.querySelectorAll("body > *, body > * > *")].filter((e) => { const r = e.getBoundingClientRect(), c = rgba(cs(e).backgroundColor); return r.height > H * 0.4 && Math.abs(r.left - edge) < 1 && Math.abs(W - r.right - edge) < 1 && c[3] > 0.9 && hex(c) !== outside; });
    if (inner.length) add("frame", "error", `A ${Math.round(edge)}px edge of ${outside} shows all the way round the page. Set margin: 0 on body, or put the background on body itself.`, inner.slice(0, 1));
  }

  // Readability.
  const washed: { el: Element; part: number }[] = [], pale: { el: Element; r: number; bg: C }[] = [], tiny: Element[] = [], straddle: Element[] = [];
  for (const el of new Set(text.map((t) => t.el))) {
    const s = cs(el), size = parseFloat(s.fontSize);
    const inSvg = el instanceof SVGElement;
    const scale = inSvg ? el.getBoundingClientRect().height / Math.max(1, (el as SVGGraphicsElement).getBBox?.().height || 1) : 1;
    // On a surface people zoom, the size on arrival isn't the size they read at.
    if (size * (zooms(el) ? 1 : Math.min(1, scale || 1)) < 11 && !within(el, "sup,sub,[aria-hidden=true],af-deck")) tiny.push(el);
    if ((el as HTMLButtonElement).disabled || el.closest("[aria-disabled=true],[aria-hidden=true],:disabled")) continue;
    if (s.webkitTextFillColor && rgba(s.webkitTextFillColor)[3] === 0) continue;
    // Letters with an outline of their own are read against the outline.
    const halo = inSvg && s.stroke !== "none" && parseFloat(s.strokeWidth) >= 2 && /^stroke/.test(s.paintOrder) ? rgba(s.stroke) : null;
    const bg = halo && halo[3] > 0.6 ? halo : behind(el);
    if (!bg) { const part = inSvg || (s.textShadow && s.textShadow !== "none") ? 0 : onPicture(el, rgba(s.color), size >= 24 ? 2.4 : 3); if (part > 0.3) washed.push({ el, part }); continue; }
    const fg = over(rgba(inSvg ? (s.fill === "none" ? s.color : s.fill) : s.color), bg);
    const big = size >= 24 || (size >= 18.6 && Number(s.fontWeight) >= 700);
    const r = ratio(fg, bg);
    if (r < (big ? 3 : 4.5) - 0.05) pale.push({ el, r, bg });
    else if (inSvg && !halo && !(el instanceof SVGSVGElement)) {
      // Readable in the middle, and lost where it runs on or off a shape.
      if ([0.06, 0.94].some((k) => { const c = underSvg(el, k); const at = c === undefined ? behind((el as SVGElement).ownerSVGElement!) : c; return !!at && ratio(over(rgba(s.fill === "none" ? s.color : s.fill), at), at) < 2.4; })) straddle.push(el);
    }
  }
  if (straddle.length) add("crosses", "error", "A label runs across the edge of a shape, and part of it can't be read there. Move it clear, or give it an outline in the background colour (paint-order: stroke).", straddle);
  for (const [, g] of [...group(pale, (p) => `${cs(p.el).color}|${hex(p.bg)}`)].slice(0, 6)) {
    const p = g[0], bg = p.bg, s = cs(p.el);
    add("contrast", p.r < 3 ? "error" : "warn", `Text is hard to read: ${hex(over(rgba(p.el instanceof SVGElement ? s.fill : s.color), bg))} on ${hex(bg)} is ${p.r.toFixed(1)}:1, and ${parseFloat(s.fontSize) >= 24 ? "3" : "4.5"}:1 is needed.`, g.map((x) => x.el));
  }
  if (washed.length) add("contrast", "error", `Words on top of a picture get lost in it: under ${Math.round(Math.max(...washed.map((w) => w.part)) * 100)}% of them the picture is too close to their colour. Move them, put a solid panel behind them, or darken that part of the picture.`, washed.map((w) => w.el));
  if (tiny.length) add("tiny", "warn", "Text is smaller than 11px.", tiny);
  // Something written on a kit's element that it doesn't listen to: nothing breaks, and nothing happens.
  const deaf = new Map<string, Element[]>();
  for (const e of document.querySelectorAll("*")) {
    const tag = e.localName; if (!tag.startsWith("af-") || e.closest("[contenteditable=true] af-doc")) continue;
    if (KNOWN[tag]) for (const a of strays(tag, e.getAttributeNames())) { const k = `${tag} ${a}`; deaf.has(k) ? deaf.get(k)!.push(e) : deaf.set(k, [e]); }
    else if (!customElements.get(tag)) { const k = `${tag} `; deaf.has(k) ? deaf.get(k)!.push(e) : deaf.set(k, [e]); }
  }
  for (const [k, g] of [...deaf].slice(0, 5)) { const [tag, a] = k.split(" "); add("ignored", "warn", a ? `<${tag}> has no "${a}", so it does nothing. It knows: ${KNOWN[tag].split(" ").join(", ")}.` : `There is no <${tag}>, so it's only a plain box. The kits have: ${Object.keys(KNOWN).join(", ")}.`, g); }

  // A board or canvas is a window onto something larger: what passes its edge, and its colours, are the person's own.
  const theirs = (e: Element) => /^AF-(BOARD|CANVAS)$/.test((e.getRootNode() as ShadowRoot).host?.tagName ?? "");
  // Text cut off by its own box.
  const cut = [...new Set(text.map((t) => t.el))].flatMap((el) => {
    if (theirs(el)) return [];
    for (let e: Element | null = el, i = 0; e && e !== document.body && i < 9; e = parentOf(e), i++) {
      if (/^AF-(BOARD|CANVAS)$/.test(e.tagName)) return [];
      const s = cs(e), h = e as HTMLElement;
      if (!/(hidden|clip)/.test(s.overflowX + s.overflowY) || s.textOverflow === "ellipsis" || s.webkitLineClamp !== "none" || h.clientHeight < 4) continue;
      const box = e.getBoundingClientRect();
      const mine = text.filter((t) => t.el === el);
      const hang = mine.some(({ rect, size }) => rect.left < box.right && rect.top < box.bottom && rect.right > box.left && rect.bottom > box.top && ((/(hidden|clip)/.test(s.overflowX) && rect.right > box.right + 3) || (/(hidden|clip)/.test(s.overflowY) && rect.bottom > box.bottom + size * 0.45)));
      return hang ? [el] : [];
    }
    return [];
  });
  if (cut.length) add("cut-off", "error", "Text is cut off by the box around it.", cut);
  // A drawing cuts off whatever passes its viewBox, words included.
  const past = [...new Set(text.flatMap((t) => { let g = (t.el as SVGElement).ownerSVGElement; while (g?.ownerSVGElement) g = g.ownerSVGElement; if (!g || !/hidden|clip/.test(cs(g).overflow) || theirs(t.el)) return []; const b = g.getBoundingClientRect(), r = t.rect, m = t.size * 0.22; return r.right > b.left && r.left < b.right && (r.left < b.left - 3 || r.right > b.right + 3 || r.top + m < b.top - 1 || r.bottom - m > b.bottom + 1) ? [t.el] : []; }))];
  if (past.length) add("cut-off", "error", "Words in a drawing are cut off at its edge. Leave room for them inside the viewBox, or set overflow: visible on the svg.", past);
  // A chart nobody gave any data draws nothing, and an empty space is easy to miss.
  const blankCharts = [...document.querySelectorAll("af-chart")].filter((c) => { const p = c.parentElement; return p && p.getClientRects().length > 0 && cs(c).display !== "none" && !c.shadowRoot?.querySelector("svg,.err"); });
  if (blankCharts.length) add("chart", "error", "A chart drew nothing: it has no data. Put the JSON inside the element, or set its data from a script.", blankCharts);
  // A page that fills the screen and doesn't scroll loses whatever doesn't fit.
  const fixed = !opts.phone && [document.documentElement, document.body].some((e) => /(hidden|clip)/.test(cs(e).overflowY)) && !document.querySelector("af-deck,af-board,af-canvas");
  const under = fixed ? text.filter((t) => { if (t.rect.bottom <= H + t.size * 0.45 || t.rect.top > H + 500 || t.el.closest("[aria-hidden=true],dialog")) return false; for (let e: Element | null = t.el; e && e !== document.body; e = parentOf(e)) { const s = cs(e); if (/fixed|sticky/.test(s.position) || s.transform !== "none" || s.translate !== "none" || (/(auto|scroll)/.test(s.overflowY) && (e as HTMLElement).scrollHeight > (e as HTMLElement).clientHeight)) return false; } return true; }).map((t) => t.el) : [];
  if (under.length) add("cut-off", "error", `Text falls below the bottom of a ${W}×${H} screen, and the page doesn't scroll, so nobody can reach it.`, under);
  // Words hard against the side of the panel they're on.
  const tight = [...new Set(text.flatMap((t) => {
    if (!(t.el instanceof HTMLElement) || theirs(t.el) || within(t.el, "af-deck,pre,code,mark,[contenteditable]") || t.rect.width < 24) return [];
    for (let e: Element | null = t.el, i = 0; e && e !== document.body && i < 6; e = parentOf(e), i++) {
      const s = cs(e), c = rgba(s.backgroundColor); if (c[3] < 0.5) continue;
      const b = e.getBoundingClientRect(), up = parentOf(e), on = up && behind(up);
      if (s.display === "inline" || b.width < 90 || b.height < 28 || !on || ratio(over(c, on), on) < 1.08 || /\) -?[\d.]+px 0px 0px 0px/.test(s.boxShadow)) return [];
      return Math.abs(t.rect.left - b.left) < 2 && t.rect.left > 2 && !/center|right|end/.test(cs(t.el).textAlign) ? [t.el] : [];
    }
    return [];
  }))];
  if (tight.length) add("tight", "warn", "Words touch the side of the coloured box they sit in. Give the box padding.", tight);
  // Blanks left for somebody to fill in.
  const blanks = [...new Set(text.filter((t) => !t.el.closest("code,kbd,pre,button,af-board,af-canvas")).flatMap((t) => (t.el.textContent ?? "").match(/\[(?:(?:your|the|insert|fill|add|name|date|time|address|phone|email|price|manager|company|client|owner|link|tbc|tbd|to be|x{2,})\b[^\]\n]{0,50}|[a-z][\w’']+(?: [a-z’']+){1,4})\]|\blorem ipsum\b/gi) ?? []))];
  if (blanks.length) add("blanks", "note", `Still to be filled in on the page: ${blanks.slice(0, 6).join(", ")}${blanks.length > 6 ? ` and ${blanks.length - 6} more` : ""}. Fill what you can, and tell the person about the rest.`);
  if (!opts.phone && W >= 1000) for (const [el, say] of holes()) add("hole", "note", say, [el]);
  const odd = misdated(text);
  if (odd.length) add("date", odd.some((d) => d.sure) ? "warn" : "note", `The weekday and the date don't agree. ${odd.slice(0, 3).map((d) => d.say).join(" ")} Work out which is meant, and if it came from the person, tell them.`);
  const offside = text.filter((t) => t.rect.left < -4 && t.rect.right > 4 && !clipper(t.el)).map((t) => t.el);
  if (offside.length) add("cut-off", "error", "Text runs off the left edge of the screen.", offside);

  // Text on top of other text. Both have to be really visible at the same spot.
  // What has scrolled out of its own box still has a place on the page, but nobody sees it there.
  const frames_ = new Map<Element, [number, number, number, number]>();
  const seenIn = (e: Element | null): [number, number, number, number] => {
    if (!e || e === document.body || e === document.documentElement) return [-1e9, -1e9, 1e9, 1e9];
    const had = frames_.get(e); if (had) return had;
    const up = seenIn(parentOf(e)), s = cs(e), x = /(auto|scroll|hidden|clip)/.test(s.overflowX), y = /(auto|scroll|hidden|clip)/.test(s.overflowY), r = x || y ? e.getBoundingClientRect() : null;
    const v: [number, number, number, number] = [x ? Math.max(up[0], r!.left) : up[0], y ? Math.max(up[1], r!.top) : up[1], x ? Math.min(up[2], r!.right) : up[2], y ? Math.min(up[3], r!.bottom) : up[3]];
    frames_.set(e, v); return v;
  };
  const near = text.filter((t) => { const [l, u, r, b] = seenIn(t.el), y = (t.rect.top + t.rect.bottom) / 2; return t.rect.top < H * 6 && t.rect.width > 6 && t.rect.right > l + 3 && t.rect.left < r - 3 && y > u && y < b; }).sort((a, b) => a.rect.top - b.rect.top).slice(0, 900);
  const veiled = covered(near);
  if (veiled.length) add("covered", veiled[0][1] > 0.45 ? "error" : "warn", `Something is drawn over these words: ${Math.round(veiled[0][1] * 100)}% of ${veiled[0][0].textContent!.trim().length > 12 ? "them" : "the word"} can't be seen. Move one of the two, or bring the words to the front with z-index.`, veiled.map(([e]) => e));
  const hits: Element[] = [];
  // An open dialog is meant to cover what's behind it.
  const modal = [...document.querySelectorAll("dialog[open],[aria-modal=true]")].filter(shown).at(-1);
  // A line's box is taller than its letters, so tightly set headlines don't count as touching.
  const ink = (t: Leaf) => { const m = (t.rect.top + t.rect.bottom) / 2, h = Math.min(t.rect.height, t.size * 0.86) / 2; return [m - h, m + h]; };
  const sx = scrollX, sy = scrollY, floats = (e: Element) => theirs(e) && !!e.closest(".bar");
  for (let i = 0; i < near.length && hits.length < 12; i++) for (let j = i + 1; j < near.length && near[j].rect.top < near[i].rect.bottom; j++) {
    const a = near[i], b = near[j];
    if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
    if (modal && modal.contains(a.el) !== modal.contains(b.el)) continue;
    // A board's and a canvas's own buttons float over whatever is being moved about underneath.
    if (floats(a.el) !== floats(b.el)) continue;
    const [al, , ar] = seenIn(a.el), [bl, , br] = seenIn(b.el), x0 = Math.max(a.rect.left, b.rect.left, al, bl), x1 = Math.min(a.rect.right, b.rect.right, ar, br), [at, ab] = ink(a), [bt, bb] = ink(b), y0 = Math.max(at, bt), y1 = Math.min(ab, bb);
    if (x1 - x0 < 4 || y1 - y0 < Math.min(a.size, b.size) * 0.45) continue;
    if ((x1 - x0) * (y1 - y0) < 0.12 * Math.min(a.rect.width * a.rect.height, b.rect.width * b.rect.height)) continue;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (cy > 0 && cy < H && cx > 0 && cx < W) {
      const pile = pileAt(cx, cy), ia = pile.findIndex((e) => e === a.el || a.el.contains(e)), ib = pile.findIndex((e) => e === b.el || b.el.contains(e));
      if (ia >= 0 && ib >= 0 && pile.slice(Math.min(ia, ib), Math.max(ia, ib)).some((e) => rgba(cs(e).backgroundColor)[3] > 0.6)) continue;
    } else if (cs(a.el).position === "fixed" || cs(b.el).position === "fixed" || a.el.closest("header,nav,dialog,[role=dialog]") || b.el.closest("header,nav,dialog,[role=dialog]")) continue;
    hits.push(a.el, b.el);
  }
  scrollTo(sx, sy);
  if (hits.length) add("overlap", "error", "Pieces of text sit on top of each other.", hits);

  // Figures in neighbouring cells with nothing between them read as one figure.
  const joined: Element[] = [];
  for (const row of document.querySelectorAll("tr")) {
    const cells = [...row.children].map((c) => ({ c, at: text.filter((t) => c.contains(t.el)).map((t) => t.rect) })).filter((x) => x.at.length);
    for (let i = 1; i < cells.length; i++) { const a = cells[i - 1], b = cells[i], end = Math.max(...a.at.map((r) => r.right)), start = Math.min(...b.at.map((r) => r.left)); if (start - end < 6 && start > a.at[0].left && a.at.some((r) => b.at.some((q) => r.top < q.bottom - 3 && r.bottom > q.top + 3))) joined.push(a.c, b.c); }
    if (joined.length > 8) break;
  }
  if (joined.length) add("joined", "error", "Table cells run into each other, so two figures read as one. Give the cells side padding, or fewer columns on this width.", joined);

  // A label that spills out of the shape drawn for it, or breaks in two.
  const spill: Element[] = [], split: Element[] = [];
  const lines = new Map<Element, Leaf[]>();
  for (const t of text) if (t.el instanceof HTMLElement && t.size >= 9 && !theirs(t.el)) lines.set(t.el, [...(lines.get(t.el) ?? []), t]);
  for (const [el, ls] of lines) {
    const s = cs(el), drawn = rgba(s.backgroundColor)[3] > 0.2 || parseFloat(s.borderRightWidth) > 0, box = el.getBoundingClientRect(), words = (el.textContent ?? "").trim();
    if (s.display === "inline" || !drawn) continue;
    if (/visible/.test(s.overflowX) && ls.some((l) => l.rect.right > box.right + 2 || l.rect.left < box.left - 2)) spill.push(el);
    else if (/^(BUTTON|A)$/.test(el.tagName) && !el.children.length && words.length <= 24 && !(box.height >= 60 && box.height > box.width * 0.65) && new Set(ls.map((l) => Math.round(l.rect.top))).size > 1) split.push(el);
  }
  if (spill.length) add("spill", "error", "Text sticks out of the shape around it.", spill);
  if (split.length) add("split", "warn", "A short button label breaks onto a second line. Give it room, or white-space: nowrap.", split);

  // Things that need a finger.
  if (opts.phone) {
    const small = [...document.querySelectorAll("a[href],button,input:not([type=hidden]),select,[role=button],[role=tab],[role=switch]")].filter((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !shown(el) || within(el, "af-deck") || (r.width >= 28 && r.height >= 28) || (el.matches("[type=checkbox],[type=radio]") && r.width >= 22)) return false;
      const label = el.closest("label")?.getBoundingClientRect();
      if (label && label.height >= 28) return false;
      return !(el.tagName === "A" && cs(el).display === "inline"); // links in running text are fine
    });
    if (small.length) add("tap", "warn", "Controls are smaller than 28px, which is hard to tap.", small);
  }

  // Half a table hidden past the edge of a phone, with nothing to say so.
  if (opts.phone) {
    const half = [...document.querySelectorAll<HTMLElement>("body *")].filter((e) => /(auto|scroll)/.test(cs(e).overflowX) && e.clientWidth > 200 && e.scrollWidth > e.clientWidth * 1.5 && shown(e) && !theirs(e) && !e.closest("pre,af-board,af-canvas,af-sheet,af-deck,[role=tablist],nav") && !e.matches("textarea,input"));
    if (half.length) add("hidden", "warn", `On a phone, part of this is past the right edge: ${half.slice(0, 2).map((e) => `${Math.round((1 - e.clientWidth / e.scrollWidth) * 100)}%`).join(", ")} is out of sight until someone scrolls sideways. Restack it, or make sure the cut shows there's more.`, half);
  }

  // Loading and structure.
  const broken = [...document.images].filter((i) => i.complete && !i.naturalWidth && i.src && shown(i));
  if (broken.length) add("image", "error", "Images didn't load.", broken);
  const noAlt = [...document.images].filter((i) => !i.hasAttribute("alt") && !i.closest("[aria-hidden=true]"));
  if (noAlt.length) add("alt", "warn", "Images have no alt text. Describe them, or use alt=\"\" for decoration.", noAlt);
  const mute = [...document.querySelectorAll("button,a[href],[role=button]")].filter((b) => shown(b) && !(b as HTMLElement).innerText?.trim() && !b.getAttribute("aria-label") && !b.getAttribute("aria-labelledby") && !b.getAttribute("title") && !b.querySelector("img[alt]:not([alt='']),svg title,[aria-label]") && !b.closest("[aria-hidden=true]"));
  if (mute.length) add("label", "warn", "Buttons or links have no name for people using a screen reader. Add aria-label.", mute);
  const bare = [...document.querySelectorAll<HTMLInputElement>("input:not([type=hidden]):not([type=button]):not([type=submit]),select,textarea")].filter((i) => shown(i) && !i.labels?.length && !i.getAttribute("aria-label") && !i.getAttribute("aria-labelledby") && !i.title);
  if (bare.length) add("label", "warn", "Form fields have no label. A placeholder isn't one.", bare);

  // Fonts that were asked for and never arrived.
  const faces = new Map<string, boolean>();
  document.fonts.forEach((x) => { const n = x.family.replace(/["']/g, ""); faces.set(n, (faces.get(n) ?? false) || x.status === "loaded"); });
  const byFont = group(text, (t) => first(cs(t.el).fontFamily));
  const lost = [...byFont].filter(([n, g]) => n && !SYSTEM.test(n) && !faces.get(n) && g.length);
  // Georgia or system-ui is a different face on every machine, and on many a plain substitute.
  const head = [...text].filter((t) => t.rect.top + scrollY < H * 1.2 && !theirs(t.el)).sort((a, b) => b.size - a.size)[0], face = head && first(cs(head.el).fontFamily);
  if (!opts.phone && head && head.size >= 24 && SYSTEM.test(face) && !/^(ui-monospace|monospace|menlo|consolas)/i.test(face) && !document.querySelector('link[href*="_brand/"],[data-af-brand]')) add("font", "warn", `The largest words are set in ${face}, which is whatever each machine happens to have, so the page has no typeface of its own. Link a look (/_look/ID.css) or load a face that belongs to the subject.`, [head.el]);
  for (const [n, g] of lost.slice(0, 3)) add("font", "warn", faces.has(n) ? `The font ${n} failed to load, so a fallback shows.` : `The page asks for the font ${n} but never loads it. Most people will see a fallback.`, g.slice(0, 3).map((t) => t.el));

  const never = unset();
  if (never.length) add("vars", "warn", `The page uses ${never.slice(0, 6).map((v) => `var(${v})`).join(", ")}${never.length > 6 ? ` and ${never.length - 6} more` : ""}, and nothing sets ${never.length === 1 ? "it" : "them"}. Define ${never.length === 1 ? "it" : "them"} on :root, or link a brand.`);

  // How full is the first screen?
  const seen = text.filter((t) => t.rect.top < H && t.rect.bottom > 0).length, media = [...document.querySelectorAll("img,svg,canvas,video,iframe")].filter((e) => { const r = e.getBoundingClientRect(); return r.top < H && r.width * r.height > 4000 && shown(e); }).length;
  if (!seen && !media) add("blank", "error", "The first screen is empty.");
  else if (seen < 3 && !media && !document.querySelector("af-deck") && document.documentElement.scrollHeight <= H + 2) add("blank", "note", "Almost nothing shows on the first screen.");

  // What colours is it made of?
  const drawn = (el: SVGElement, s: CSSStyleDeclaration) => {
    const own = [...parents(el)].some((e) => e.hasAttribute("fill") || /fill\s*:/.test(e.getAttribute("style") ?? "")), black = !own && hex(rgba(s.fill)) === "#000000";
    return `a ${el.tagName} in ${el.ownerSVGElement ? name(el.ownerSVGElement) : name(el)}${black ? ", which has no fill set and so is black" : ""}`;
  };
  const area = new Map<string, { a: number; what: string }>();
  const put = (c: C, a: number, what: string) => { if (c[3] < 0.5 || a <= 0) return; const k = hex(c), cur = area.get(k); if (cur) cur.a += a; else area.set(k, { a, what }); };
  let budget = 3000;
  for (const el of all()) {
    if (budget-- < 0) break;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || !shown(el) || theirs(el)) continue;
    const s = cs(el);
    if (el instanceof SVGElement) { if (el.matches(SHAPES) && !el.closest("defs,clipPath,mask") && s.fill !== "none" && !/^url/.test(s.fill)) put(rgba(s.fill), r.width * r.height * 0.5, drawn(el, s)); }
    else { put(rgba(s.backgroundColor), Math.min(r.width, W) * Math.min(r.height, H * 3), name(el)); if (parseFloat(s.borderTopWidth) > 0) put(rgba(s.borderTopColor), r.width * parseFloat(s.borderTopWidth), name(el)); }
  }
  for (const t of text) if (!theirs(t.el)) put(rgba(t.el instanceof SVGElement ? cs(t.el).fill : cs(t.el).color), t.rect.width * t.rect.height * 0.3, name(t.el));
  const total = W * Math.max(H, document.documentElement.scrollHeight);
  const colors = [...area].map(([color, v]) => ({ color, share: v.a / total, what: v.what })).filter((x) => x.share > 0.0004).sort((a, b) => b.share - a.share).slice(0, 40);

  return {
    findings: f, // What someone sees change between light and dark. Outside the body, the canvas shows the body's own background.
    bg: [[0.02, 0.02], [0.5, 0.5], [0.98, 0.7]].map(([x, y]) => { let e = document.elementFromPoint(W * x, H * y); while (e && rgba(cs(e).backgroundColor)[3] < 0.9) e = parentOf(e); const c = rgba(cs(e ?? document.body).backgroundColor); return c[3] < 0.9 ? canvas() : hex(c); }).join(" ") + hex(rgba(cs(document.body).color)), height: document.documentElement.scrollHeight,
    words: (document.body.innerText.match(/\S+/g) ?? []).length, colors, fonts: [...byFont.keys()].filter(Boolean).slice(0, 8),
    outline: [...document.querySelectorAll("h1,h2,h3")].filter(shown).slice(0, 30).map((h) => `${"  ".repeat(Number(h.tagName[1]) - 1)}${(h as HTMLElement).innerText.trim().replace(/\s+/g, " ").slice(0, 100)}`),
    tells: [...tells(text), ...(opts.phone ? [] : flat(text, opts.kind))],
  };
}

/**
 * What makes a page correct and forgettable. None of these is a fault, so they come as advice, and only the
 * plainest three: an agent that hears "nothing broken" tends to stop, and this is the reason not to.
 */
function flat(text: Leaf[], kind = "page"): string[] {
  const W = innerWidth, H = innerHeight, tall = document.documentElement.scrollHeight, out: string[] = [];
  if (W < 1000 || document.querySelector("af-deck,af-board,af-canvas")) return out;
  if (/^(app|game|explainer|page)$/.test(kind)) {
    const uses = [...document.querySelectorAll(kind === "page" ? "input[type=range],[role=slider],[data-main]" : "input[type=range],canvas,form,[role=slider],[contenteditable=true],[data-main]")].filter((e) => shown(e) && e.getBoundingClientRect().width > 60).map((e) => ({ e, y: e.getBoundingClientRect().top + scrollY })).sort((a, b) => a.y - b.y)[0];
    // Something to press on the first screen is what they came for, and this is the rest of it.
    const ready = /^(app|game)$/.test(kind) && [...document.querySelectorAll("button,input,select,textarea,[role=button]")].some((e) => { const r = e.getBoundingClientRect(); return shown(e) && r.width > 30 && r.top + scrollY < H - 60 && !e.closest("nav,header:not(:only-child)"); });
    if (uses && uses.y > H - 40 && !ready) out.push(`What people came to use (${name(uses.e)}) starts ${Math.round(uses.y)}px down, below the first ${H}px screen. Most will not know it's there. Bring it up beside the opening words, or cut what's above it.`);
  }
  if (kind === "doc" || document.querySelector("af-doc")) {
    const drawn = [...all()].some((e) => { if (!/^(svg|img|canvas|video)$/i.test(e.tagName) || (e as SVGElement).ownerSVGElement) return false; const r = e.getBoundingClientRect(); return r.width * r.height > 24000 && shown(e); });
    const big = text.some((t) => t.size >= 54 && !t.el.closest("h1"));
    const tables = [...document.querySelectorAll("table")].filter(shown).length;
    if (!drawn && !big && tall > H * 2) out.push(`There is nothing to look at in this document: ${tables > 1 ? `${tables} tables and` : "only"} running text from top to bottom. Find the one thing worth seeing and draw it where it's argued: a chart from a table (<af-chart from="#its-id">), the dates as a timeline, or the number it all rests on set very large.`);
    return out;
  }
  // A page that ends early leaves the rest of the screen bare, which on a big one is most of what people see.
  const ends = Math.max(0, ...[...all()].filter((e) => (/^(svg|img|canvas|video|button|input|textarea|select)$/i.test(e.tagName) || [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim()) || (rgba(cs(e).backgroundColor)[3] > 0.5 && !/^(BODY|MAIN)$/.test(e.tagName) && e.getBoundingClientRect().height < H * 0.98 && ratio(rgba(cs(e).backgroundColor), behind(e.parentElement ?? document.body) ?? [255, 255, 255, 1]) > 1.05)) && shown(e)).map((e) => e.getBoundingClientRect().bottom + scrollY));
  if (tall <= H * 1.02 && ends > 0 && ends < H * 0.76) out.push(`The bottom ${Math.round((1 - ends / H) * 100)}% of the screen is bare on a desktop. Let the main thing grow into it (a drawing ${kind === "page" ? "or a title" : ""} sized in vh, say min(72vh, 60vw)), or centre what's there and set it larger.`.replace("  ", " "));
  if (/^(app|game)$/.test(kind)) return out;
  const page = hex(behind(document.body) ?? [255, 255, 255, 1]), y = scrollY;
  const inked = [...all()].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 24 && r.height > 24 && r.right > 0 && r.left < W && shown(e); });
  // Anything that isn't text: pictures, drawings, and areas painted in a colour of their own.
  const seen = inked.flatMap((e) => {
    const r = e.getBoundingClientRect(), s = cs(e), pic = e.matches("svg,img,canvas,video") && !(e as SVGElement).ownerSVGElement;
    const paint = !pic && !(e instanceof SVGElement) && (s.backgroundImage !== "none" || (rgba(s.backgroundColor)[3] > 0.5 && ratio(rgba(s.backgroundColor), rgba(page)) > 1.18));
    return pic || paint ? [{ e, r, pic, colour: paint ? hex(rgba(s.backgroundColor)) : "" }] : [];
  });
  const words = text.filter((t) => t.size >= 9 && t.rect.width > 8);

  // How far across the content reaches, screenful by screenful.
  const strip = 120, reach: { l: number; r: number }[] = [];
  for (let top = -y; top < tall - y; top += strip) {
    const xs = [...words.map((t) => t.rect), ...seen.filter((s) => s.pic).map((s) => s.r)].filter((r) => r.top < top + strip && r.bottom > top);
    if (xs.length) reach.push({ l: Math.min(...xs.map((r) => r.left)), r: Math.max(...xs.map((r) => r.right)) });
  }
  const lop = reach.filter((b) => b.r < W * 0.68 && b.l < W * 0.24).length / Math.max(1, reach.length);
  if (tall > H * 1.2 && reach.length > 6 && lop > 0.55) out.push(`On ${Math.round(lop * 100)}% of the page the right third is empty on a wide screen, and nothing answers it. Put something there that earns it (a drawing, the figure the paragraph is about, a margin note), or let the main visual run the full width.`);

  // One narrow column down the middle of a wide screen, and nothing that ever leaves it.
  const slim = reach.filter((b) => b.r - b.l < W * 0.6 && b.l > W * 0.17 && b.r < W * 0.83).length / Math.max(1, reach.length), wideOnes = seen.filter((s) => s.r.width > W * 0.86 && s.r.height > 90 && !s.e.matches("body,html,main")).reduce((n, s) => n + s.r.height, 0);
  // A page laid out for a sheet of paper is as wide as the paper.
  const forPaper = [...document.styleSheets].some((s) => { try { return [...s.cssRules].some((r) => r instanceof CSSPageRule); } catch { return false; } });
  if (!forPaper && tall > H * 1.4 && reach.length > 8 && slim > 0.66 && wideOnes < tall * 0.45) out.push(`${Math.round(slim * 100)}% of the page is one column down the middle of a wide screen, with empty sides. Use the width: set two things side by side where they answer each other, hang notes or figures beside the text, or let the main visual run edge to edge.`);

  const sizes = new Map<number, number>();
  for (const t of words) if (t.size <= 30) sizes.set(Math.round(t.size), (sizes.get(Math.round(t.size)) ?? 0) + t.rect.width / t.size);
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 16, top = Math.max(0, ...words.filter((t) => t.rect.top + y < H).map((t) => t.size));
  if (top && top / body < 2.8 && kind !== "sheet" && !document.querySelector("af-sheet")) out.push(`The largest words on the first screen are ${Math.round(top)}px against ${body}px running text, only ${(top / body).toFixed(1)}×. Pick the one thing people should remember, a phrase or a figure, and set it far larger.`);

  const first = seen.filter((s) => s.r.top + y < H * 0.92 && s.r.bottom + y > 0), area = (r: DOMRect) => Math.max(0, Math.min(r.right, W) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom + y, H) - Math.max(r.top + y, 0));
  if (!first.some((s) => area(s.r) > W * H * (s.pic ? 0.06 : 0.12)) && top < 92) out.push("The first screen is words on one flat colour. Show the idea there as well: a drawing made for it, the main chart, or a band of the strongest colour behind the opening.");

  // Sections that all have the same shape read as a list, however good each one is.
  let list = document.querySelector("main") ?? document.body;
  while (list.children.length === 1 && list.children[0].children.length > 1) list = list.children[0] as HTMLElement;
  const shape = (e: Element) => {
    const r = e.getBoundingClientRect(), inside = seen.filter((s) => e.contains(s.e) && s.e !== e), ground = [e, ...inside.filter((s) => s.r.width > W * 0.9).map((s) => s.e)].map((x) => rgba(cs(x).backgroundColor)).find((c) => c[3] > 0.5);
    const cols = new Set(words.filter((t) => e.contains(t.el)).map((t) => Math.round(t.rect.left / 90))).size;
    return `${ground ? hex(ground) : page}|${inside.some((s) => s.pic && s.r.width * s.r.height > 30000) ? "drawn" : "words"}|${Math.min(3, cols)}|${r.width > W * 0.9 ? "wide" : "narrow"}`;
  };
  const parts = [...list.children].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 160 && !e.matches("header,footer,nav,aside,script,style") && shown(e); }).map(shape);
  let run = 1, most = 1; for (let i = 1; i < parts.length; i++) { run = parts[i] === parts[i - 1] ? run + 1 : 1; most = Math.max(most, run); }
  if (most >= 4) out.push(`${most} sections in a row have the same layout on the same colour. Change the pace: give one a full-width visual or the band colour, set another as a single large line, and let the least important shrink.`);
  else if (tall > H * 2.3 && !seen.some((s) => s.r.width > W * 0.86 && s.r.height > 90 && (s.pic || s.colour) && !s.e.matches("body,html"))) out.push("From top to bottom the page sits on one flat colour. Give one moment the full width: a band of --band behind the finding, or the main visual edge to edge.");
  return out.slice(0, 3);
}

/**
 * Words that can't be seen in the picture that was taken: wherever they should be, everything is their own colour.
 * Works from the pixels, so it doesn't matter how the ground behind them came to be painted.
 */
const told = new Set<Element>();
async function lost(picture: string, full = false, clip?: { x: number; y: number; width: number }): Promise<Finding | null> {
  const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(picture), (c) => c.charCodeAt(0))], { type: "image/jpeg" })), k = bmp.width / (clip?.width ?? innerWidth), ox = clip?.x ?? 0, oy = clip?.y ?? 0, wide = clip?.width ?? innerWidth, c = document.createElement("canvas");
  c.width = bmp.width; c.height = Math.min(bmp.height, 14000);
  const g = c.getContext("2d", { willReadFrequently: true })!; g.drawImage(bmp, 0, 0);
  const gone: Element[] = [], faint: Element[] = [], sums = new Map<Element, [number, number, number]>();
  // What floats is meant to pass over things: words that happen to be under it aren't lost.
  const floats = [...all()].filter((e) => /fixed|sticky/.test(cs(e).position) && shown(e)).map((e) => ({ e, r: e.getBoundingClientRect() })).filter((f) => f.r.width * f.r.height < innerWidth * innerHeight * 0.6);
  for (const t of leaves()) {
    if (floats.some((f) => f.r.left < t.rect.right && f.r.right > t.rect.left && f.r.top < t.rect.bottom && f.r.bottom > t.rect.top && !f.e.contains(t.el))) continue;
    const s = cs(t.el), ink = rgba(t.el instanceof SVGElement && s.fill !== "none" ? s.fill : s.webkitTextFillColor || s.color), top = t.rect.top - oy + (full ? scrollY : 0), left = t.rect.left - ox;
    if (ink[3] < 0.6 || t.rect.width < 14 || s.mixBlendMode !== "normal" || /gradient|url/.test(s.fill) || t.el.closest("[aria-hidden=true],:disabled,[data-placeholder]")) continue;
    if (top < 0 || (top + t.rect.height) * k > c.height || left < 0 || t.rect.right - ox > wide) continue;
    // Only the band the letters stand in: what lies above and below them says nothing about reading them.
    const step = Math.max(14, t.size * 1.3), n = Math.max(1, Math.round(t.rect.width / step)), tally = sums.get(t.el) ?? [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const x = Math.floor((left + (t.rect.width * i) / n) * k), w = Math.max(2, Math.floor((t.rect.width / n) * k)), y = Math.floor((top + t.rect.height * 0.24) * k), hh = Math.max(2, Math.floor(t.rect.height * 0.56 * k)), d = g.getImageData(x, y, w, hh).data;
      let apart = 0, clear = 0; const px = d.length / 4, jump = Math.max(1, Math.floor(px / 260));
      for (let p = 0; p < px; p += jump) { const r = ratio([d[p * 4], d[p * 4 + 1], d[p * 4 + 2], 1], ink); if (r > 1.45) apart++; if (r > (t.size >= 24 ? 1.9 : 2.3)) clear++; }
      tally[1]++; if (apart < (px / jump) * 0.04) tally[0]++;
      // Even the heaviest letters leave a third of their box to what's behind them, so if hardly any of it stands apart they can't be made out.
      else if (clear < (px / jump) * 0.16) tally[2]++;
    }
    sums.set(t.el, tally);
  }
  let worst = 0;
  for (const [el, [bad, all]] of sums) if (bad / all > 0.3 && !seenThrough(el)) { gone.push(el); worst = Math.max(worst, bad / all); }
  if (!gone.length) for (const [el, [bad, all, dim]] of sums) if ((bad + dim) / all > 0.3 && !seenThrough(el) && !told.has(el) && !told.has(el.parentElement!)) { faint.push(el); worst = Math.max(worst, (bad + dim) / all); }
  if (faint.length) return { rule: "contrast", level: worst > 0.6 ? "error" : "warn", say: "Words are hard to make out against the picture behind them. Move them to a plainer part, put a solid panel behind them, or change their colour.", where: faint.slice(0, 6).map(name), count: faint.length };
  return gone.length ? { rule: "contrast", level: "error", say: `Words can't be seen: ${worst > 0.95 ? "they are" : `${Math.round(worst * 100)}% of them ${worst > 0.5 ? "are" : "is"}`} the colour of what's behind them. Something that should be under them isn't there.`, where: gone.slice(0, 6).map(name), count: gone.length } : null;
}
/**
 * Words with something painted over them. The browser is asked what lies on top at each spot, so stacking, order
 * and the shape of a drawing all count. The page is stepped through a screen at a time, and put back.
 */
function covered(text: Leaf[]): [Element, number][] {
  if ([...document.querySelectorAll("dialog[open],[aria-modal=true]")].some(shown)) return [];
  const touch = document.createElement("style"), back = scrollY, H = innerHeight, tally = new Map<Element, [number, number]>();
  // Decorations are often told to let the pointer through, which would hide them from the question.
  touch.textContent = "*{pointer-events:auto!important}html{scroll-behavior:auto!important}"; document.head.appendChild(touch);
  const at = (x: number, y: number) => { let e = document.elementFromPoint(x, y); while (e?.shadowRoot) { const i = e.shadowRoot.elementFromPoint(x, y); if (!i || i === e) break; e = i; } return e; };
  const holds = (a: Element, b: Element) => { for (let e: Element | null = b; e; e = parentOf(e)) if (e === a) return true; return false; };
  const known = new Map<Element, boolean>(), paints = (e: Element) => {
    if (known.has(e)) return known.get(e)!;
    const s = cs(e), solid = (c: string, o = "1") => { const v = rgba(c)[3] * (o.endsWith("%") ? parseFloat(o) / 100 : Number(o)); return v > 0.6; };
    let ok = e instanceof SVGElement ? /^(path|rect|circle|ellipse|polygon|use|image)$/.test(e.tagName) && (e.tagName === "image" || (s.fill !== "none" && (/url/.test(s.fill) || solid(s.fill, s.fillOpacity)))) : /^(IMG|VIDEO)$/.test(e.tagName) || solid(s.backgroundColor) || /url\(/.test(s.backgroundImage);
    // What floats is meant to pass over things, and what's mixed in or faint lets the words show.
    let o = 1; for (let p: Element | null = e; ok && p && p !== document.body; p = parentOf(p)) { const c = cs(p); o *= Number(c.opacity); if (o < 0.6 || c.mixBlendMode !== "normal" || /fixed|sticky/.test(c.position)) ok = false; }
    known.set(e, ok); return ok;
  };
  try {
    const last = Math.min(document.documentElement.scrollHeight - H, H * 11), floats = new Set(text.map((t) => t.el).filter((e) => { for (let p: Element | null = e; p && p !== document.body; p = parentOf(p)) if (/fixed|sticky/.test(cs(p).position)) return true; return false; }));
    for (let y = 0; ; y += H) {
      const top = Math.min(y, Math.max(0, last)); if (y || back) scrollTo(0, top);
      const off = scrollY - back;
      for (const t of text) {
        // What floats stays where it is while the page goes by, so it's asked about once, where the page was found.
        if (floats.has(t.el)) { if (Math.abs(off) > 2) continue; }
        const my = (t.rect.top + t.rect.bottom) / 2 - off; if (my < 2 || my > H - 2 || t.rect.width < 14 || t.el.closest("[aria-hidden=true]")) continue;
        const n = Math.max(2, Math.min(8, Math.round(t.rect.width / 36))), sum = tally.get(t.el) ?? [0, 0];
        for (let i = 0; i < n; i++) {
          const x = t.rect.left + (t.rect.width * (i + 0.5)) / n; if (x < 1 || x > innerWidth - 1) continue;
          const e = at(x, my); sum[1]++; if (!e || holds(e, t.el) || holds(t.el, e)) continue;
          // A drawing's letters are only solid where they're inked, so between strokes the shape beneath answers.
          if (t.el instanceof SVGElement && !(t.el.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
          if (paints(e)) sum[0]++;
        }
        tally.set(t.el, sum);
      }
      if (top >= last) break;
    }
  } finally { touch.remove(); if (scrollY !== back) scrollTo({ top: back, behavior: "instant" as ScrollBehavior }); }
  return [...tally].filter(([e, [bad, all]]) => bad > 1 && bad / all > 0.25 && !seenThrough(e)).map(([e, [bad, all]]) => [e, bad / all] as [Element, number]).sort((a, b) => b[1] - a[1]).slice(0, 8);
}
/** Faint on purpose, or faded out at this moment. */
const seenThrough = (el: Element) => { let o = 1; for (let e: Element | null = el; e; e = parentOf(e)) o *= Number(cs(e).opacity); return o < 0.5; };

/** Grids of boxes with a gap where a box should be: a lone card in the last row, or a column nothing ever fills. */
function holes(): [Element, string][] {
  const out: [Element, string][] = [];
  for (const g of document.querySelectorAll("body *")) {
    const s = cs(g); if (s.display !== "grid" || /column/.test(s.gridAutoFlow) || !shown(g)) continue;
    const tracks = s.gridTemplateColumns.split(" ").map(parseFloat).filter((t) => t > 60), n = tracks.length; if (n < 2 || n > 6) continue;
    const kids = [...g.children].filter((k) => !/absolute|fixed/.test(cs(k).position) && shown(k)), boxes = kids.filter((k) => { const c = cs(k); return rgba(c.backgroundColor)[3] > 0.4 || c.backgroundImage !== "none" || parseFloat(c.borderTopWidth) > 0 && c.borderTopStyle !== "none" && parseFloat(c.borderLeftWidth) > 0 || c.boxShadow !== "none"; });
    if (kids.length < 2 || boxes.length < kids.length * 0.7) continue;
    const box = g.getBoundingClientRect(), right = box.right - parseFloat(s.paddingRight) - parseFloat(s.borderRightWidth), r = kids.map((k) => k.getBoundingClientRect()), far = Math.max(...r.map((x) => x.right)), w = Math.min(...tracks);
    if (box.width < 320) continue;
    const rows: DOMRect[][] = []; for (const x of [...r].sort((a, b) => a.top - b.top || a.left - b.left)) { const last = rows[rows.length - 1]; last && Math.abs(last[0].top - x.top) < 8 ? last.push(x) : rows.push([x]); }
    const last = rows[rows.length - 1], end = Math.max(...last.map((x) => x.right));
    if (far < right - w * 0.8) out.push([g, `Nothing ever stands in the last of the ${n} columns here, so the right of it is empty. Use as many columns as there are things: ${kids.length} of them.`]);
    // Anything tall beside the last row may be what fills the place.
    else if (rows.length > 1 && rows.length < 4 && end < far - w * 0.8 && !r.some((x) => x.right > end + 8 && x.bottom > last[0].top + 8)) out.push([g, `${kids.length} boxes in ${n} columns leave a hole in the last row. ${kids.length % 2 || n === 2 ? "Let one of them, the one that matters most, take two columns" : `Use ${kids.length === 4 ? "two columns or four" : "a number of columns that divides them"}`}, or let the last one stretch.`]);
    if (out.length > 1) break;
  }
  return out;
}

/** "Thursday 12 March" when the twelfth is a Friday. Understands the page's own language as well as English. */
function misdated(text: Leaf[]): { say: string; sure: boolean }[] {
  const out = new Map<string, { say: string; sure: boolean }>(), all = `${document.body.innerText}\n${text.filter((t) => t.el instanceof SVGElement).map((t) => t.el.textContent).join("\n")}`.slice(0, 200_000);
  const years = [...new Set([...all.matchAll(/\b(20[1-4]\d)\b/g)].map((m) => Number(m[1])))], today = new Date(), esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const lang of new Set([document.documentElement.lang || "en", "en"])) {
    const name = (o: Intl.DateTimeFormatOptions, d: Date) => { try { return new Intl.DateTimeFormat(lang, { ...o, timeZone: "UTC" }).format(d).toLowerCase().replace(/\.$/, ""); } catch { return ""; } };
    const days = new Map<string, number>(), months = new Map<string, number>();
    for (const style of ["long", "short"] as const) { for (let i = 0; i < 7; i++) days.set(name({ weekday: style }, new Date(Date.UTC(2024, 0, 7 + i))), i); for (let i = 0; i < 12; i++) months.set(name({ month: style }, new Date(Date.UTC(2024, i, 15))), i); }
    days.delete(""); months.delete(""); if (!days.size || !months.size) continue;
    const any = (m: Map<string, number>) => [...m.keys()].sort((a, b) => b.length - a.length).map(esc).join("|"), D = any(days), M = any(months);
    const ways = [new RegExp(`(?<!\\p{L})(${D})\\.?,?\\s+(?:the\\s+|el\\s+|le\\s+|den\\s+|il\\s+)?(\\d{1,2})(?:st|nd|rd|th|er|\\.|º)?\\s+(?:of\\s+|de\\s+)?(${M})(?!\\p{L})\\.?,?(?:\\s+(?:de\\s+)?(20\\d\\d))?`, "giu"), new RegExp(`(?<!\\p{L})(${D})\\.?,?\\s+(${M})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d),?(?:\\s+(20\\d\\d))?`, "giu")];
    for (const [i, re] of ways.entries()) for (const m of all.matchAll(re)) {
      const day = Number(i ? m[3] : m[2]), month = months.get((i ? m[2] : m[3]).toLowerCase())!, want = days.get(m[1].toLowerCase())!, said = m[0].replace(/\s+/g, " ").replace(/[,.\s]+$/, "");
      if (day < 1 || day > 31) continue;
      const on = (y: number) => new Date(Date.UTC(y, month, day)), is = (y: number) => on(y).getUTCMonth() === month && on(y).getUTCDay() === want, called = (y: number) => new Intl.DateTimeFormat("en", { weekday: "long", timeZone: "UTC" }).format(on(y));
      if (m[4]) { if (!is(Number(m[4]))) out.set(said, { say: `${said} is a ${called(Number(m[4]))}.`, sure: true }); continue; }
      // No year written: one the page mentions, or else the next time that date comes round.
      const next = on(today.getFullYear()).getTime() < today.getTime() - 45 * 864e5 ? today.getFullYear() + 1 : today.getFullYear(), may = [...years, next, today.getFullYear()];
      if (!may.some(is)) out.set(said, { say: `${said}: in ${may[0]} that's a ${called(may[0])}.`, sure: false });
    }
  }
  return [...out.values()];
}

/** Habits that make a page look machine-made. Each is fine on purpose; together they're a default. */
function tells(text: Leaf[]): string[] {
  const out: string[] = [];
  const els = [...all()].slice(0, 4000);
  const grads = els.filter((e) => /gradient/.test(cs(e).backgroundImage) && shown(e));
  const violet = (css: string) => (css.match(/(?:rgba?|oklch|hsla?)\([^)]*\)/g) ?? []).map((c) => hsl(rgba(c))).filter((c) => c.s > 0.35 && c.l > 0.25 && c.l < 0.85 && c.h > 235 && c.h < 325).length;
  if (grads.some((e) => violet(cs(e).backgroundImage) >= 1 && e.getBoundingClientRect().width > 120)) out.push("A violet-to-something gradient is the most common look of generated pages. Use a flat colour that belongs to the subject.");
  if (els.some((e) => cs(e).backgroundClip === "text" && /gradient/.test(cs(e).backgroundImage))) out.push("Gradient-filled text reads as a template. Set the words in one colour and let size or weight carry them.");
  const fonts = [...new Set(text.map((t) => first(cs(t.el).fontFamily)))].filter((x) => !SYSTEM.test(x));
  if (fonts.length === 1 && /^(inter|roboto|open sans|poppins|montserrat|space grotesk|dm sans|plus jakarta sans)$/i.test(fonts[0])) out.push(`${fonts[0]} on everything is the default choice. Pick a display face with a reason to be on this page.`);
  const emoji = text.filter((t) => /^\p{Extended_Pictographic}/u.test(([...t.el.childNodes].find((n) => n.nodeType === 3 && n.nodeValue!.trim())?.nodeValue ?? "").trim()) && !t.el.closest("button,[role=button],[data-af-emoji]"));
  if (emoji.length >= 3) out.push("Emoji are standing in for icons. Draw small shapes, use numbers, or leave them out.");
  const ribs = els.filter((e) => { const s = cs(e); return parseFloat(s.borderLeftWidth) >= 3 && !parseFloat(s.borderTopWidth) && rgba(s.borderLeftColor)[3] > 0.5 && parseFloat(s.borderTopLeftRadius) > 2 && e.getBoundingClientRect().height > 40; });
  if (ribs.length >= 2) out.push("Rounded cards with a coloured stripe down the left are a stock pattern. Separate items with space, a rule or type.");
  const bg = hsl(behind(document.body) ?? [255, 255, 255, 1]), h1 = document.querySelector("h1");
  const serif = !!h1 && /serif|georgia|playfair|fraunces|garamond|lora|merriweather|instrument|cormorant/i.test(cs(h1).fontFamily.split(",")[0]);
  const rust = els.some((e) => { const c = rgba(cs(e).backgroundColor); const h = hsl(c); return c[3] > 0.8 && h.s > 0.4 && h.h > 8 && h.h < 26 && h.l > 0.35 && h.l < 0.65 && e.getBoundingClientRect().width > 40; });
  if (bg.l > 0.92 && bg.l < 0.985 && bg.h > 25 && bg.h < 60 && bg.s > 0.15 && serif && rust) out.push("Cream paper, a high-contrast serif and a rust accent is this year's stock look. Change at least two of the three.");
  if (bg.l < 0.09 && els.filter((e) => { const h = hsl(rgba(cs(e).color)); return h.s > 0.85 && h.l > 0.5 && h.l < 0.75; }).length > 2 && fonts.some((x) => /mono/i.test(x))) out.push("Near-black with one neon colour and monospace labels is a stock look. Give the dark a hue and the type a reason.");
  const brows = text.filter((t) => { const s = cs(t.el); return (s.textTransform === "uppercase" || /^[A-Z0-9 ·/&—-]{4,}$/.test((t.el.textContent ?? "").trim())) && t.size <= 14 && parseFloat(s.letterSpacing) > 0.5 && /^H[1-3]$/.test(t.el.nextElementSibling?.tagName ?? ""); });
  if (brows.length >= 3) out.push("Small capital labels sit above every heading. Keep only the ones that say something the heading doesn't.");
  const rows = els.filter((e) => /grid|flex/.test(cs(e).display) && e.children.length === 3 && [...e.children].every((c) => parseFloat(cs(c).borderTopLeftRadius) > 4 && c.getBoundingClientRect().height > 90 && c.querySelector("h3,h4,strong") && c.querySelector("svg,img,[class*=icon]")) && e.getBoundingClientRect().width > 600);
  if (rows.length) out.push("Three equal cards, each with an icon, a heading and a line of text, is filler unless there really are three equal things.");
  const steps = text.filter((t) => /^0[1-9]$/.test((t.el.textContent ?? "").trim()));
  if (steps.length >= 3 && !document.querySelector("af-deck")) out.push("Numbered markers (01, 02, 03) suggest a sequence. Keep them only if the order matters.");
  if (els.filter((e) => /blur/.test(cs(e).backdropFilter ?? "")).length > 3) out.push("Frosted glass is on several panels. One layer at most, and only over something worth blurring.");
  return out;
}

/** Reads what a site looks like: the colours, type and shape a visitor would remember. */
/** A look at the first colour of a gradient, for telling what a hero is painted with. */
const gradient = (s: CSSStyleDeclaration): C | null => { const m = s.backgroundImage.match(/^linear-gradient\([^#r]*(rgba?\([^)]+\)|#[0-9a-f]+)/i); return m ? rgba(m[1]) : null; };
/** The site's own mark: the picture, drawing or wordmark in its header that leads home. */
function findLogo(vis: Element[]): Element | null {
  const home = (e: Element) => { const h = e.getAttribute("href"); return !!h && (h === "/" || h === "./" || h === "#" || h === location.pathname || h.replace(/\/$/, "") === location.origin || h.replace(/\/$/, "") === `${location.origin}/${location.pathname.split("/")[1] ?? ""}`); };
  const fits = (e: Element) => { const r = e.getBoundingClientRect(); return r.top < 180 && r.top >= -5 && r.width >= 18 && r.width <= 420 && r.height >= 12 && r.height <= 150; };
  const score = (e: Element) => {
    const said = `${e.id} ${e.getAttribute("class") ?? ""} ${e.getAttribute("aria-label") ?? ""} ${e.getAttribute("alt") ?? ""} ${e.getAttribute("src") ?? ""}`, a = e.closest("a"), r = e.getBoundingClientRect();
    const drawn = e.matches("img,svg") || !!e.querySelector("img,svg");
    return (/logo|brand|wordmark/i.test(said) ? 4 : 0) + (a && home(a) ? 3 : 0) + (drawn ? 3 : 0) + (r.left < innerWidth * 0.35 ? 2 : 0) + (e.closest("header,nav,[role=banner],[class*=header i],[class*=nav i]") ? 2 : 0) - (/icon|menu|search|cart|avatar|flag/i.test(said) ? 5 : 0) - (e.matches("a") && (e.textContent ?? "").trim().length > 34 ? 6 : 0);
  };
  return vis.filter((e) => e.matches("header a,nav a,a[href='/'],img,svg,[class*=logo i],[id*=logo i]") && !(e as SVGElement).ownerSVGElement && fits(e)).map((e) => ({ e, n: score(e) })).filter((x) => x.n >= 7).sort((x, y) => y.n - x.n || y.e.getBoundingClientRect().width - x.e.getBoundingClientRect().width)[0]?.e ?? null;
}
export function brand() {
  styles.clear();
  const W = innerWidth;
  const vis = [...all()].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.top < 6000 && shown(e); }).slice(0, 5000);
  // Many sites leave the body white and paint a wrapper inside it: the wrapper is the page.
  const tall = document.documentElement.scrollHeight, wrap = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > W * 0.97 && r.height > tall * 0.7 && rgba(cs(e).backgroundColor)[3] > 0.9; }).at(-1);
  const bg = (wrap && behind(wrap)) ?? behind(document.body) ?? [255, 255, 255, 1];
  const tally = <K,>() => { const m = new Map<K, number>(); return { add: (k: K, n: number) => m.set(k, (m.get(k) ?? 0) + n), top: () => [...m].sort((a, b) => b[1] - a[1]).map((x) => x[0]) }; };
  const ink = tally<string>(), quiet = tally<string>(), vivid = tally<string>(), lines = tally<string>(), body = tally<string>(), mono = tally<string>(), display = tally<string>(), used = new Set<string>();
  const chroma = (c: C) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
  const near = (a: C, b: C) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 24;
  const bands: { c: C; area: number; el: Element }[] = [];
  for (const e of vis) {
    const s = cs(e), r = e.getBoundingClientRect(), words = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue!.trim()).join(" ").length;
    const c = rgba(s.color), b = rgba(s.backgroundColor);
    if (words > 3) {
      const size = parseFloat(s.fontSize), f = first(s.fontFamily);
      // White text in a dark header says nothing about text on the page's own background, so each counts only at home.
      const on = c[3] > 0.5 ? behind(e) : null;
      if (on && near(on, bg)) { const k = ratio(over(c, bg), bg), hx = hex(over(c, bg)); if (k > 8) ink.add(hx, words); else if (k >= 3.6 && chroma(c) < 90 && !e.closest("a,button")) quiet.add(hx, words); }
      if (/mono|code/i.test(f)) mono.add(f, words); else (size >= 26 || /^H[12]$/.test(e.tagName) ? display : body).add(f, words * (size >= 26 ? size : 1));
      if (chroma(c) > 80 && e.closest("a,button")) vivid.add(hex(c), words * 6);
      used.add(hex(c));
    }
    if (b[3] > 0.8) used.add(hex(b));
    if (b[3] > 0.8 && chroma(b) > 60) vivid.add(hex(b), Math.min(20000, r.width * r.height) * (e.matches("a,button,[class*=btn],[class*=button]") ? 6 : r.width > W * 0.9 ? 0.6 : 1));
    const big = b[3] > 0.8 ? b : gradient(s);
    if (big && big[3] > 0.8 && r.width > W * 0.88 && r.height > 48 && !near(big, bg)) bands.push({ c: big, area: r.width * Math.min(r.height, 900), el: e });
    if (parseFloat(s.borderBottomWidth) > 0 && s.borderBottomStyle === "solid" && r.width > 80) { const l = rgba(s.borderBottomColor), on = e.parentElement && behind(e.parentElement); if (l[3] > 0.04 && on && near(on, bg)) { const k = ratio(over(l, bg), bg); if (k > 1.08 && k < 4) lines.add(hex(over(l, bg)), 1); } }
  }
  const btn = vis.filter((e) => e.matches("a,button,input[type=submit],[role=button]")).map((e) => ({ e, s: cs(e), r: e.getBoundingClientRect() }))
    .filter(({ s, r }) => rgba(s.backgroundColor)[3] > 0.8 && ratio(rgba(s.backgroundColor), bg) > 1.6 && r.height > 26 && r.height < 90 && r.width < 420)
    .sort((a, b) => chroma(rgba(b.s.backgroundColor)) - chroma(rgba(a.s.backgroundColor)))[0];
  const h = vis.filter((e) => /^H[12]$/.test(e.tagName)).sort((a, b) => parseFloat(cs(b).fontSize) - parseFloat(cs(a).fontSize))[0], hs = h ? cs(h) : null;
  const colors = vivid.top();
  // Dark sites often set headings in white and running text in grey: the heading's colour is the ink, and the grey is the quiet one.
  const inks = ink.top(), hOn = h && behind(h), hc = hs && hOn && near(hOn, bg) ? over(rgba(hs.color), bg) : null;
  if (hc && inks[0] && chroma(hc) < 90 && ratio(hc, bg) > ratio(rgba(inks[0]), bg) * 1.25) { if (ratio(rgba(inks[0]), bg) < 13) quiet.add(inks[0], 1e6); inks.unshift(hex(hc)); }
  const accent = colors[0] ?? (btn ? hex(rgba(btn.s.backgroundColor)) : inks[0]);
  const hueOf = (x: string) => hsl(rgba(x)).h;
  const card = vis.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 180 && r.width < W * 0.8 && r.height > 120 && !e.matches("img,video") && parseFloat(cs(e).borderTopLeftRadius) >= 0 && (rgba(cs(e).backgroundColor)[3] > 0.5 || parseFloat(cs(e).borderTopWidth) > 0); }).map((e) => parseFloat(cs(e).borderTopLeftRadius)).sort((a, b) => a - b);
  const site = document.querySelector<HTMLMetaElement>('meta[property="og:site_name"]')?.content || document.title.split(/\s[|·–—-]\s|:\s/).sort((a, b) => a.length - b.length)[0];
  const clean = (x?: string) => (x && !SYSTEM.test(x) ? x.replace(/^__|_[0-9a-f]{6}$|_Fallback.*$/g, "").replace(/_/g, " ").replace(/[\s-]*(variable|vf|var)$/i, "").trim() : null);
  const button = btn ? parseFloat(btn.s.borderTopLeftRadius) : 8;
  // The big colour a site is recognised by often isn't its accent: it's what the header or hero is painted with.
  const wide = tally<string>(); for (const x of bands) wide.add(hex(x.c), x.area);
  const band = wide.top()[0], onBand = band ? (ratio([255, 255, 255, 1], rgba(band)) >= ratio(rgba(inks[0] ?? "#111"), rgba(band)) ? "#ffffff" : (inks[0] ?? "#111111")) : undefined;
  // Colours the site itself gives a name to, and really uses.
  const vars: [string, string][] = [], root = cs(document.documentElement);
  try {
    for (const sheet of document.styleSheets) { let rules: CSSRuleList; try { rules = sheet.cssRules; } catch { continue; } for (const r of rules) if (r instanceof CSSStyleRule && /(^|,)\s*(:root|html|body)\s*(,|$)/.test(r.selectorText)) for (const p of r.style) if (p.startsWith("--") && !/^--(tw|wp--preset|swiper|bs-|radix)/.test(p)) { const v = root.getPropertyValue(p).trim(); if (/^(#|rgb|hsl|oklch|oklab|lab|lch|color\()/i.test(v) && CSS.supports("color", v)) { const c = rgba(v); if (c[3] > 0.95 && used.has(hex(c)) && !vars.some((x) => x[0] === p)) vars.push([p.slice(2), hex(c)]); } } }
  } catch {}
  // The second voice: another strong colour on the page, or one the site names for itself, that isn't the accent, the ink or the page.
  const apart = (c: string) => { const d = Math.abs(hueOf(c) - hueOf(accent)); return Math.min(d, 360 - d) > 25 && !near(rgba(c), bg) && !near(rgba(c), rgba(inks[0] ?? "#111")); };
  const second = colors.find(apart) ?? vars.filter(([n]) => !/text|ink|bg|background|line|border|muted/i.test(n)).map((v) => v[1]).filter((c) => hsl(rgba(c)).s > 0.3 && chroma(rgba(c)) > 30).find(apart) ?? (band && chroma(rgba(band)) > 30 && apart(band) ? band : vars.map((v) => v[1]).filter((c) => chroma(rgba(c)) > 30 && !near(rgba(c), rgba(accent)) && !near(rgba(c), bg)).sort((x, y) => chroma(rgba(y)) - chroma(rgba(x)))[0] ?? (inks[0] && chroma(rgba(inks[0])) > 30 ? inks[0] : undefined));
  const mark = findLogo(vis), on = mark && (behind(mark) ?? gradientBehind(mark));
  mark?.setAttribute("data-af-logo", "");
  return {
    name: site?.trim(), bg: hex(bg), ink: inks[0], muted: quiet.top()[0], line: lines.top()[0], accent, accent2: second, band, onBand, vars: vars.slice(0, 24),
    logo: mark ? { on: on ? hex(on) : hex(bg) } : null,
    onAccent: btn && hex(rgba(btn.s.backgroundColor)) === accent ? hex(rgba(btn.s.color)) : undefined,
    display: clean(hs ? first(hs.fontFamily) : display.top()[0]), body: clean(body.top()[0]), mono: clean(mono.top()[0]),
    radius: card[Math.floor(card.length / 2)] ?? Math.min(12, button), button: btn && button >= btn.r.height / 2 - 1 ? 999 : button,
    border: lines.top().length || vis.some((e) => e.matches("section,article,div,li") && parseFloat(cs(e).borderTopWidth) >= 2 && e.getBoundingClientRect().width > 180) ? (vis.filter((e) => parseFloat(cs(e).borderTopWidth) >= 2 && parseFloat(cs(e).borderLeftWidth) >= 2 && e.getBoundingClientRect().width > 180).length > 1 ? "bold" : "hairline") : "none", weight: hs ? Number(hs.fontWeight) || 700 : 700, tracking: hs && hs.letterSpacing !== "normal" ? parseFloat(hs.letterSpacing) / parseFloat(hs.fontSize) : 0, caps: hs?.textTransform === "uppercase",
  };
}
function gradientBehind(el: Element): C | null { for (let e: Element | null = el; e; e = parentOf(e)) { const g = gradient(cs(e)); if (g) return g; } return null; }
(globalThis as any).__af = { audit, brand, lost };
