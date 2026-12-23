import { af, calm, clamp, css, define, h, later, lum, parsed, rgb, s } from "./_base.ts";
import { flow, port, route, sides, tile, type Rect, type Side, label } from "./_layout.ts";
import { shared, type Item } from "./_shared.ts";
import { glyph, Surface, typing } from "./_surface.ts";

/**
 * <af-board>: notes, cards, shapes, arrows and drawings on an endless surface, moved together live.
 * Starting items are JSON. Anything without a position is laid out: things joined by arrows become a
 * flow, things inside a frame fill it, frames stand side by side.
 */
type Kind = "note" | "card" | "text" | "title" | "box" | "round" | "circle" | "diamond" | "store" | "frame" | "arrow" | "pen" | "image";
interface Thing extends Item { type: Kind; x: number; y: number; w: number; h: number; text?: string; color?: number | string; look?: "solid" | "soft" | "line"; size?: number; tag?: string; inside?: boolean; from?: string; to?: string; via?: number[]; bend?: [Side, Side]; key?: string; dash?: boolean; both?: boolean; line?: "elbow" | "curve" | "straight"; pts?: number[]; z?: number; src?: string; votes?: Record<string, number> }
const KINDS: Kind[] = ["note", "card", "text", "title", "box", "round", "circle", "diamond", "store", "frame", "arrow", "pen", "image"];
const ALSO: Record<string, Kind> = { sticky: "note", stickynote: "note", postit: "note", shape: "box", rect: "box", rectangle: "box", square: "box", process: "box", step: "box", node: "box", task: "card", item: "card", pill: "round", oval: "round", ellipse: "round", start: "round", end: "round", terminator: "round", decision: "diamond", rhombus: "diamond", condition: "diamond", db: "store", database: "store", cylinder: "store", heading: "title", header: "title", label: "text", section: "frame", group: "frame", column: "frame", lane: "frame", connector: "arrow", line: "arrow", edge: "arrow", link: "arrow", picture: "image", img: "image" };
const FIELDS = new Set("id type x y w h text color look size tag in from to dash both line via key pts z src flow cols votes inside".split(" "));
const NAMED: Record<string, string> = { yellow: "#f3c614", orange: "#f2863a", red: "#e5564b", coral: "#f0745c", pink: "#ea78a8", purple: "#8f6ce6", violet: "#8f6ce6", blue: "#4a90ea", teal: "#1fae9e", green: "#45b35c", lime: "#a5c927", brown: "#a5744a", grey: "#9aa0a8", gray: "#9aa0a8", white: "#ffffff", black: "#1c1b19", ink: "var(--ink)", accent: "var(--accent)" };
const TOOLS = [["pick", "Select (V)", "M5 3l6.5 16 2.3-6.2L20 10.500z"], ["note", "Note (N)", "M5 4h14v10l-5 5H5zM14 19v-5h5"], ["text", "Text (T)", "M5 6V4h14v2M12 4v16M9 20h6"], ["box", "Shape (R)", "M4 6h16v12H4z"], ["arrow", "Arrow (A)", "M5 19L19 5M10 5h9v9"], ["pen", "Draw (P)", "M4 20c3-8 5-12 8-12s0 8 3 8 3-4 5-6"], ["frame", "Frame (F)", "M7 3v18M17 3v18M3 7h18M3 17h18"]] as const;
const SHAPES = /^(box|round|circle|diamond|store)$/;
const uid = () => af._.newId(10);
const say = (m: string) => console.error(`af-board: ${m}`);

/** A colour as written: 0 to 7 from the page's own palette, a plain name, or any CSS colour. */
const paint = (c: number | string | undefined) => (c === undefined || c === null ? "" : typeof c === "number" || /^\d$/.test(c) ? `var(--c${(Number(c) % 8) + 1})` : (NAMED[c.toLowerCase()] ?? (CSS.supports("color", c) ? c : "")));
const lines = (t?: string) => (t ?? "").split("\n");
/** Short notes are written large and long ones small, the way people do with a pen. */
const hand = (t: string) => { const n = t.length + (lines(t).length - 1) * 14, long = Math.max(0, ...t.split(/\s+/).map((w) => w.length)); return Math.min(n <= 18 ? 28 : n <= 42 ? 23 : n <= 90 ? 19 : n <= 150 ? 16.5 : 15, Math.max(15, Math.floor(158 / Math.max(1, long) / 0.56))); };
/** Room for its words, judged by their number so everyone's copy comes out the same. */
function room(t: Partial<Thing>): { w: number; h: number } {
  const [first = "", ...more] = lines(t.text), wrap = (s: string, px: number, w: number) => Math.max(1, Math.ceil((s.length * px * 0.53) / w)), detail = (w: number, px = 15) => more.reduce((n, l) => n + wrap(l, px, w) * px * 1.4, 0);
  switch (t.type) {
    case "note": { const px = t.size ?? hand(t.text ?? ""), tall = lines(t.text).reduce((n, l) => n + wrap(l, px, 156), 0) * px * 1.28 + 58; return { w: 190, h: Math.round(Math.max(190, tall)) }; }
    case "card": return { w: 264, h: Math.round(38 + wrap(first, 18, 224) * 24 + (more.length ? 6 + detail(224) : 0) + (t.tag ? 38 : 0)) };
    case "box": case "round": case "store": { const w = clamp(Math.max(first.length * 10.2, ...more.map((l) => Math.min(l.length, 26) * 8)) + 56, 156, 256); return { w: Math.round(w), h: Math.round((t.type === "store" ? 56 : 40) + wrap(first, 18, w - 44) * 23 + (more.length ? 4 + detail(w - 44) : 0)) }; }
    case "circle": { const d = clamp(first.length * 8 + 70, 110, 200); return { w: d, h: d }; }
    case "diamond": { const w = clamp((t.text ?? "").length * 5.6 + 124, 180, 290); return { w: Math.round(w), h: Math.round(w * 0.6) }; }
    case "title": { const px = t.size ?? 56, w = Math.min(1500, Math.max(...lines(t.text).map((l) => l.length)) * px * 0.56 + 20); return { w: Math.round(w), h: Math.round(lines(t.text).length * px * 1.08) }; }
    case "text": { const px = t.size ?? 20, w = Math.min(Math.max(600, px * 34), Math.max(...lines(t.text).map((l) => l.length)) * px * 0.56 + 12); return { w: Math.round(Math.max(120, w)), h: Math.round(lines(t.text).reduce((n, l) => n + wrap(l, px, w), 0) * px * 1.4) }; }
    case "frame": return { w: 640, h: 440 };
    case "image": return { w: 320, h: 220 };
    case "arrow": return { w: 160, h: 0 };
    default: return { w: 190, h: 100 };
  }
}
/** Room for a frame's name and the line under it, which wrap when the frame is narrow. */
const crown = (t: Partial<Thing>, w = 0) => { const [a, ...more] = lines(t.text), fold = (l: string, px: number) => (w > 90 ? Math.ceil((l.length * px) / (w - 52)) : 1); return !t.text ? 28 : (more.length ? 106 : 80) + (fold(a, 14) - 1) * 32 + (more.reduce((n, l) => n + fold(l, 9.4), 0) - (more.length ? 1 : 0)) * 25; };

