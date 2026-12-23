/**
 * Runs inside a rendered page and measures it. Used by the proof, and to read a brand from a website.
 * It only reads: nothing on the page changes.
 */
export interface Finding { rule: string; level: "error" | "warn" | "note"; say: string; where?: string[]; count?: number }
export interface Audit { findings: Finding[]; bg: string; height: number; words: number; colors: { color: string; share: number; what: string }[]; fonts: string[]; outline: string[]; tells: string[] }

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
  const t = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  const cls = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
  return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : cls}${t ? ` "${t}"` : ""}`;
};
const styles = new Map<Element, CSSStyleDeclaration>();
const cs = (el: Element) => styles.get(el) ?? (styles.set(el, getComputedStyle(el)), styles.get(el)!);
const parentOf = (el: Element): Element | null => el.assignedSlot ?? el.parentElement ?? ((el.getRootNode() as ShadowRoot).host ?? null);

function* all(root: Document | ShadowRoot | Element = document.body): Generator<Element> {
  for (const el of root.querySelectorAll("*")) { yield el; if (el.shadowRoot) yield* all(el.shadowRoot); }
}
function shown(el: Element) {
  let o = 1;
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
/** What's painted under a label in the same drawing: the last filled shape before it that covers its middle. */
function underSvg(el: Element): C | null | undefined {
  const svg = (el as SVGElement).ownerSVGElement, r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  let hit: C | null | undefined;
  for (const q of svg?.querySelectorAll<SVGGraphicsElement>(SHAPES) ?? []) {
    if (!(q.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) || q.closest("defs,marker,clipPath,mask,pattern")) continue;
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
  for (let e: Element | null = el; e; e = parentOf(e)) {
    const s = cs(e);
    if (e instanceof SVGElement && !(e instanceof SVGSVGElement)) continue;
    if (s.backgroundImage !== "none" && s.backgroundClip !== "text" && !/^linear-gradient\((rgba?\([^)]*, 0\.0\d)/.test(s.backgroundImage)) return null;
    if (s.backdropFilter && s.backdropFilter !== "none") return null;
    const c = rgba(s.backgroundColor);
    if (c[3] > 0) layers.push(c);
    if (c[3] >= 0.99) break;
    if (s.position === "absolute" || s.position === "fixed") { // It may sit on something that isn't its parent.
      const r = el.getBoundingClientRect(), under = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const next = under.find((u) => !e!.contains(u) && !u.contains(e!) && u !== e);
      if (next && (next instanceof HTMLImageElement || next instanceof HTMLCanvasElement || next instanceof HTMLVideoElement || next instanceof SVGElement || cs(next).backgroundImage !== "none" || rgba(cs(next).backgroundColor)[3] > 0)) return null;
    }
  }
  return layers.reverse().reduce((a, b) => over(b, a), rgba(canvas()));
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
    for (const t of texts) {
      const r = document.createRange();
      r.selectNodeContents(t);
      for (const rect of r.getClientRects()) if (rect.width > 1 && rect.height > 1) out.push({ el, rect, size: parseFloat(cs(el).fontSize) });
      if (out.length > 4000) return out;
    }
  }
  return out;
}
const clipper = (el: Element) => { for (let e = parentOf(el); e && e !== document.documentElement; e = parentOf(e)) if (e !== document.body && /(auto|scroll|hidden|clip)/.test(cs(e).overflowX)) return e; return null; };
const group = <T,>(xs: T[], key: (x: T) => string) => { const m = new Map<string, T[]>(); for (const x of xs) (m.get(key(x)) ?? (m.set(key(x), []), m.get(key(x))!)).push(x); return m; };

export function audit(opts: { phone?: boolean } = {}): Audit {
  styles.clear();
  const f: Finding[] = [];
  const add = (rule: string, level: Finding["level"], say: string, els: Element[] = []) => { const w = [...new Set(els.map(name))]; f.push({ rule, level, say, where: w.slice(0, 5), count: w.length || undefined }); };
  const W = document.documentElement.clientWidth, H = innerHeight;
  const text = leaves();

  // Sideways scrolling.
  const wide = document.documentElement.scrollWidth;
  if (wide > W + 1 && !/(hidden|clip)/.test(cs(document.documentElement).overflowX + cs(document.body).overflowX)) {
    const out = [...all()].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > W + 1 && r.left < wide && !clipper(el) && shown(el); });
    const roots = out.filter((el) => !out.includes(parentOf(el)!));
    add("sideways", "error", `The page is ${wide - W}px wider than a ${W}px screen, so it scrolls sideways.`, roots.length ? roots : out.slice(0, 3));
  }

  // Readability.
  const pale: { el: Element; r: number }[] = [], tiny: Element[] = [];
  for (const el of new Set(text.map((t) => t.el))) {
    const s = cs(el), size = parseFloat(s.fontSize);
    const inSvg = el instanceof SVGElement;
    const scale = inSvg ? el.getBoundingClientRect().height / Math.max(1, (el as SVGGraphicsElement).getBBox?.().height || 1) : 1;
    // On a surface people zoom, the size on arrival isn't the size they read at.
    if (size * (zooms(el) ? 1 : Math.min(1, scale || 1)) < 11 && !el.closest("sup,sub,[aria-hidden=true],af-deck")) tiny.push(el);
    if ((el as HTMLButtonElement).disabled || el.closest("[aria-disabled=true],[aria-hidden=true],:disabled")) continue;
    if (s.webkitTextFillColor && rgba(s.webkitTextFillColor)[3] === 0) continue;
    const bg = behind(el);
    if (!bg) continue;
    const fg = over(rgba(inSvg ? (s.fill === "none" ? s.color : s.fill) : s.color), bg);
    const big = size >= 24 || (size >= 18.6 && Number(s.fontWeight) >= 700);
    const r = ratio(fg, bg);
    if (r < (big ? 3 : 4.5) - 0.05) pale.push({ el, r });
  }
  for (const [, g] of [...group(pale, (p) => `${cs(p.el).color}|${hex(behind(p.el)!)}`)].slice(0, 6)) {
    const p = g[0], bg = behind(p.el)!, s = cs(p.el);
    add("contrast", p.r < 3 ? "error" : "warn", `Text is hard to read: ${hex(over(rgba(p.el instanceof SVGElement ? s.fill : s.color), bg))} on ${hex(bg)} is ${p.r.toFixed(1)}:1, and ${parseFloat(s.fontSize) >= 24 ? "3" : "4.5"}:1 is needed.`, g.map((x) => x.el));
  }
  if (tiny.length) add("tiny", "warn", "Text is smaller than 11px.", tiny);

  // A board or canvas is a window onto something larger: what passes its edge, and its colours, are the person's own.
  const theirs = (e: Element) => /^AF-(BOARD|CANVAS)$/.test((e.getRootNode() as ShadowRoot).host?.tagName ?? "");
  // Text cut off by its own box.
  const cut = [...new Set(text.map((t) => t.el))].flatMap((el) => {
    if (theirs(el)) return [];
    for (let e: Element | null = el, i = 0; e && e !== document.body && i < 4; e = parentOf(e), i++) {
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
  const offside = text.filter((t) => t.rect.left < -4 && t.rect.right > 4 && !clipper(t.el)).map((t) => t.el);
  if (offside.length) add("cut-off", "error", "Text runs off the left edge of the screen.", offside);

  // Text on top of other text. Both have to be really visible at the same spot.
  const near = text.filter((t) => t.rect.top < H * 6 && t.rect.width > 6).sort((a, b) => a.rect.top - b.rect.top).slice(0, 900);
  const hits: Element[] = [];
  // A line's box is taller than its letters, so tightly set headlines don't count as touching.
  const ink = (t: Leaf) => { const m = (t.rect.top + t.rect.bottom) / 2, h = Math.min(t.rect.height, t.size * 0.86) / 2; return [m - h, m + h]; };
  const sx = scrollX, sy = scrollY;
  for (let i = 0; i < near.length && hits.length < 12; i++) for (let j = i + 1; j < near.length && near[j].rect.top < near[i].rect.bottom; j++) {
    const a = near[i], b = near[j];
    if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const x0 = Math.max(a.rect.left, b.rect.left), x1 = Math.min(a.rect.right, b.rect.right), [at, ab] = ink(a), [bt, bb] = ink(b), y0 = Math.max(at, bt), y1 = Math.min(ab, bb);
    if (x1 - x0 < 4 || y1 - y0 < Math.min(a.size, b.size) * 0.45) continue;
    if ((x1 - x0) * (y1 - y0) < 0.12 * Math.min(a.rect.width * a.rect.height, b.rect.width * b.rect.height)) continue;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (cy > 0 && cy < H && cx > 0 && cx < W) {
      const pile = document.elementsFromPoint(cx, cy), ia = pile.findIndex((e) => e === a.el || a.el.contains(e)), ib = pile.findIndex((e) => e === b.el || b.el.contains(e));
      if (ia >= 0 && ib >= 0 && pile.slice(Math.min(ia, ib), Math.max(ia, ib)).some((e) => rgba(cs(e).backgroundColor)[3] > 0.6)) continue;
    } else if (cs(a.el).position === "fixed" || cs(b.el).position === "fixed" || a.el.closest("header,nav,dialog,[role=dialog]") || b.el.closest("header,nav,dialog,[role=dialog]")) continue;
    hits.push(a.el, b.el);
  }
  scrollTo(sx, sy);
  if (hits.length) add("overlap", "error", "Pieces of text sit on top of each other.", hits);

  // Things that need a finger.
  if (opts.phone) {
    const small = [...document.querySelectorAll("a[href],button,input:not([type=hidden]),select,[role=button],[role=tab],[role=switch]")].filter((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !shown(el) || (r.width >= 28 && r.height >= 28) || (el.matches("[type=checkbox],[type=radio]") && r.width >= 22)) return false;
      const label = el.closest("label")?.getBoundingClientRect();
      if (label && label.height >= 28) return false;
      return !(el.tagName === "A" && cs(el).display === "inline"); // links in running text are fine
    });
    if (small.length) add("tap", "warn", "Controls are smaller than 28px, which is hard to tap.", small);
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
  for (const [n, g] of lost.slice(0, 3)) add("font", "warn", faces.has(n) ? `The font ${n} failed to load, so a fallback shows.` : `The page asks for the font ${n} but never loads it. Most people will see a fallback.`, g.slice(0, 3).map((t) => t.el));

  // How full is the first screen?
  const seen = text.filter((t) => t.rect.top < H && t.rect.bottom > 0).length, media = [...document.querySelectorAll("img,svg,canvas,video,iframe")].filter((e) => { const r = e.getBoundingClientRect(); return r.top < H && r.width * r.height > 4000 && shown(e); }).length;
  if (!seen && !media) add("blank", "error", "The first screen is empty.");
  else if (seen < 3 && !media && !document.querySelector("af-deck") && document.documentElement.scrollHeight <= H + 2) add("blank", "note", "Almost nothing shows on the first screen.");

  // What colours is it made of?
  const area = new Map<string, { a: number; what: string }>();
  const put = (c: C, a: number, what: string) => { if (c[3] < 0.5 || a <= 0) return; const k = hex(c), cur = area.get(k); if (cur) cur.a += a; else area.set(k, { a, what }); };
  let budget = 3000;
  for (const el of all()) {
    if (budget-- < 0) break;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || !shown(el) || theirs(el)) continue;
    const s = cs(el);
    if (el instanceof SVGElement) { if (!(el instanceof SVGSVGElement) && s.fill !== "none" && !/^url/.test(s.fill)) put(rgba(s.fill), r.width * r.height * 0.5, name(el)); }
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
    tells: tells(text),
  };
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
export function brand() {
  styles.clear();
  const W = innerWidth;
  const vis = [...all()].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.top < 6000 && shown(e); }).slice(0, 5000);
  const bg = behind(document.body) ?? [255, 255, 255, 1];
  const tally = <K,>() => { const m = new Map<K, number>(); return { add: (k: K, n: number) => m.set(k, (m.get(k) ?? 0) + n), top: () => [...m].sort((a, b) => b[1] - a[1]).map((x) => x[0]) }; };
  const ink = tally<string>(), quiet = tally<string>(), vivid = tally<string>(), lines = tally<string>(), body = tally<string>(), mono = tally<string>(), display = tally<string>();
  const chroma = (c: C) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
  for (const e of vis) {
    const s = cs(e), r = e.getBoundingClientRect(), words = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue!.trim()).join(" ").length;
    const c = rgba(s.color), b = rgba(s.backgroundColor);
    if (words > 3) {
      const size = parseFloat(s.fontSize), f = first(s.fontFamily);
      if (chroma(c) < 60 && c[3] > 0.5) (ratio(c, bg) > 8 ? ink : quiet).add(hex(over(c, bg)), words);
      if (/mono|code/i.test(f)) mono.add(f, words); else (size >= 26 || /^H[12]$/.test(e.tagName) ? display : body).add(f, words * (size >= 26 ? size : 1));
      if (chroma(c) > 80 && e.closest("a,button")) vivid.add(hex(c), words * 6);
    }
    if (b[3] > 0.8 && chroma(b) > 60) vivid.add(hex(b), Math.min(20000, r.width * r.height) * (e.matches("a,button,[class*=btn],[class*=button]") ? 6 : r.width > W * 0.9 ? 0.6 : 1));
    if (parseFloat(s.borderBottomWidth) > 0 && s.borderBottomStyle === "solid" && r.width > 80) { const l = rgba(s.borderBottomColor); if (l[3] > 0.04) lines.add(hex(over(l, bg)), 1); }
  }
  const btn = vis.filter((e) => e.matches("a,button,input[type=submit],[role=button]")).map((e) => ({ e, s: cs(e), r: e.getBoundingClientRect() }))
    .filter(({ s, r }) => rgba(s.backgroundColor)[3] > 0.8 && ratio(rgba(s.backgroundColor), bg) > 1.6 && r.height > 26 && r.height < 90 && r.width < 420)
    .sort((a, b) => chroma(rgba(b.s.backgroundColor)) - chroma(rgba(a.s.backgroundColor)))[0];
  const h = vis.filter((e) => /^H[12]$/.test(e.tagName)).sort((a, b) => parseFloat(cs(b).fontSize) - parseFloat(cs(a).fontSize))[0], hs = h ? cs(h) : null;
  const colors = vivid.top();
  const accent = colors[0] ?? (btn ? hex(rgba(btn.s.backgroundColor)) : ink.top()[0]);
  const hueOf = (x: string) => hsl(rgba(x)).h;
  const second = colors.find((c) => { const d = Math.abs(hueOf(c) - hueOf(accent)); return Math.min(d, 360 - d) > 35; });
  const card = vis.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 180 && r.width < W * 0.8 && r.height > 120 && !e.matches("img,video") && parseFloat(cs(e).borderTopLeftRadius) >= 0 && (rgba(cs(e).backgroundColor)[3] > 0.5 || parseFloat(cs(e).borderTopWidth) > 0); }).map((e) => parseFloat(cs(e).borderTopLeftRadius)).sort((a, b) => a - b);
  const site = document.querySelector<HTMLMetaElement>('meta[property="og:site_name"]')?.content || document.title.split(/\s[|·–—-]\s/).sort((a, b) => a.length - b.length)[0];
  const clean = (x?: string) => (x && !SYSTEM.test(x) ? x.replace(/^__|_[0-9a-f]{6}$|_Fallback.*$/g, "").replace(/_/g, " ").trim() : null);
  const button = btn ? parseFloat(btn.s.borderTopLeftRadius) : 8;
  return {
    name: site?.trim(), bg: hex(bg), ink: ink.top()[0], muted: quiet.top()[0], line: lines.top()[0], accent, accent2: second,
    onAccent: btn && hex(rgba(btn.s.backgroundColor)) === accent ? hex(rgba(btn.s.color)) : undefined,
    display: clean(hs ? first(hs.fontFamily) : display.top()[0]), body: clean(body.top()[0]), mono: clean(mono.top()[0]),
    radius: card[Math.floor(card.length / 2)] ?? Math.min(12, button), button: btn && button >= btn.r.height / 2 - 1 ? 999 : button,
    border: lines.top().length ? "hairline" : "none", weight: hs ? Number(hs.fontWeight) || 700 : 700, tracking: hs && hs.letterSpacing !== "normal" ? parseFloat(hs.letterSpacing) / parseFloat(hs.fontSize) : 0, caps: hs?.textTransform === "uppercase",
  };
}
(globalThis as any).__af = { audit, brand };