/** Reads what the page wrote, forgivingly, and says plainly what it couldn't use. */
function read(src: string, el: HTMLElement): Thing[] {
  let got: any;
  try { got = JSON.parse(src); } catch (e) { say(`the starting items aren't valid JSON: ${(e as Error).message}`); return []; }
  const list: any[] = Array.isArray(got) ? got : [...(got.items ?? []), ...(got.frames ?? []).map((f: any) => ({ type: "frame", ...f }))], out: (Thing & { in?: string; flow?: string; cols?: number })[] = [], sized = new Set<string>(), put = new Set<string>();
  for (const [i, x] of list.entries()) {
    if (!x || typeof x !== "object") { say(`item ${i + 1} isn't an object.`); continue; }
    const { label, title, name, content, colour, parent, frame, kind, points, ...t } = x;
    t.text ??= label ?? title ?? name ?? content; t.color ??= colour; t.in ??= parent ?? frame; t.type ??= kind ?? (t.from || t.to ? "arrow" : t.src ? "image" : "note");
    const k = String(t.type).toLowerCase().replace(/[^a-z]/g, "");
    t.type = (KINDS as string[]).includes(k) ? k : ALSO[k];
    if (!t.type) { say(`item ${i + 1} has the type "${x.type}", which isn't one. Use ${KINDS.join(", ")}.`); t.type = "box"; }
    if (t.color !== undefined && !paint(t.color)) { say(`item ${i + 1} has the colour "${t.color}". Use 0 to 7, a name such as ${Object.keys(NAMED).slice(0, 8).join(", ")}, or a CSS colour.`); delete t.color; }
    const odd = Object.keys(t).filter((f) => !FIELDS.has(f)); if (odd.length) say(`item ${i + 1} (${t.type}) has ${odd.join(", ")}, which the board doesn't use. Fields: ${[...FIELDS].slice(0, 17).join(", ")}.`);
    t.id = String(t.id ?? `s${i}`); if (t.in !== undefined) t.in = String(t.in);
    if (out.some((o) => o.id === t.id)) { say(`two items have the id "${t.id}".`); t.id = `${t.id}~${i}`; }
    if (Number.isFinite(t.x) && Number.isFinite(t.y)) put.add(t.id);
    if (Number.isFinite(t.w) && Number.isFinite(t.h)) sized.add(t.id);
    const need = room(t);
    out.push({ z: i, x: 0, y: 0, ...need, ...t, ...(Number.isFinite(t.w) ? {} : { w: need.w }), ...(Number.isFinite(t.h) ? {} : { h: need.h }) });
  }
  const find = (ref: unknown, what: string) => { const r = String(ref ?? "").trim(), hit = out.find((o) => o.id === r) ?? out.find((o) => o.type !== "arrow" && lines(o.text)[0].trim().toLowerCase() === r.toLowerCase()); if (!hit) say(`${what} points at "${r}", and nothing has that id.`); return hit?.id; };
  for (const [i, a] of (Array.isArray(got) ? [] : [...(got.arrows ?? []), ...(got.links ?? [])]).entries()) {
    const m = typeof a === "string" ? a.match(/^\s*(.+?)\s*(<?)(-{1,3})>\s*(.+?)\s*(?::\s+(.*))?$/) : null, o: any = m ? { from: m[1], to: m[4], text: m[5], dash: m[3].length > 1 || undefined, both: !!m[2] || undefined } : Array.isArray(a) ? { from: a[0], to: a[1], text: a[2] } : typeof a === "object" && a ? { ...a, text: a.text ?? a.label } : null;
    if (!o) { say(`arrow ${i + 1}, ${JSON.stringify(a)}, isn't written as "from -> to: words".`); continue; }
    out.push({ ...o, id: o.id ?? `a${i}`, type: "arrow", x: 0, y: 0, w: 0, h: 0, z: 500 + i });
  }
  for (const t of out) if (t.type === "arrow") { for (const k of ["from", "to"] as const) if (t[k] !== undefined) t[k] = find(t[k], `an arrow`); } else if (t.in) { const f = find(t.in, `"${lines(t.text)[0]}"`); if (f && out.find((o) => o.id === f)!.type === "frame") t.in = f; else { if (f) say(`"${t.in}" isn't a frame, so nothing can be in it.`); delete t.in; } }

  // ---- Places for whatever came without one.
  const way = (f?: { flow?: string }) => String(f?.flow ?? el.getAttribute("flow") ?? (Array.isArray(got) ? "" : got.flow) ?? "").toLowerCase(), arrows = out.filter((t) => t.type === "arrow" && t.from && t.to);
  const home = (id: string, inside: string | undefined): string | undefined => { let t = out.find((o) => o.id === id); while (t && t.in !== inside) t = out.find((o) => o.id === t!.in); return t?.id; };
  const shiftBy = (t: Thing, dx: number, dy: number) => { t.x += dx; t.y += dy; for (const k of out) if ((k as any).in === t.id) shiftBy(k, dx, dy); };
  const lay = (inside?: string) => {
    const kids = out.filter((t) => t.in === inside && t.type !== "arrow" && t.type !== "pen"), free = kids.filter((t) => !put.has(t.id));
    for (const f of kids) if (f.type === "frame") fill(f);
    if (!free.length) return kids;
    const heads = inside ? [] : free.filter((t) => t.type === "title" || t.type === "text"), body = free.filter((t) => !heads.includes(t));
    const joins = arrows.map((a) => ({ a, from: home(a.from!, inside), to: home(a.to!, inside) })).filter((e) => e.from && e.to && e.from !== e.to && body.some((b) => b.id === e.from) && body.some((b) => b.id === e.to)).map((e) => ({ ...e, from: e.from!, to: e.to! } as { a: Thing; from: string; to: string; via?: number[]; bend?: [Side, Side] }));
    const f = inside ? out.find((o) => o.id === inside) : undefined, frames = body.filter((t) => t.type === "frame");
    const was = body.map((t) => ({ t, x: t.x, y: t.y }));
    if (joins.length) {
      const even = (id: string) => { const t = body.find((b) => b.id === id)!; return SHAPES.test(t.type) && !/circle|diamond/.test(t.type) && !sized.has(id); }, wide = new Map(body.map((t) => [t.id, t.w]));
      for (const j of joins as (typeof joins[number] & { pad?: number })[]) j.pad = j.a.text ? Math.min(180, j.a.text.length * 7.6 + 22) : 0;
      const go = (down: boolean, fold = false) => { for (const t of body) t.w = wide.get(t.id)!; for (const j of joins) { delete j.via; delete j.bend; } return flow(body, joins, { down, fold, even, gap: frames.length ? 64 : 36 }); };
      // Left to right reads best. A long one goes down instead when that shows it larger.
      const said = way(f), scale = (b: Rect) => Math.min(1200 / b.w, 560 / b.h);
      // A few columns with an arrow or two between them stand in a row as written, unless following the arrows shows them larger.
      const abreast = () => { if (inside || said || !frames.length || frames.length !== body.length || frames.length > 4 || joins.length > frames.length) return 0; const at = (id: string) => frames.findIndex((t) => t.id === id); return joins.every((j) => at(j.from) < at(j.to)) ? scale({ x: 0, y: 0, w: frames.reduce((n, t) => n + t.w + 76, -76), h: Math.max(...frames.map((t) => t.h)) }) : 0; }, row = abreast();
      if (row && row > scale(go(false)) * 1.02) {
        for (const j of joins) { delete j.via; delete j.bend; }
        const top = Math.max(...frames.map((t) => t.h)); let x = 0; for (const t of frames) { t.w = wide.get(t.id)!; if (!sized.has(t.id)) t.h = top; t.x = x; t.y = 0; x += t.w + 76; }
      }
      else if (/^(down|vertical|tb|td)$/.test(said)) go(true);
      else {
        const a = scale(go(false));
        if (!/^(right|horizontal|lr)$/.test(said) && !inside && a < 0.8) { const b = frames.length ? 0 : scale(go(false, true)), c = scale(go(true)); if (b > a * 1.15 && b >= c * 0.9) go(false, true); else if (c < a * 1.15) go(false); }
      }
      for (const j of joins) if (j.via && j.a.from === j.from && j.a.to === j.to) { j.a.via = j.via; if (j.bend) j.a.bend = j.bend; }
    } else {
      if (frames.length) { const top = Math.max(...frames.map((t) => t.h)); for (const t of frames) if (!sized.has(t.id)) t.h = top; }
      const each = Number(f?.cols ?? (inside ? 0 : el.getAttribute("cols") ?? 0)) || (frames.length ? (frames.length <= 4 ? frames.length : Math.ceil(frames.length / 2)) : body.every((t) => t.type === "card") ? 1 : inside && body.length <= 2 ? 1 : inside ? 2 : undefined);
      tile(body, { cols: each, gap: frames.length ? 40 : 18 });
    }
    // Moving a frame takes along what was already placed inside it.
    for (const { t, x, y } of was) if (t.type === "frame") for (const k of out) if (k.in === t.id) shiftBy(k, t.x - x, t.y - y);
    const fixed = kids.filter((t) => put.has(t.id)), y0 = fixed.length ? Math.max(...fixed.map((t) => t.y + t.h)) + 80 : 0, x0 = fixed.length ? Math.min(...fixed.map((t) => t.x)) : 0;
    let y = y0;
    for (const t of heads) { t.x = x0; t.y = y; y += t.h + (t.type === "title" ? 14 : 20); }
    const dy = heads.length ? y + 36 : y0;
    for (const t of body) shiftBy(t, x0, dy);
    for (const j of joins) if (j.a.via) { j.a.via = j.a.via.map((v, i) => v + (i % 2 ? dy : x0)); }
    return kids;
  };
  const fill = (f: Thing & { in?: string }) => {
    const kids = lay(f.id), pad = 26;
    if (!kids.length) { if (!sized.has(f.id)) { f.inside = true; f.w = 440; f.h = 320; } return; }
    if (kids.some((k) => put.has(k.id))) { if (!sized.has(f.id) && !put.has(f.id)) { const x0 = Math.min(...kids.map((k) => k.x)), y0 = Math.min(...kids.map((k) => k.y)); put.add(f.id); f.x = x0 - pad; f.y = y0 - pad; f.w = Math.max(...kids.map((k) => k.x + k.w)) - x0 + pad * 2; f.h = Math.max(...kids.map((k) => k.y + k.h)) - y0 + pad * 2; } return; }
    f.inside = true;
    const top = crown(f, sized.has(f.id) ? f.w : Math.max(240, Math.max(...kids.map((k) => k.x + k.w)) + pad * 2, lines(f.text)[0].length * 15 + pad * 2)), ids = new Set(kids.map((k) => k.id));
    for (const k of kids) shiftBy(k, f.x + pad, f.y + top);
    for (const a of arrows) if (a.via && ids.has(a.from!) && ids.has(a.to!)) a.via = a.via.map((v, i) => v + (i % 2 ? f.y + top : f.x + pad));
    if (!sized.has(f.id)) { f.w = Math.max(Math.max(...kids.map((k) => k.x + k.w)) - f.x + pad, 240, lines(f.text)[0].length * 15 + pad * 2); f.h = Math.max(...kids.map((k) => k.y + k.h)) - f.y + pad; }
  };
  lay();
  const by = new Map(out.map((t) => [t.id, t]));
  return out.map(({ in: _, flow: _f, cols: _c, ...t }) => { if (t.via) { const a = by.get(t.from!)!, b = by.get(t.to!)!; t.key = `${a.x},${a.y},${b.x},${b.y}`; } return t as Thing; });
}

class Board extends HTMLElement {
  private world!: HTMLElement;
  private lines!: SVGSVGElement;
  private surface!: Surface;
  private data!: ReturnType<typeof shared<Thing>>;
  private els = new Map<string, HTMLElement>();
  private labs = new Map<string, HTMLElement>();
  private sel = new Set<string>();
  private tool = "pick";
  private color: number | string = 0;
  private live = new Map<string, Partial<Thing>>();
  private marquee!: HTMLElement;
  private editing: string | null = null;
  private room: any;
  private placed = false;
  private stop = 0;
  private sunny = 0;

  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" });
    css(this as any, `
:host{display:block;position:fixed;inset:0;overflow:clip;background:var(--bg);color:var(--ink);font-family:var(--font-body);touch-action:none;outline:none;user-select:none;--dot:color-mix(in oklab,var(--ink) 17%,var(--bg));--paper:#fff;background-image:radial-gradient(var(--dot) 1px,transparent 1.3px);background-size:var(--g,24px) var(--g,24px);background-position:var(--gx,0) var(--gy,0)}
:host([dim]){--paper:#efece6;--wet:68%}.mast{position:absolute;transform:translateY(-100%);pointer-events:none;box-sizing:border-box;padding-bottom:calc(20px*var(--px))}.mast p{margin:0;color:var(--muted);font-size:calc(17px*var(--px));line-height:1.4}.mast p.title{color:var(--ink);font-size:calc(40px*var(--px));line-height:1;text-wrap:balance}.mast p+p{margin-top:calc(10px*var(--px))}.masted{visibility:hidden}
:host([inline]){position:relative;inset:auto;height:72vh;border:1px solid var(--line);border-radius:var(--radius)}
.world{position:absolute;left:0;top:0;transform-origin:0 0}.lines{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;z-index:1}.lines .hit{pointer-events:stroke;stroke:transparent;stroke-width:18;fill:none;cursor:pointer}
.t{position:absolute;box-sizing:border-box;display:flex;cursor:default}.w{position:relative;flex:1;min-width:0;outline:none;white-space:pre-wrap;overflow-wrap:break-word;line-height:1.3;text-wrap:pretty}.w small{display:block;font-size:15px;font-weight:450;line-height:1.4;opacity:.78;margin-top:3px}
.note{padding:17px 17px 12px;color:#1c1a17;flex-direction:column;border-radius:3px 3px 3px 26px/3px 3px 3px 10px;background:linear-gradient(178deg,rgba(255,255,255,.34),transparent 26%,rgba(0,0,0,.045)),color-mix(in oklab,var(--k) var(--wet,48%),var(--paper));box-shadow:0 1px 1px rgba(20,15,5,.12),0 14px 20px -14px rgba(20,15,5,.42),0 3px 7px -3px rgba(20,15,5,.18);font-weight:520}.note .w{line-height:1.26}
.foot{display:flex;align-items:center;gap:8px;min-height:26px;margin-top:8px;font-size:13px}.foot span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.7}.vote{all:unset;display:flex;align-items:center;gap:5px;padding:4px 9px;border-radius:99px;font:650 14px/1 var(--font-body);font-variant-numeric:tabular-nums;cursor:pointer;color:inherit;background:color-mix(in srgb,#1c1a17 9%,transparent)}.vote:hover{background:color-mix(in srgb,#1c1a17 17%,transparent)}.vote[aria-pressed=true]{background:#1c1a17;color:#fff}.vote:focus-visible{outline:2px solid #1c1a17;outline-offset:2px}.vote svg{width:13px;height:13px;stroke-width:2.6}
.card{padding:16px 20px;background:var(--lift);border-radius:min(var(--radius),14px);box-shadow:0 0 0 1px color-mix(in oklab,var(--ink) 9%,transparent),0 10px 18px -12px rgba(10,10,20,.4);flex-direction:column;gap:12px;font-size:18px}.card .w b{font-weight:660}.card .tag{align-self:flex-start;padding:4px 11px;border-radius:99px;font:600 13px/1.3 var(--font-body);background:color-mix(in oklab,var(--k,var(--ink)) 20%,var(--lift))}
.text{font-size:20px;line-height:1.4;color:var(--muted)}.text .w{line-height:1.4}.title{font-family:var(--font-display);font-weight:var(--display-weight);letter-spacing:var(--display-tracking);font-size:56px}.title .w{line-height:1.05;white-space:pre}
.s{align-items:center;justify-content:center;text-align:center;font-size:18px;font-weight:620;line-height:1.25}.s .w{flex:0 1 auto;max-width:calc(100% - 40px)}.diamond .w{max-width:66%;font-size:17px}.circle .w{max-width:76%}.store .w{padding-top:16px}.sh{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}.sh path{stroke-width:2;stroke-linejoin:round;vector-effect:non-scaling-stroke}
.frame{border-radius:min(calc(var(--radius) * 1.6),22px);background:color-mix(in oklab,var(--ink) 4.5%,var(--bg))}.frame[style*="--k"]{background:color-mix(in oklab,var(--k) 13%,var(--bg))}.frame .w{position:absolute;left:2px;bottom:calc(100% + 9px);font:var(--display-weight) 27px/1.1 var(--font-display);letter-spacing:var(--display-tracking);white-space:nowrap}.frame.inside .w{left:26px;top:25px;bottom:auto;right:20px;white-space:pre-wrap}.frame .w small{font:450 16px/1.35 var(--font-body);letter-spacing:0;color:color-mix(in oklab,var(--ink) 80%,var(--bg));opacity:1;margin-top:6px}
.image img{width:100%;height:100%;object-fit:cover;border-radius:min(var(--radius),12px);pointer-events:none}
.lab{position:absolute;transform:translate(-50%,-50%);width:max-content;max-width:180px;box-sizing:border-box;padding:4px 11px;border-radius:99px;background:var(--bg);box-shadow:0 0 0 1px var(--line);font:600 14px/1.25 var(--font-body);text-align:center;z-index:3;outline:none;cursor:default}
.t.on::after{content:"";position:absolute;inset:-6px;border:2px solid var(--accent-ink);border-radius:min(calc(var(--radius) + 6px),16px);pointer-events:none}.grip{position:absolute;right:-13px;bottom:-13px;width:14px;height:14px;border-radius:50%;background:var(--bg);border:2px solid var(--accent-ink);cursor:nwse-resize;display:none;z-index:2}.t.on .grip{display:block}
.mq{position:absolute;border:1.5px solid var(--accent);border-radius:6px;background:color-mix(in oklab,var(--accent) 10%,transparent);display:none;z-index:9999}
.who{position:absolute;pointer-events:none;transition:transform .08s linear;z-index:10000}.who svg{display:block;fill:var(--k);stroke:#fff;stroke-width:1.5}.who b{position:absolute;left:14px;top:15px;padding:2px 8px;border-radius:9px;background:var(--k);color:#fff;font:600 12px/1.4 system-ui;white-space:nowrap}
.bar{position:absolute;display:flex;align-items:center;gap:2px;padding:5px;border-radius:15px;background:var(--lift);color:var(--ink);box-shadow:0 0 0 1px var(--line),0 12px 30px -10px rgba(10,10,20,.35);z-index:30;box-sizing:border-box}
.bar button{all:unset;box-sizing:border-box;flex:none;display:grid;place-items:center;min-width:40px;height:40px;border-radius:10px;cursor:pointer;font:600 14px/1 var(--font-body);font-variant-numeric:tabular-nums}.bar button:hover{background:color-mix(in oklab,var(--ink) 9%,transparent)}.bar button[aria-pressed=true]{background:var(--ink);color:var(--bg)}.bar button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}.bar button:disabled{opacity:.35;cursor:default;background:none}
.bar hr{flex:none;width:1px;height:24px;border:0;margin:0 5px;background:var(--line)}.bar .c{min-width:28px;width:28px;height:28px;border-radius:50%;margin:0 2px;border:3px solid var(--lift);background:var(--k);box-shadow:0 0 0 1px var(--line)}.bar .c:hover{background:var(--k);box-shadow:0 0 0 2px var(--ink)}.bar .c[aria-pressed=true]{background:var(--k);box-shadow:0 0 0 2px var(--ink)}
.tools{left:50%;bottom:18px;transform:translateX(-50%);max-width:calc(100% - 20px);overflow-x:auto;scrollbar-width:none}.zoom{right:16px;top:14px}.zoom button{min-width:34px;height:34px}.zoom .p{padding:0 6px}.nav{left:16px;top:14px;max-width:calc(100% - 170px)}.nav button{min-width:34px;height:34px}.nav b{padding:0 10px;font:650 15px/34px var(--font-body);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ctx{transform:translate(-50%,-100%)}
.ro{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);padding:9px 15px;border-radius:10px;background:var(--surface);box-shadow:0 0 0 1px var(--line);color:var(--muted);font-size:14px;max-width:calc(100% - 40px);box-sizing:border-box;text-align:center;z-index:30}
@media(max-width:600px){:host::before{content:"";position:absolute;inset:0 0 auto;height:92px;background:linear-gradient(var(--bg) 66%,transparent);z-index:20;pointer-events:none}.zoom .z{display:none}.bar button{min-width:40px;height:44px}.bar hr{margin:0 2px}.nav button,.zoom button{min-width:38px;height:38px}.bar .c{min-width:32px;width:32px;height:32px}}
@media print{.bar,.ro{display:none}}`);
    this.world = h("div", { class: "world" });
    this.lines = s("svg", { class: "lines" }) as SVGSVGElement;
    this.lines.append(s("g"));
    this.marquee = h("div", { class: "mq" });
    this.world.append(this.lines, this.marquee);
    this.shadowRoot!.append(this.world);
    this.tabIndex = 0;
    this.surface = new Surface(this, this.world, () => { const k = this.surface.k, g = 24 * k * (k < 0.3 ? 4 : k < 0.6 ? 2 : 1); this.style.setProperty("--g", `${g}px`); this.style.setProperty("--gx", `${this.surface.x}px`); this.style.setProperty("--gy", `${this.surface.y}px`); const z = this.shadowRoot!.querySelector(".zoom .p"); if (z) z.textContent = `${Math.round(k * 100)}%`; this.context(); }, (e) => e.pointerType === "touch" && this.tool === "pick" && !this.hit(e));
    this.shadowRoot!.append(h("div", { class: "bar zoom" }, h("button", { class: "z", "aria-label": "Zoom out", onclick: () => this.surface.zoom(this.surface.k / 1.25) }, "−"), h("button", { class: "p", title: "Show everything (1)", onclick: () => { this.whole = true; this.fit(); } }, "100%"), h("button", { class: "z", "aria-label": "Zoom in", onclick: () => this.surface.zoom(this.surface.k * 1.25) }, "+")));
    const start = () => {
      const src = this.querySelector("script")?.textContent ?? this.textContent ?? "", seed = src.trim() ? read(src, this) : [];
      this.replaceChildren();
      this.light();
      af?.onTheme?.(() => { this.light(); this.draw(); });
      this.data = shared<Thing>(this.getAttribute("collection") ?? "board", () => seed, () => this.draw());
      if (seed.length) { for (const t of seed) this.data.items.set(t.id, t); this.draw(); }
      this.bar();
      af.ready.then(() => { this.bar(); this.meet(); });
      new ResizeObserver(() => { if (!this.touched) this.fit(); }).observe(this);
      document.fonts?.ready.then(() => this.draw());
      af.keep(() => [this.surface.x, this.surface.y, this.surface.k], ([x, y, k]: number[]) => { this.placed = this.touched = true; Object.assign(this.surface, { x, y, k }); this.surface.apply(); });
    };
    parsed(start);
    for (const e of ["wheel", "pointerdown"]) this.addEventListener(e, () => (this.touched = true), { passive: true });
    this.addEventListener("pointerdown", (e) => this.down(e));
    this.addEventListener("dblclick", (e) => { const t = this.hit(e); if (t && this.can) this.edit(t); else if (this.can && !t && !this.chrome(e)) { const p = this.surface.at(e); this.make({ type: "note", x: p.x - 95, y: p.y - 95, w: 190, h: 190 }, true); } });
    addEventListener("keydown", (e) => this.key(e));
    addEventListener("paste", (e) => { if (typing(e)) return; const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/")); if (f && this.can) this.picture(f); });
    this.addEventListener("dragover", (e) => e.preventDefault());
    this.addEventListener("drop", (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files ?? [])].find((x) => x.type.startsWith("image/")); if (f && this.can) this.picture(f, this.surface.at(e)); });
  }
  private touched = false;
  private get can() { return !!this.data?.canWrite; }
  private chrome(e: Event) { return (e.composedPath() as Element[]).some((x) => x.matches?.(".bar,.vote")); }
  private hit(e: Event) { return (e.composedPath().find((n) => (n as HTMLElement).dataset?.id) as HTMLElement | undefined)?.dataset.id ?? null; }
  private get(id: string): Thing | undefined { const t = this.data.items.get(id); return t && { ...t, ...this.live.get(id) }; }
  /** Notes start in the sunniest colour the palette has, and paper is less glaring in the dark. */
  private light() {
    const bg = lum(rgb("var(--bg)", this));
    this.toggleAttribute("dim", bg < 0.2);
    // Cards and tools sit above the board, so they take whichever ground is the lighter one.
    this.style.setProperty("--lift", lum(rgb("var(--surface)", this)) > bg ? "var(--surface)" : "var(--bg)");
    let best = -1;
    for (let i = 0; i < 6; i++) { const [r, g, b] = rgb(`var(--c${i + 1})`, this), v = Math.max(r, g, b), c = v ? (v - Math.min(r, g, b)) / v : 0, warm = r > b && g > b ? Math.min(r, g) / 255 : 0, score = c * 0.4 + warm; if (score > best + 0.05) { best = score; this.sunny = i; } }
  }
  private ink(color: string) { return lum(rgb(color, this)) > 0.32 ? "#17150f" : "#fff"; }

  private bar() {
    this.shadowRoot!.querySelectorAll(".tools,.ro,.nav").forEach((e) => e.remove());
    const stops = this.stops(), label = this.getAttribute("label") ?? "";
    if (stops.length > 1 || label) this.shadowRoot!.append(h("div", { class: "bar nav" }, label && h("b", { class: "l" }, label), stops.length > 1 && h("button", { "aria-label": "Previous frame", title: "Previous frame ([)", onclick: () => this.go(-1) }, glyph("M15 6l-6 6 6 6")), stops.length > 1 && h("button", { "aria-label": "Next frame", title: "Next frame (])", onclick: () => this.go(1) }, glyph("M9 6l6 6-6 6"))));
    if (!this.can) { if (af.me && !this.hasAttribute("quiet")) this.shadowRoot!.append(h("div", { class: "ro" }, "You can look around. Ask the owner if you'd like to add things.")); return; }
    const b = (id: string, label: string, icon: Element, fn: () => void, on = false) => h("button", { id, title: label, "aria-label": label, "aria-pressed": String(on), onclick: fn }, icon);
    this.shadowRoot!.append(h("div", { class: "bar tools", role: "toolbar", "aria-label": "Board" }, ...TOOLS.map(([id, label, d]) => b(id, label, glyph(d), () => this.use(id), this.tool === id)), h("hr"), b("undo", "Undo (Ctrl+Z)", glyph("M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10"), () => this.data.undo())));
    const u = this.shadowRoot!.getElementById("undo") as HTMLButtonElement; u.removeAttribute("aria-pressed"); u.disabled = !this.data.canUndo;
  }
  private use(t: string) { this.tool = t; this.style.cursor = t === "pick" ? "" : "crosshair"; if (t !== "pick") this.sel.clear(); this.bar(); this.draw(); }
  /** What can be done to the things picked: colour, size, copy, remove. It floats just above them. */
  private context() {
    const root = this.shadowRoot!, was = root.querySelector<HTMLElement>(".ctx"), on = [...this.sel].flatMap((id) => this.get(id) ?? []);
    if (!on.length || !this.can || this.live.size || this.tool !== "pick") return was?.remove();
    const boxes = on.map((t) => this.bounds(t)), x0 = Math.min(...boxes.map((b) => b.x)), x1 = Math.max(...boxes.map((b) => b.x + b.w)), y0 = Math.min(...boxes.map((b) => b.y)), y1 = Math.max(...boxes.map((b) => b.y + b.h)), k = this.surface.k, sig = on.map((t) => `${t.id}${t.color}${t.size}`).join();
    let bar = was;
    if (!bar || bar.dataset.sig !== sig) {
      const act = (label: string, icon: Node | string, fn: () => void, x: object = {}) => h("button", { title: label, "aria-label": label, onclick: fn, ...x }, icon), words = on.filter((t) => /^(note|text|title)$/.test(t.type));
      const grow = (by: number) => this.data.run(words.map((t) => ({ id: t.id, set: { size: clamp(Math.round((t.size ?? (t.type === "note" ? hand(t.text ?? "") : t.type === "title" ? 56 : 20)) * by), 12, 160) } })));
      const next = h("div", { class: "bar ctx", role: "toolbar", "aria-label": "Selection" },
        ...(on.some((t) => t.type !== "image") ? [0, 1, 2, 3, 4, 5].map((i) => { const c = act(`Colour ${i + 1}`, "", () => { this.color = i; this.data.run(on.map((t) => ({ id: t.id, set: { color: i } }))); }, { class: "c", "aria-pressed": String(on.every((t) => t.color === i)) }); c.style.setProperty("--k", on.every((t) => t.type === "note") ? `color-mix(in oklab,var(--c${i + 1}) 48%,var(--paper))` : `var(--c${i + 1})`); return c; }) : []),
        on.some((t) => t.type !== "image") && h("hr"), ...(words.length ? [act("Smaller words", "A−", () => grow(1 / 1.2)), act("Larger words", "A+", () => grow(1.2))] : []),
        act("Copy (Ctrl+D)", glyph("M9 9h10v10H9zM5 15V5h10"), () => this.twin()), act("Remove (Delete)", glyph("M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"), () => this.drop()));
      next.dataset.sig = sig; was?.remove(); root.append(next); bar = next;
    }
    const W = this.clientWidth, half = bar.offsetWidth / 2 + 8, top = this.surface.y + y0 * k - 16, low = top - bar.offsetHeight < 62;
    bar.style.left = `${clamp(this.surface.x + ((x0 + x1) / 2) * k, Math.min(half, W / 2), Math.max(W - half, W / 2))}px`;
    bar.style.top = `${clamp(low ? this.surface.y + y1 * k + 20 + bar.offsetHeight : top, 62 + bar.offsetHeight, this.clientHeight - 84)}px`;
  }
  private twin() { const ops = [...this.sel].map((i) => ({ id: uid(), add: { ...this.get(i)! } })); ops.forEach((o) => { o.add.id = o.id; o.add.x += 24; o.add.y += 24; delete o.add.votes; }); if (ops.length) this.data.run(ops); this.sel = new Set(ops.map((o) => o.id)); this.draw(); }
  private drop() { const gone = new Set(this.sel); for (const t of this.data.items.values()) if (t.type === "arrow" && ((t.from && gone.has(t.from)) || (t.to && gone.has(t.to)))) gone.add(t.id); this.sel.clear(); this.data.run([...gone].map((id) => ({ id, set: null }))); }

  private bounds(t: Thing): Rect {
    if (t.type === "arrow") { const e = this.ends(t), l = Math.min(e.a.x, e.b.x), u = Math.min(e.a.y, e.b.y); return { x: l, y: u, w: Math.abs(e.a.x - e.b.x), h: Math.abs(e.a.y - e.b.y) }; }
    return { x: t.x, y: t.y, w: t.type === "title" ? this.els.get(t.id)?.offsetWidth || t.w : t.w, h: Math.max(t.type === "text" || t.type === "title" ? 0 : t.h, this.els.get(t.id)?.offsetHeight ?? 0) || t.h };
  }
  private write(el: HTMLElement, t: Thing) {
    const text = t.text ?? "", [first, ...more] = lines(text), split = more.length > 0 && !/^(note|text|title)$/.test(t.type);
    if (el.dataset.w === `${t.type}|${text}`) return;
    el.dataset.w = `${t.type}|${text}`;
    split || t.type === "card" ? el.replaceChildren(h("b", {}, first), ...(more.length ? [h("small", {}, more.join("\n"))] : [])) : (el.textContent = text);
  }
  private draw() {
    if (!this.data) return;
    const items = [...this.data.items.values()].sort((a, b) => (a.type === "frame" ? 0 : 1) - (b.type === "frame" ? 0 : 1) || (a.type === "frame" ? b.w * b.h - a.w * a.h : 0) || (a.z ?? 0) - (b.z ?? 0)), seen = new Set<string>(), voting = this.hasAttribute("votes");
    items.forEach((raw, i) => {
      const t = this.get(raw.id)!;
      if (t.type === "arrow" || t.type === "pen") return;
      seen.add(t.id);
      let el = this.els.get(t.id);
      if (!el) { el = h("div", { "data-id": t.id }, h("div", { class: "w" }), h("div", { class: "grip", "data-grip": "" })); this.els.set(t.id, el); this.world.append(el); }
      const shape = SHAPES.test(t.type), k = paint(t.color) || (t.type === "note" ? `var(--c${this.sunny + 1})` : ""), w = el.querySelector<HTMLElement>(".w")!, solid = shape && t.look === "solid";
      el.className = `t ${t.type}${shape ? " s" : ""}${t.inside ? " inside" : ""}${this.sel.has(t.id) ? " on" : ""}${el.classList.contains("masted") ? " masted" : ""}`;
      const font = t.size ?? (t.type === "note" ? hand(t.text ?? "") : 0);
      el.style.cssText = `left:${t.x}px;top:${t.y}px;width:${t.type === "title" ? "max-content" : `${t.w}px`};${t.type === "text" || t.type === "title" ? "" : `${/^(note|card)$/.test(t.type) ? "min-height" : "height"}:${t.h}px;`}z-index:${t.type === "frame" ? 0 : i + 4};${k ? `--k:${k};` : ""}${font ? `font-size:${font}px;` : ""}${solid ? `color:${this.ink(k || "var(--ink)")};` : t.type === "text" && k ? `color:${k};` : ""}`;
      if (this.editing !== t.id) this.write(w, t);
      if (shape) {
        let g = el.querySelector(".sh"); if (!g) el.prepend((g = s("svg", { class: "sh", "aria-hidden": "true" })));
        const edge = k || "color-mix(in oklab,var(--ink) 66%,var(--bg))", fill = solid ? k || "var(--ink)" : t.look === "line" ? "var(--bg)" : k ? `color-mix(in oklab,${k} 17%,var(--bg))` : "var(--surface)", d = outline(t.type, t.w, t.h), sig = d + edge + fill;
        if ((g as SVGElement).dataset.sig !== sig) { (g as SVGElement).dataset.sig = sig; g.replaceChildren(...d.split("|").map((p, j) => s("path", { d: p, style: `fill:${j ? "none" : fill};stroke:${solid ? (j ? this.ink(k || "var(--ink)") : fill) : edge}` }))); }
      }
      if (t.type === "image" && !el.querySelector("img")) el.prepend(h("img", { src: t.src ?? "", alt: t.text ?? "" }));
      const foot = el.querySelector(".foot"), n = Object.values(t.votes ?? {}).filter(Boolean).length, mine = !!t.votes?.[af.me?.id ?? ""];
      if (t.type === "note" && voting) {
        const now = `${n}${mine}${this.can}`;
        if ((foot as HTMLElement)?.dataset.n !== now) { foot?.remove(); const f = h("div", { class: "foot" }, h("span"), h("button", { class: "vote", "aria-pressed": String(mine), "aria-label": `${n} vote${n === 1 ? "" : "s"}. ${mine ? "Take yours back" : "Vote"}`, onclick: () => this.vote(t.id) }, glyph("M12 19V6M6 12l6-6 6 6"), String(n))); f.dataset.n = now; w.after(f); }
      } else foot?.remove();
      const tag = el.querySelector(".tag"); if (t.type === "card" && t.tag) { if (tag) tag.textContent = t.tag; else w.after(h("span", { class: "tag" }, t.tag)); } else tag?.remove();
    });
    for (const [id, el] of this.els) if (!seen.has(id)) { el.remove(); this.els.delete(id); }
    const g = this.lines.querySelector("g")!, named = new Set<string>();
    this.ports = null;
    // What an arrow has to go round: everything but its own two ends, and the names of the frames it passes.
    const solid = items.flatMap((x) => { const t = this.get(x.id)!; if (t.type === "arrow" || t.type === "pen") return []; const b = this.bounds(t); return t.type !== "frame" ? [{ id: t.id, ...b }] : t.inside && t.text ? [{ id: t.id, x: b.x + 26, y: b.y + 22, w: Math.min(b.w - 52, lines(t.text)[0].length * 15), h: crown(t, b.w) - 48 }] : []; });
    const words: { l: HTMLElement; r: ReturnType<typeof route> }[] = [], ways: ReturnType<typeof route>[] = [], taken: Rect[] = [];
    const walls = (t: Thing) => solid.filter((r) => r.id !== t.from && r.id !== t.to);
    g.replaceChildren(...items.flatMap((raw) => {
      const t = this.get(raw.id)!, on = this.sel.has(t.id), tone = paint(t.color), stroke = on ? "var(--accent-ink)" : tone || "color-mix(in oklab,var(--ink) 64%,var(--bg))";
      if (t.type === "pen") { const p = t.pts ?? []; return [s("path", { d: smooth(p, t.x, t.y), fill: "none", stroke: on ? "var(--accent)" : tone || "var(--ink)", "stroke-width": 4, "stroke-linecap": "round", "stroke-linejoin": "round" }), s("path", { d: smooth(p, t.x, t.y), class: "hit", "data-id": t.id })]; }
      if (t.type !== "arrow") return [];
      const e = this.ends(t), r = route(e.a, e.sa, e.b, e.sb, e.style, e.via, e.style === "elbow" && !e.via.length ? walls(t) : []), tip = (p: { x: number; y: number }, side: Side, q: { x: number; y: number }) => { const a = e.style === "straight" ? Math.atan2(p.y - q.y, p.x - q.x) : { l: 0, r: Math.PI, t: Math.PI / 2, b: -Math.PI / 2 }[side]; const at = (l: number, o: number) => `${(p.x - Math.cos(a) * l - Math.sin(a) * o).toFixed(1)} ${(p.y - Math.sin(a) * l + Math.cos(a) * o).toFixed(1)}`; return s("path", { d: `M${at(-6, 0)}L${at(7, 6)}L${at(4, 0)}L${at(7, -6)}Z`, style: `fill:${stroke}` }); };
      const kids: globalThis.Node[] = [s("path", { d: r.d, style: `fill:none;stroke:${stroke}`, "stroke-width": 2.4, "stroke-linecap": "round", ...(t.dash ? { "stroke-dasharray": "2 8" } : {}) }), tip(e.b, e.sb, e.a), ...(t.both ? [tip(e.a, e.sa, e.b)] : []), s("path", { d: r.d, class: "hit", "data-id": t.id })];
      if (t.text || this.editing === t.id) {
        named.add(t.id);
        let l = this.labs.get(t.id); if (!l) { l = h("div", { class: "lab", "data-id": t.id }); this.labs.set(t.id, l); this.world.append(l); }
        if (this.editing !== t.id && l.textContent !== t.text) l.textContent = t.text ?? "";
        l.style.zIndex = String(items.length + 5); words.push({ l, r });
      }
      ways.push(r);
      return kids;
    }));
    for (const { l, r } of words) { const w = l.offsetWidth, hh = l.offsetHeight, p = label(r.way, r.mid, w, hh, solid, taken, ways.filter((o) => o !== r).map((o) => o.way)); taken.push({ x: p.x - w / 2, y: p.y - hh / 2, w, h: hh }); l.style.left = `${p.x}px`; l.style.top = `${p.y}px`; }
    for (const [id, l] of this.labs) if (!named.has(id)) { l.remove(); this.labs.delete(id); }
    const u = this.shadowRoot!.getElementById("undo") as HTMLButtonElement | null;
    if (u) u.disabled = !this.data.canUndo;
    if (this.shadowRoot!.querySelector(".nav") ? this.stops().length < 2 && !this.hasAttribute("label") : this.stops().length > 1) this.bar();
    this.context();
    if (!this.placed && items.length && this.clientWidth) this.fit();
  }
  private vote(id: string) { const who = af.me?.id; if (!who || !this.can) return; const on = !this.data.items.get(id)?.votes?.[who]; this.data.run([{ id, set: { [`votes.${who}`]: on ? 1 : { $unset: 1 } } as any }], false); }

  /** Lines leaving the same side share it out between them, in the order of where they're going. */
  private ports: Map<string, number> | null = null;
  private spread() {
    const map = new Map<string, number>(), at = new Map<string, { t: string; end: string; to: number }[]>();
    for (const raw of this.data.items.values()) {
      if (raw.type !== "arrow" || !raw.from || !raw.to) continue;
      const A = this.get(raw.from), B = this.get(raw.to); if (!A || !B) continue;
      const a = this.bounds(A), b = this.bounds(B), [sa, sb] = this.facing(raw, A, B, a, b), flat = (s: Side) => s === "l" || s === "r";
      for (const [end, id, side, o] of [["a", raw.from, sa, b], ["b", raw.to, sb, a]] as const) { const k = `${id}:${side}`; (at.get(k) ?? (at.set(k, []), at.get(k)!)).push({ t: raw.id, end, to: flat(side) ? o.y + o.h / 2 : o.x + o.w / 2 }); }
    }
    for (const [k, l] of at) { const type = this.get(k.split(":")[0])!.type, tight = /diamond|circle|round/.test(type); l.sort((p, q) => p.to - q.to).forEach((p, i) => map.set(p.t + p.end, l.length === 1 || (type === "diamond" && true) ? 0.5 : tight ? 0.34 + (0.32 * i) / (l.length - 1) : (i + 1) / (l.length + 1))); }
    return map;
  }
  private kept(t: Thing, A?: Thing, B?: Thing) { return !!t.via && !!A && !!B && t.key === `${A.x},${A.y},${B.x},${B.y}`; }
  private facing(t: Thing, A: Thing | undefined, B: Thing | undefined, a: Rect, b: Rect) { return t.bend && this.kept(t, A, B) ? t.bend : sides(a, b); }
  /** Where an arrow starts and stops. Tied to things, it meets their edges and follows them around. */
  private ends(t: Thing) {
    const A = t.from ? this.get(t.from) : undefined, B = t.to ? this.get(t.to) : undefined, a: Rect = A ? this.bounds(A) : { x: t.x, y: t.y, w: 0, h: 0 }, b: Rect = B ? this.bounds(B) : { x: t.x + t.w, y: t.y + t.h, w: 0, h: 0 }, [sa, sb] = this.facing(t, A, B, a, b);
    const drawn = (x?: Thing) => !!x && !/^(note|text|title|image)$/.test(x.type), style = t.line ?? (!A || !B ? "straight" : drawn(A) || drawn(B) ? "elbow" : "curve");
    this.ports ??= this.spread();
    const p = port(a, sa, this.ports.get(t.id + "a") ?? 0.5, A ? 5 : 0), q = port(b, sb, this.ports.get(t.id + "b") ?? 0.5, B ? 11 : 0), via: { x: number; y: number }[] = [];
    // Nearly level lines are drawn level: a two pixel step looks like a mistake.
    if (style === "elbow" && /[lr]/.test(sa) && /[lr]/.test(sb) && Math.abs(p.y - q.y) < 16) p.y = q.y = (p.y + q.y) / 2;
    if (style === "elbow" && /[tb]/.test(sa) && /[tb]/.test(sb) && Math.abs(p.x - q.x) < 16) p.x = q.x = (p.x + q.x) / 2;
    if (this.kept(t, A, B)) for (let i = 0; i < t.via!.length; i += 2) via.push({ x: t.via![i], y: t.via![i + 1] });
    if (t.bend && via.length) { if (sa === "r") via[0].y = p.y; else via[0].x = p.x; via.at(-1)!.y = q.y; }
    return { a: p, sa, b: q, sb, style, via };
  }
  private stops() { return [...(this.data?.items.values() ?? [])].filter((t) => t.type === "frame").sort((a, b) => Math.round((a.y - b.y) / 200) || a.x - b.x); }
  private go(by: number) {
    const l = this.stops(); if (!l.length) return;
    this.touched = true; this.stop = (this.stop + by + l.length) % l.length;
    this.see(l[this.stop]);
  }
  private mast?: HTMLElement;
  /** On a phone the board's heading is set to the width of the screen, above the first frame, or it would run off the side. */
  private head(t: Thing, k: number) {
    const b = this.bounds(t), tops = this.clientWidth < 600 ? [...this.data.items.values()].filter((x) => /^(title|text)$/.test(x.type) && !x.in && x.y < b.y && x.x < b.x + b.w).sort((p, q) => p.y - q.y) : [];
    for (const e of this.els.values()) e.classList.remove("masted");
    if (!tops.length || tops.some((x) => this.editing === x.id || this.sel.has(x.id))) { this.mast?.remove(); this.mast = undefined; return 0; }
    this.mast ??= h("div", { class: "mast" }); this.world.append(this.mast);
    this.mast.replaceChildren(...tops.map((x) => h("p", { class: x.type }, x.text ?? ""))); for (const x of tops) this.els.get(x.id)?.classList.add("masted");
    this.mast.style.cssText = `--px:${(1 / k).toFixed(3)};left:${b.x}px;top:${b.y}px;width:${b.w}px`;
    return this.mast.offsetHeight;
  }
  private see(t: Thing) {
    const at = this.bounds(t), tall = t.id === this.stops()[0]?.id ? this.head(t, clamp((this.clientWidth - 24) / at.w, 0.4, 1.1)) : 0, b = at, up = tall || (t.inside ? 0 : 50), W = this.clientWidth, H = this.clientHeight;
    if (!calm.matches && this.touched) { this.world.style.transition = "transform .45s cubic-bezier(.2,.8,.2,1)"; setTimeout(() => (this.world.style.transition = ""), 480); }
    this.surface.frame({ x: b.x, y: b.y - up, w: b.w, h: b.h + up }, 40, 1.3);
    // Too tall to read whole on this screen: fill the width and start at its top.
    if (tall || (this.surface.k < 0.62 && b.w * 0.62 <= W * 1.4)) { const k = clamp((W - 24) / b.w, 0.4, 1.1); Object.assign(this.surface, { k, x: (W - b.w * k) / 2 - b.x * k, y: (tall ? 94 : 74) - (b.y - up) * k }); if ((b.h + up) * k < H - 160) this.surface.y = (H - (b.h + up) * k) / 2 - (b.y - up) * k; this.surface.apply(); }
  }
  fit() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const raw of this.data?.items.values() ?? []) { const t = this.get(raw.id)!; if (t.type === "arrow" && (t.from || t.to)) continue; const b = this.bounds(t), up = t.type === "frame" && !t.inside && t.text ? 40 : 0; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y - up); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
    if (x0 === Infinity) { x0 = y0 = -300; x1 = y1 = 300; }
    this.mast?.remove(); this.mast = undefined; for (const e of this.els.values()) e.classList.remove("masted");
    this.placed = this.clientWidth > 0;
    const W = this.clientWidth, H = this.clientHeight, top = 66, low = this.can ? 82 : 34, k = clamp(Math.min((W - 72) / (x1 - x0), (H - top - low) / (y1 - y0), 1.25), 0.08, 4);
    Object.assign(this.surface, { k, x: (W - (x1 - x0) * k) / 2 - x0 * k, y: top + (H - top - low - (y1 - y0) * k) / 2 - y0 * k });
    this.surface.apply();
    this.all = k;
    // Too small to read all at once: begin with the first frame, or at the top left corner.
    if (this.whole || k > (W < 600 ? 0.5 : 0.42)) { this.whole = false; return; }
    const first = this.stops()[0];
    if (first) return this.see(first);
    const name = Math.max(0, ...[...this.els.values()].filter((e) => e.classList.contains("title")).map((e) => e.offsetWidth)), near = W < 600 ? clamp(Math.min(W / 620, name ? (W - 36) / name : 1), 0.46, 0.75) : 0.6;
    Object.assign(this.surface, { k: near, x: 18 - x0 * near, y: 74 - y0 * near }); this.surface.apply();
  }
  private whole = false;
  /** How large everything is when all of it is on the screen. */
  all = 1;
  private make(t: Omit<Thing, "id">, edit = false) { const id = uid(); this.data.run([{ id, add: { ...(t.type === "note" ? { color: this.color || this.sunny } : t.type === "pen" || t.type === "box" ? { color: this.color } : {}), z: Date.now() % 1e10, ...t, id } as Thing }]); this.sel = new Set([id]); this.draw(); if (edit) this.edit(id); return id; }

  private down(e: PointerEvent) {
    if (e.button || this.surface.space || this.chrome(e)) return;
    if (this.editing) { if (this.hit(e) === this.editing) return; this.done(); }
    if (this.surface.panning) return;
    this.focus({ preventScroll: true });
    const p0 = this.surface.at(e), id = this.hit(e);
    const drag = (move: (p: { x: number; y: number }, ev: PointerEvent) => void, up: (p: { x: number; y: number }, moved: boolean) => void) => {
      let far = false;
      this.setPointerCapture(e.pointerId);
      const m = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId || this.surface.panning) return; const p = this.surface.at(ev); if (!far && Math.hypot(p.x - p0.x, p.y - p0.y) * this.surface.k < 4) return; far = true; move(p, ev); };
      const u = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; this.removeEventListener("pointermove", m); this.removeEventListener("pointerup", u); this.removeEventListener("pointercancel", u); up(this.surface.at(ev), far); };
      this.addEventListener("pointermove", m); this.addEventListener("pointerup", u); this.addEventListener("pointercancel", u);
    };
    if (this.can && this.tool !== "pick") {
      const kind = this.tool as Thing["type"];
      if (kind === "pen") { const pts = [0, 0]; const tmp = uid(); this.data.items.set(tmp, { id: tmp, type: "pen", x: p0.x, y: p0.y, w: 0, h: 0, pts, color: this.color }); return drag((p) => { pts.push(Math.round(p.x - p0.x), Math.round(p.y - p0.y)); this.draw(); }, (_, moved) => { this.data.items.delete(tmp); if (moved) { this.make({ type: "pen", x: Math.round(p0.x), y: Math.round(p0.y), w: Math.max(...pts.filter((_, i) => !(i % 2))), h: Math.max(...pts.filter((_, i) => i % 2)), pts }); this.sel.clear(); } this.draw(); }); }
      if (kind === "arrow") { const tmp = uid(), from = id ?? undefined; const t: Thing = { id: tmp, type: "arrow", x: p0.x, y: p0.y, w: 0, h: 0, from }; this.data.items.set(tmp, t); return drag((p) => { t.w = p.x - p0.x; t.h = p.y - p0.y; this.draw(); }, (p, moved) => { this.data.items.delete(tmp); const over = [...this.data.items.values()].filter((o) => o.type !== "arrow" && o.type !== "pen" && o.id !== from && p.x > o.x && p.x < o.x + o.w && p.y > o.y && p.y < o.y + Math.max(o.h, this.els.get(o.id)?.offsetHeight ?? 0)).sort((a, b) => (a.type === "frame" ? 1 : 0) - (b.type === "frame" ? 1 : 0))[0]; if (moved) this.make({ type: "arrow", x: p0.x, y: p0.y, w: p.x - p0.x, h: p.y - p0.y, ...(from ? { from } : {}), ...(over ? { to: over.id } : {}) }); this.use("pick"); this.draw(); }); }
      const d = room({ type: kind });
      this.marquee.style.display = "none";
      return drag((p) => this.box(p0, p), (p, moved) => { this.marquee.style.display = "none"; const w = Math.abs(p.x - p0.x), hh = Math.abs(p.y - p0.y); this.use("pick"); this.make(moved && w > 30 && kind !== "note" ? { type: kind, x: Math.min(p.x, p0.x), y: Math.min(p.y, p0.y), w, h: Math.max(30, hh) } : { type: kind, x: p0.x - (kind === "text" ? 0 : d.w / 2), y: p0.y - (kind === "text" ? 14 : d.h / 2), ...d }, kind !== "frame"); });
    }
    if (!id) {
      if (!e.shiftKey) this.sel.clear();
      this.draw();
      if (e.pointerType === "touch") return;
      return drag((p) => { this.box(p0, p); const [a, b] = [Math.min(p.x, p0.x), Math.max(p.x, p0.x)], [c, d] = [Math.min(p.y, p0.y), Math.max(p.y, p0.y)]; this.sel = new Set([...this.data.items.values()].filter((t) => t.type !== "arrow" && t.x > a && t.x + t.w < b && t.y > c && t.y + t.h < d).map((t) => t.id)); this.draw(); }, () => (this.marquee.style.display = "none"));
    }
    if (e.shiftKey) { this.sel.has(id) ? this.sel.delete(id) : this.sel.add(id); } else if (!this.sel.has(id)) this.sel = new Set([id]);
    this.draw();
    if (!this.can) return;
    const grip = (e.composedPath()[0] as HTMLElement).dataset?.grip !== undefined, was = new Map([...this.sel].map((i) => [i, this.get(i)!]));
    // A frame takes what's inside it along.
    if (!grip) for (const t of [...was.values()]) if (t.type === "frame") for (const o of this.data.items.values()) if (o.type !== "arrow" && !was.has(o.id) && o.x >= t.x && o.y >= t.y && o.x + o.w <= t.x + t.w && o.y + o.h <= t.y + t.h) was.set(o.id, o);
    const next = (p: { x: number; y: number }) => { const dx = Math.round(p.x - p0.x), dy = Math.round(p.y - p0.y); for (const [i, t] of was) this.live.set(i, grip ? (i === id ? { w: Math.max(40, t.w + dx), h: Math.max(30, t.h + dy) } : {}) : { x: Math.round(t.x + dx), y: Math.round(t.y + dy), ...(t.type === "frame" ? {} : { z: 1e10 + (t.z ?? 0) % 1e6 + (Date.now() % 1e9) }) }); };
    drag((p) => { next(p); this.draw(); this.room?.set({ drag: Object.fromEntries([...this.live].slice(0, 20)) }); }, (_, moved) => { const ops = [...this.live].filter(([, v]) => Object.keys(v).length).map(([i, set]) => ({ id: i, set })); this.live.clear(); if (moved && ops.length) this.data.run(ops); this.room?.set({ drag: null }); });
  }
  private box(a: { x: number; y: number }, b: { x: number; y: number }) { Object.assign(this.marquee.style, { display: "block", left: `${Math.min(a.x, b.x)}px`, top: `${Math.min(a.y, b.y)}px`, width: `${Math.abs(a.x - b.x)}px`, height: `${Math.abs(a.y - b.y)}px` }); }

  private edit(id: string) {
    const t = this.get(id);
    if (!t || !this.can || t.type === "pen" || t.type === "image") return;
    this.editing = id;
    if (t.type === "arrow") this.draw();
    const w = t.type === "arrow" ? this.labs.get(id) : this.els.get(id)?.querySelector<HTMLElement>(".w");
    if (!w) return void (this.editing = null);
    this.sel.clear(); this.context();
    if (t.type === "arrow") w.style.minWidth = "60px"; else { w.textContent = t.text ?? ""; delete w.dataset.w; }
    w.contentEditable = "plaintext-only";
    w.style.userSelect = "text";
    w.focus();
    getSelection()?.selectAllChildren(w);
    w.onblur = () => this.done();
    if (t.type === "arrow") w.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); this.done(); } };
  }
  private done() {
    const id = this.editing, t = id ? this.data.items.get(id) : undefined, w = id && (t?.type === "arrow" ? this.labs.get(id) : this.els.get(id)?.querySelector<HTMLElement>(".w"));
    this.editing = null;
    if (!id || !w) return;
    w.onblur = w.onkeydown = null;
    w.removeAttribute("contenteditable");
    w.style.userSelect = w.style.minWidth = "";
    const text = w.innerText.replace(/\n$/, "");
    if (t && !text.trim() && t.type === "text") this.data.run([{ id, set: null }]);
    else if (t && text !== (t.text ?? "")) this.data.run([{ id, set: { text } }]);
    else this.draw();
  }
  private key(e: KeyboardEvent) {
    if (e.key === "Escape") { if (this.editing) { this.done(); this.focus(); } else { this.sel.clear(); this.use("pick"); this.draw(); } return; }
    if (typing(e)) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (mod && k === "z") { e.preventDefault(); e.shiftKey ? this.data.redo() : this.data.undo(); return; }
    if (mod && k === "a") { e.preventDefault(); this.sel = new Set(this.data.items.keys()); return this.draw(); }
    if (mod && k === "d" && this.can) { e.preventDefault(); return this.twin(); }
    if (mod) return;
    if (k === "1" || k === "0") { this.whole = true; return this.fit(); }
    if (k === "[" || k === "]") return this.go(k === "[" ? -1 : 1);
    if (!this.can) return;
    if ((k === "delete" || k === "backspace") && this.sel.size) { e.preventDefault(); return this.drop(); }
    if (k === "enter" && this.sel.size === 1) { e.preventDefault(); return this.edit([...this.sel][0]); }
    const move = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, number[]>)[k];
    if (move && this.sel.size) { e.preventDefault(); const n = e.shiftKey ? 24 : 4; return void this.data.run([...this.sel].map((id) => ({ id, set: { x: this.get(id)!.x + move[0] * n, y: this.get(id)!.y + move[1] * n } }))); }
    const tool = ({ v: "pick", n: "note", t: "text", r: "box", a: "arrow", p: "pen", f: "frame" } as Record<string, string>)[k];
    if (tool) this.use(tool);
  }
  private async picture(f: File, at?: { x: number; y: number }) { const p = at ?? this.surface.at({ clientX: innerWidth / 2, clientY: innerHeight / 2 }), up = await af.files.upload(f), im = new Image(); im.src = up.url; await im.decode().catch(() => {}); const w = Math.min(420, im.naturalWidth || 300); this.make({ type: "image", x: p.x - w / 2, y: p.y - 100, w, h: (w * (im.naturalHeight || 200)) / (im.naturalWidth || 300), src: up.url, text: f.name }); }

  private meet() {
    this.room = af.room("board");
    const who = new Map<string, HTMLElement>(), send = later((p: any) => this.room.set({ at: p }), 40);
    this.addEventListener("pointermove", (e) => { const p = this.surface.at(e); if (!send.waiting()) send({ x: Math.round(p.x), y: Math.round(p.y) }); });
    this.addEventListener("pointerleave", () => this.room.set({ at: null }));
    this.room.onPeers((ps: any[]) => {
      const here = new Set<string>();
      let moved = false;
      for (const p of ps) {
        if (p.me || !p.state) continue;
        if (p.state.drag) for (const [id, v] of Object.entries(p.state.drag as Record<string, Partial<Thing>>)) { const t = this.data.items.get(id); if (t && !this.sel.has(id)) { Object.assign(t, v); moved = true; } }
        if (!p.state.at) continue;
        here.add(p.id);
        let el = who.get(p.id);
        if (!el) { el = h("div", { class: "who" }); el.innerHTML = '<svg width="20" height="22" viewBox="0 0 20 22"><path d="M2 2l5.500 17 3.200-6.800L18 9.500z"/></svg>'; el.append(h("b", {}, p.user?.name ?? "Someone")); el.style.setProperty("--k", p.user?.color ?? "#c93a25"); who.set(p.id, el); this.world.append(el); }
        el.style.transform = `translate(${p.state.at.x}px,${p.state.at.y}px) scale(${1 / this.surface.k})`;
        el.style.transformOrigin = "0 0";
      }
      for (const [id, el] of who) if (!here.has(id)) { el.remove(); who.delete(id); }
      if (moved) this.draw();
    });
  }
}
/** Outlines for the shapes, drawn to size so a corner is always a corner. */
function outline(type: Kind, w: number, h: number): string {
  if (type === "diamond") { const c = 10; return `M${w / 2 - c} ${(c * h) / w}Q${w / 2} 0 ${w / 2 + c} ${(c * h) / w}L${w - c} ${h / 2 - (c * h) / w}Q${w} ${h / 2} ${w - c} ${h / 2 + (c * h) / w}L${w / 2 + c} ${h - (c * h) / w}Q${w / 2} ${h} ${w / 2 - c} ${h - (c * h) / w}L${c} ${h / 2 + (c * h) / w}Q0 ${h / 2} ${c} ${h / 2 - (c * h) / w}Z`; }
  if (type === "store") { const e = Math.min(16, h / 5); return `M0 ${e}A${w / 2} ${e} 0 0 1 ${w} ${e}V${h - e}A${w / 2} ${e} 0 0 1 0 ${h - e}Z|M0 ${e}A${w / 2} ${e} 0 0 0 ${w} ${e}`; }
  if (type === "circle") return `M0 ${h / 2}A${w / 2} ${h / 2} 0 1 1 ${w} ${h / 2}A${w / 2} ${h / 2} 0 1 1 0 ${h / 2}Z`;
  const r = type === "round" ? Math.min(h / 2, w / 2, 40) : Math.min(12, h / 3);
  return `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
}
/** A hand-drawn line, without the corners a mouse leaves. */
function smooth(p: number[], x: number, y: number) {
  if (p.length < 6) return p.reduce((d, _, i) => (i % 2 ? d : `${d}${i ? "L" : "M"}${p[i] + x} ${p[i + 1] + y}`), "");
  let d = `M${p[0] + x} ${p[1] + y}`;
  for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i] + x} ${p[i + 1] + y} ${(p[i] + p[i + 2]) / 2 + x} ${(p[i + 1] + p[i + 3]) / 2 + y}`;
  return `${d}L${p[p.length - 2] + x} ${p[p.length - 1] + y}`;
}
define("af-board", Board);
