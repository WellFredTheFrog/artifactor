import { af, calm, clamp, css, define, h, lum, measure, parsed, rgb, s } from "./_base.ts";
import { port, route, sides, type Rect } from "./_layout.ts";
import { glyph, Surface, typing } from "./_surface.ts";
import "./art.ts";

/**
 * <af-canvas>: live screens at true size, side by side on a surface you can move around.
 * <af-row> groups frames under a heading, <af-frame> is one screen (with a phone or browser around it
 * if asked), <af-note> is a remark beside them, and <af-link> an arrow from one frame to another.
 */
const DEVICE: Record<string, [number, number]> = { phone: [390, 844], tablet: [820, 1180], browser: [1280, 800], desktop: [1440, 900], watch: [198, 242], card: [1050, 600], square: [1080, 1080], story: [1080, 1920], a4: [794, 1123] };

/** Is there more in this frame than fits? */
const rolls = (f: Element) => { const s = f.shadowRoot?.querySelector(".f"); return !!s && s.scrollHeight > s.clientHeight + 4; };
class Canvas extends HTMLElement {
  private surface!: Surface;
  private world!: HTMLElement;
  private lines!: SVGSVGElement;
  private at = -1;
  private touched = false;
  private whole = false;
  private box: Rect = { x: 0, y: 0, w: 1, h: 1 };
  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" });
    measure();
    css(this as any, `
:host{display:block;position:fixed;inset:0;overflow:clip;touch-action:none;outline:none;color:var(--ink);font-family:var(--font-body);--out-ink:var(--ink);--out-muted:var(--muted);--out-body:var(--font-body);background:color-mix(in oklab,var(--ink) 7%,var(--bg));--dot:color-mix(in oklab,var(--ink) 20%,var(--bg));background-image:radial-gradient(var(--dot) 1px,transparent 1.3px);background-size:var(--g,28px) var(--g,28px);background-position:var(--gx,0) var(--gy,0)}
:host([inline]){position:relative;inset:auto;height:72vh;border-radius:var(--radius)}:host([alone]) .bar{display:none}
.world{position:absolute;left:0;top:0;transform-origin:0 0}.lines{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;z-index:3}
.lab{position:absolute;transform:translate(-50%,-50%);width:max-content;max-width:260px;padding:8px 18px;border-radius:99px;background:var(--ink);color:var(--bg);font:600 22px/1.25 var(--font-body);text-align:center;z-index:4}
.bar{position:absolute;display:flex;align-items:center;gap:2px;padding:5px;border-radius:15px;background:var(--lift);color:var(--ink);box-shadow:0 0 0 1px var(--line),0 12px 30px -10px rgba(10,10,20,.35);z-index:30;max-width:calc(100% - 28px);box-sizing:border-box}.bar button{all:unset;box-sizing:border-box;flex:none;display:grid;place-items:center;min-width:36px;height:36px;border-radius:10px;cursor:pointer;font:600 14px/1 var(--font-body);font-variant-numeric:tabular-nums}.bar button:hover{background:color-mix(in oklab,var(--ink) 9%,transparent)}.bar button:focus-visible{outline:2px solid var(--accent-ink);outline-offset:-2px}
.nav{left:50%;bottom:16px;transform:translateX(-50%)}.nav b{min-width:120px;max-width:300px;padding:0 6px;text-align:center;font:600 15px/36px var(--font-body);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.zoom{right:14px;top:14px}.zoom .p{padding:0 6px}
@media(max-width:600px){.zoom .z{display:none}.bar button{min-width:44px;height:44px}.nav b{line-height:44px;min-width:90px;max-width:190px}}@media print{.bar{display:none}}`);
    this.lines = s("svg", { class: "lines" }) as SVGSVGElement;
    this.world = h("div", { class: "world" }, h("slot"), this.lines);
    const pct = h("button", { class: "p", title: "Show everything (1)", onclick: () => { this.at = -1; this.fit(true); } }, "Fit"), name = h("b", {}, "Everything");
    this.shadowRoot!.append(this.world, h("div", { class: "bar zoom" }, h("button", { class: "z", "aria-label": "Zoom out", onclick: () => this.surface.zoom(this.surface.k / 1.25) }, "−"), pct, h("button", { class: "z", "aria-label": "Zoom in", onclick: () => this.surface.zoom(this.surface.k * 1.25) }, "+")),
      h("div", { class: "bar nav" }, h("button", { "aria-label": "Previous frame", title: "Previous (left arrow)", onclick: () => this.go(-1) }, glyph("M15 6l-6 6 6 6")), name, h("button", { "aria-label": "Next frame", title: "Next (right arrow)", onclick: () => this.go(1) }, glyph("M9 6l6 6-6 6"))));
    this.surface = new Surface(this, this.world, () => { const k = this.surface.k, g = 28 * k * (k < 0.15 ? 8 : k < 0.3 ? 4 : k < 0.6 ? 2 : 1); pct.textContent = `${Math.round(k * 100)}%`; this.style.setProperty("--k", String(1 / k)); this.style.setProperty("--g", `${g}px`); this.style.setProperty("--gx", `${this.surface.x}px`); this.style.setProperty("--gy", `${this.surface.y}px`); }, (e) => { const f = (e.target as Element).closest?.("af-frame"); return !f || e.altKey || (e.pointerType === "touch" && !rolls(f) && !typing(e)); }, [0.04, 4]);
    // The frame you've zoomed in on scrolls like a real screen; anywhere else the wheel moves the surface.
    this.addEventListener("wheel", (e) => { const f = (e.target as Element).closest?.("af-frame"); if (f && !e.ctrlKey && !e.metaKey && rolls(f) && this.frames()[this.at] === f) e.stopImmediatePropagation(); }, { capture: true, passive: true });
    this.tabIndex = 0;
    const lift = () => this.style.setProperty("--lift", lum(rgb("var(--surface)", this)) > lum(rgb("var(--bg)", this)) ? "var(--surface)" : "var(--bg)");
    lift(); af?.onTheme?.(() => { lift(); this.link(); for (const f of this.frames()) (f as Frame).clock?.(); });
    this.addEventListener("wheel", () => (this.touched = true), { passive: true }); this.addEventListener("pointermove", () => { if (this.surface.panning) this.touched = true; });
    this.addEventListener("dblclick", (e) => { const f = (e.target as Element).closest?.("af-frame"), i = f ? this.frames().indexOf(f as HTMLElement) : -1; if (i >= 0) { this.at = i; this.see(); } });
    addEventListener("keydown", (e) => {
      if (typing(e) || e.metaKey || e.ctrlKey || (this.hasAttribute("inline") && !this.contains(document.activeElement))) return;
      if (e.key === "1" || e.key === "0" || e.key === "Escape") { this.at = -1; this.fit(true); }
      if (e.key === "+" || e.key === "=") this.surface.zoom(this.surface.k * 1.25);
      if (e.key === "-") this.surface.zoom(this.surface.k / 1.25);
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { if ((e.target as Element).closest?.("af-frame")) return; e.preventDefault(); this.go(e.key === "ArrowRight" ? 1 : -1); }
    });
    this.named = (t) => (name.textContent = t);
    parsed(() => {
      this.lay(); this.fit();
      new ResizeObserver(() => { if (this.at >= 0) this.see(true); else if (!this.touched) this.fit(this.whole); }).observe(this);
      // Frames without a height of their own are as tall as what's in them, which fonts and pictures can change.
      const again = () => { this.lay(); if (!this.touched) this.fit(this.whole); };
      document.fonts?.ready.then(again); addEventListener("load", again); addEventListener("af-look", () => document.fonts.ready.then(again));
      new MutationObserver((l) => { if (l.some((m) => [...m.addedNodes, ...m.removedNodes].some((n) => /^AF-(FRAME|ROW|NOTE|LINK)$/.test(n.nodeName)))) again(); }).observe(this, { childList: true, subtree: true });
      af?.keep?.(() => [this.surface.x, this.surface.y, this.surface.k], ([x, y, k]: number[]) => { this.touched = true; Object.assign(this.surface, { x, y, k }); this.surface.apply(); });
    });
  }
  private named: (t: string) => void = () => {};
  private frames() { return [...this.querySelectorAll<HTMLElement>("af-frame")]; }
  private spot = new Map<Element, Rect>();
  /** Rows from top to bottom, frames from left to right, headings and notes where they belong. */
  private lay() {
    const rows: { head: Element | null; items: HTMLElement[] }[] = [], loose = new Map<string, HTMLElement[]>(), top: HTMLElement[] = [];
    for (const e of this.children as Iterable<HTMLElement>) {
      if (e.tagName === "AF-ROW") rows.push({ head: e, items: [...e.children].filter((c) => /^AF-(FRAME|NOTE)$/.test(c.tagName)) as HTMLElement[] });
      else if (/^AF-(FRAME|NOTE)$/.test(e.tagName)) { const r = e.getAttribute("row") ?? "1"; if (!loose.has(r)) { loose.set(r, []); rows.push({ head: null, items: loose.get(r)! }); } loose.get(r)!.push(e); }
      else if (!/^(SCRIPT|STYLE|TEMPLATE|AF-LINK)$/.test(e.tagName)) top.push(e);
    }
    this.spot.clear();
    const place = (e: HTMLElement, x: number, y: number, w: number, hh?: number) => { e.style.position = "absolute"; e.style.left = `${x}px`; e.style.top = `${y}px`; e.style.width = `${w}px`; if (hh) e.style.height = `${hh}px`; const r = { x, y, w, h: hh ?? e.offsetHeight }; this.spot.set(e, r); return r; };
    const links = [...this.querySelectorAll("af-link")];
    let y = 0, wide = 0;
    for (const e of top) { e.dataset.afHead = e.tagName === "H1" ? "1" : "2"; const r = place(e, 0, y, e.tagName === "H1" ? 1900 : 1100); y += r.h + 26; wide = Math.max(wide, Math.min(r.w, 1100)); }
    if (top.length) y += 44;
    for (const { head, items } of rows) {
      if (!items.length) continue;
      if (head) { const e = head as HTMLElement; e.style.cssText = `position:absolute;left:0;top:${y}px`; y += e.offsetHeight + 34; }
      // What's inside a row is placed against the row, not the canvas.
      const up = head ? parseFloat((head as HTMLElement).style.top) : 0;
      let x = 0, tall = 0; y = Math.round(y);
      const named = items.some((f) => f.getAttribute("name")) ? 46 : 0;
      // An arrow with words on it needs room for them between the two frames.
      const says = (a: HTMLElement, b?: HTMLElement) => Math.max(0, ...links.filter((l) => { const t = [l.getAttribute("from"), l.getAttribute("to")], is = (f?: HTMLElement) => f && t.some((v) => v === f.id || v === f.getAttribute("name")); return is(a) && is(b); }).map((l) => Math.min(260, (l.textContent!.trim().length || -9) * 11.5 + 36) + 110));
      for (const [i, f] of items.entries()) {
        const d = DEVICE[f.getAttribute("device") ?? ""] ?? DEVICE[f.getAttribute("size") ?? ""], note = f.tagName === "AF-NOTE", w = Number(f.getAttribute("width")) || (note ? 360 : (d?.[0] ?? 390)), own = Number(f.getAttribute("height")) || (note ? 0 : (d?.[1] ?? 0)), bar = f.getAttribute("device") === "browser" ? 52 : 0;
        const r = place(f, x, y + named - up, w, own ? own + bar : undefined);
        r.y += up; x += w + Math.max(note ? 70 : Math.round(Math.max(84, w * 0.09)), says(f, items[i + 1])); tall = Math.max(tall, r.h);
      }
      wide = Math.max(wide, x - 72); y += named + tall + 130;
    }
    for (const f of this.frames()) { f.toggleAttribute("rolls", rolls(f)); (f as Frame).clock?.(); }
    this.box = { x: 0, y: 0, w: Math.max(wide, 1), h: Math.max(1, y - 130) };
    this.link();
  }
  private link() {
    const links = [...this.querySelectorAll("af-link")], fs = this.frames(), find = (r: string | null) => fs.find((f) => f.id === r) ?? fs.find((f) => f.getAttribute("name") === r), walls = fs.map((f) => ({ f, ...this.spot.get(f)! })).filter((r) => r.w);
    this.shadowRoot!.querySelectorAll(".lab").forEach((l) => l.remove());
    this.lines.replaceChildren(...links.flatMap((l) => {
      const a = find(l.getAttribute("from")), b = find(l.getAttribute("to")); if (!a || !b) { console.error(`af-link: there's no frame called "${l.getAttribute(a ? "to" : "from")}".`); return []; }
      const A = this.spot.get(a)!, B = this.spot.get(b)!, [sa, sb] = sides(A, B), p = port(A, sa, 0.5, 10), q = port(B, sb, 0.5, 26), r = route(p, sa, q, sb, "elbow", [], walls.filter((w) => w.f !== a && w.f !== b)), t = l.textContent?.trim(), turn = { l: 0, r: 180, t: 90, b: 270 }[sb];
      if (t) { const e = h("div", { class: "lab" }, t); e.style.left = `${r.mid.x}px`; e.style.top = `${r.mid.y}px`; this.world.append(e); }
      return [s("path", { d: r.d, style: "fill:none;stroke:var(--accent-ink)", "stroke-width": 5, "stroke-linecap": "round" }), s("path", { d: "M18 0L-6 13L0 0L-6 -13Z", transform: `translate(${q.x} ${q.y}) rotate(${turn})`, style: "fill:var(--accent-ink)" })];
    }));
  }
  /** Brings a frame, or whatever is inside one, up close. Used by the proof and by `look`. */
  show(what: number | Element, whole = false) { const f = typeof what === "number" ? this.frames()[what] : what.closest("af-frame"), i = f ? this.frames().indexOf(f as HTMLElement) : -1; if (i < 0) return null; this.at = i; this.touched = true; this.see(true, whole); const r = this.frames()[i].getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, name: this.frames()[i].getAttribute("name") ?? "" }; }
  get count() { return this.frames().length; }
  private go(by: number) { const n = this.frames().length; if (!n) return; this.at = this.at < 0 ? (by > 0 ? 0 : n - 1) : (this.at + by + n) % n; this.see(); }
  private see(quick = false, whole = false) {
    const f = this.frames()[this.at], r = f && this.spot.get(f); if (!r) return;
    this.touched ||= !quick;
    this.named(f.getAttribute("name") ?? `Frame ${this.at + 1}`);
    if (!calm.matches && !quick) { this.world.style.transition = "transform .5s cubic-bezier(.2,.8,.2,1)"; setTimeout(() => (this.world.style.transition = ""), 520); }
    const W = this.clientWidth, H = this.clientHeight, pad = W < 600 ? 14 : 60, k = clamp(Math.min((W - pad * 2) / r.w, (H - (W < 600 ? 176 : 150)) / r.h, 1.1), 0.05, 4), full = !whole && k < 0.5 && (W - pad * 2) / r.w > k ? clamp((W - pad * 2) / r.w, 0.05, 0.9) : k;
    Object.assign(this.surface, { k: full, x: (W - r.w * full) / 2 - r.x * full, y: Math.max(W < 600 ? 88 : 66, (H - 60 - r.h * full) / 2 + 6) - r.y * full }); this.surface.apply();
  }
  /** One frame alone at its true size, for a picture of just that: by its name, its id or its number. */
  alone(what: string | number): { w: number; h: number; names?: string[] } {
    const fs = this.frames(), is = String(what).trim().toLowerCase(), f = fs.find((x) => x.id === what || (x.getAttribute("name") ?? "").toLowerCase() === is) ?? (/^\d+$/.test(is) ? fs[Number(is) - 1] : undefined) ?? fs.find((x) => (x.getAttribute("name") ?? "").toLowerCase().includes(is)), r = f && this.spot.get(f);
    if (!f || !r) return { w: 0, h: 0, names: fs.map((x, i) => x.getAttribute("name") ?? `${i + 1}`) };
    this.setAttribute("alone", ""); for (const x of fs) x.toggleAttribute("alone", x === f); this.at = -1; this.touched = true;
    const up = f.getAttribute("device") === "browser" ? 52 : 0;
    Object.assign(this.surface, { k: 1, x: -r.x, y: -r.y - up }); this.surface.apply(); return { w: r.w, h: r.h - up };
  }
  /** The top of the canvas down to the end of its first row: what to open on when the whole would be too small to read. */
  private first(): Rect | null {
    const fs = this.frames().map((f) => this.spot.get(f)!).filter(Boolean); if (!fs.length) return null;
    const y = Math.min(...fs.map((r) => r.y)), row = fs.filter((r) => Math.abs(r.y - y) < 40), end = Math.max(...row.map((r) => r.y + r.h)), w = Math.max(...row.map((r) => r.x + r.w));
    return end >= this.box.h - 40 && w >= this.box.w * 0.9 ? null : { x: 0, y: 0, w, h: end };
  }
  fit(whole = false) {
    const W = this.clientWidth, H = this.clientHeight, b = this.box, k = clamp(Math.min((W - 96) / b.w, (H - 140) / b.h, 1), 0.04, 4);
    this.named("Everything");
    // A phone starts on the first screen, big enough to use. So does anything too large to make out.
    if (!whole && W < 600 && this.frames().length) { this.at = 0; return this.see(true); }
    Object.assign(this.surface, { k, x: (W - b.w * k) / 2 - b.x * k, y: Math.max(64, (H - 60 - b.h * k) / 2) - b.y * k });
    const wide = clamp((W - 96) / b.w, 0.04, 1), one = !whole && k < 0.55 ? this.first() : null;
    if (one) {
      // With its heading if that still leaves the screens readable, else just the screens and their names.
      const under = Math.min(...this.frames().map((f) => this.spot.get(f)!.y)) - 76, size = (r: Rect) => clamp(Math.min((W - 96) / r.w, (H - 150) / r.h, 1), 0.04, 1), a = size(one), only = { ...one, y: under, h: one.h - under }, c = size(only), r = a >= 0.5 || a > c * 0.86 ? one : only, z = r === one ? a : c;
      if (z > k * 1.18) { const n = this.frames().length; Object.assign(this.surface, { k: z, x: (W - r.w * z) / 2, y: Math.max(64, (H - 70 - r.h * z) / 2) - r.y * z }); this.surface.apply(); this.named(`${n} screen${n > 1 ? "s" : ""}`); this.whole = false; return; }
    }
    if (!whole && k < 0.26 && wide > k * 1.2) Object.assign(this.surface, { k: wide, x: (W - b.w * wide) / 2, y: 64 });
    this.surface.apply();
    this.whole = whole;
    if (whole) this.touched = false;
  }
}

/** Zoomed out, names stay the size of ordinary words, within reason. */
// A frame's name sits on the canvas, so it keeps the canvas's type and colour whatever look the frame wears.
const NAME = `font:600 14px/1.3 var(--out-body,var(--font-body));color:var(--out-ink,var(--ink));white-space:nowrap`;
/** `look="herbarium"`: another look's colours and type for everything in one frame. */
const wear = (id: string) => {
  if (!/^[a-z-]+$/.test(id) || document.querySelector(`[data-af-look="${id}"]`)) return;
  document.head.append(h("link", { rel: "stylesheet", href: `/_look/${id}.frame.css`, "data-af-look": id, onload: () => dispatchEvent(new Event("af-look")), onerror: () => console.error(`af-frame: there's no look called "${id}".`) }));
};
class Frame extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" });
    const d = this.getAttribute("device") ?? "", look = this.getAttribute("look");
    if (look) wear(look);
    css(this as any, `:host{display:block;box-sizing:border-box}.f{position:relative;box-sizing:border-box;height:100%;min-height:inherit;overflow:auto;scrollbar-width:none;background:var(--bg);color:var(--ink);border-radius:min(var(--radius),14px);box-shadow:0 0 0 1px color-mix(in oklab,var(--ink) 12%,transparent),0 30px 60px -28px rgba(10,10,25,.38),0 6px 16px -8px rgba(10,10,25,.2);isolation:isolate;transform:translateZ(0)}
:host([style*="height"]) .f{container-type:size}.f{container-type:inline-size}.t{position:absolute;left:2px;bottom:calc(100% + 14px);max-width:100%;overflow:hidden;text-overflow:ellipsis;${NAME};font-size:calc(14px*min(var(--k,1),1.9))}.t small{font-size:1em;font-weight:450;color:var(--out-muted,var(--muted));margin-left:.6em}
:host(:not([rolls])) .f{touch-action:none}
:host([bare]) .f{background:none;box-shadow:none;border-radius:0}:host([alone]) .f{border-radius:0!important;box-shadow:none!important}:host([alone]) .t{display:none}
.phone .f{border-radius:54px;box-shadow:0 0 0 2px #3a3a3f,0 0 0 12px #0d0d0f,0 0 0 13px #4a4a50,0 40px 70px -26px rgba(10,10,25,.55)}.phone .t{bottom:calc(100% + 28px)}
.status{position:absolute;inset:0 0 auto;height:54px;z-index:2;pointer-events:none;display:flex;justify-content:space-between;align-items:center;padding:6px 32px 0 44px;box-sizing:border-box;font:600 17px/1 system-ui,sans-serif;color:#101014}.status[data-on=dark]{color:#fff}.status::after{content:"";position:absolute;left:50%;top:11px;width:122px;height:35px;margin-left:-61px;border-radius:99px;background:#050506}.status svg{width:74px;height:14px}.home{position:absolute;left:50%;bottom:8px;width:136px;height:5px;margin-left:-68px;border-radius:9px;background:#101014;opacity:.85;pointer-events:none;z-index:2}.home[data-on=dark]{background:#fff}
.watch .f{border-radius:46px;box-shadow:0 0 0 12px #0d0d0f,0 0 0 13px #4a4a50,0 30px 50px -20px rgba(10,10,25,.5)}.watch .t{bottom:calc(100% + 26px)}
.tablet .f{border-radius:26px;box-shadow:0 0 0 18px #0d0d0f,0 0 0 19px #4a4a50,0 50px 80px -30px rgba(10,10,25,.5)}.tablet .t{bottom:calc(100% + 34px)}
.browser{height:100%;display:flex;flex-direction:column;border-radius:16px;box-shadow:0 0 0 1px color-mix(in oklab,var(--ink) 16%,transparent),0 40px 70px -30px rgba(10,10,25,.42)}.browser .f{flex:1;min-height:0;border-radius:0 0 16px 16px;box-shadow:none}.chrome{flex:none;height:52px;box-sizing:border-box;display:flex;align-items:center;gap:9px;padding:0 20px;border-radius:16px 16px 0 0;background:color-mix(in oklab,var(--ink) 9%,var(--bg));border-bottom:1px solid var(--line)}.chrome i{width:12px;height:12px;border-radius:50%;background:color-mix(in oklab,var(--ink) 24%,var(--bg))}.chrome span{margin-left:18px;padding:6px 18px;min-width:240px;border-radius:99px;background:var(--bg);font:15px/1.3 var(--font-body);color:var(--muted)}`);
    const name = this.getAttribute("name"), note = this.getAttribute("note"), body = h("div", { class: "f", part: "screen" }, h("slot"));
    this.shadowRoot!.append(h("div", { class: d, style: "height:100%" }, name && h("div", { class: "t" }, name, note && h("small", {}, note)), d === "browser" && h("div", { class: "chrome" }, h("i"), h("i"), h("i"), h("span", {}, this.getAttribute("url") ?? "example.com")), body,
      ...(d === "phone" && !this.hasAttribute("bare") && this.getAttribute("status") !== "none" ? [h("div", { class: "status", "aria-hidden": "true" }, h("span", {}, "9:41"), s("svg", { viewBox: "0 0 74 14", fill: "currentColor" }, s("path", { d: "M0 9h3v5H0zM5 6.5h3V14H5zM10 3.5h3V14h-3zM15 0h3v14h-3z" }), s("path", { d: "M33 2.4c2.6 0 5 1 6.8 2.700l1.5-1.600A12 12 0 0 0 33 .2a12 12 0 0 0-8.3 3.300l1.5 1.600A9.8 9.8 0 0 1 33 2.400zM33 7c1.4 0 2.6.5 3.6 1.400l1.5-1.600a7.4 7.4 0 0 0-10.2 0l1.5 1.600C30.4 7.5 31.6 7 33 7zM33 14l2.2-2.400a3.2 3.2 0 0 0-4.4 0z" }), s("rect", { x: 48.5, y: 1, width: 21, height: 12, rx: 3.6, fill: "none", stroke: "currentColor", "stroke-opacity": 0.45 }), s("rect", { x: 50.5, y: 3, width: 17, height: 8, rx: 2 }), s("path", { d: "M71 5v4c1.4-.4 1.8-1.2 1.8-2S72.4 5.4 71 5z", opacity: 0.5 }))), h("div", { class: "home", "aria-hidden": "true" })] : [])));
    if (d === "phone") parsed(() => { this.clock(); setTimeout(() => this.clock(), 400); });
  }
  /** The clock at the top and the bar at the bottom are dark on a light screen and light on a dark one. */
  clock() {
    const box = this.getBoundingClientRect(), k = box.width / (this.offsetWidth || 1);
    for (const [sel, y] of [[".status", 26 * k], [".home", box.height - 10 * k]] as const) {
      const e = this.shadowRoot?.querySelector<HTMLElement>(sel); if (!e) continue;
      let c = rgb("var(--bg)", this);
      for (const q of this.querySelectorAll("*")) { const r = q.getBoundingClientRect(); if (r.width < box.width * 0.8 || r.top - box.top > y || r.bottom - box.top < y) continue; const s = getComputedStyle(q), b = s.backgroundColor, g = s.backgroundImage.match(/(?:rgba?|oklch|oklab|color)\([^)]*\)/); if (!/(, 0\)|\/ 0\)|^transparent)$/.test(b)) c = rgb(b, this); else if (g) c = rgb(g[0], this); }
      e.dataset.on = lum(c) < 0.36 ? "dark" : "light";
    }
  }
}
class Row extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" });
    css(this as any, `:host{display:block;width:1200px}h2{margin:0;font:var(--display-weight) calc(46px*var(--display-scale,1))/1.05 var(--font-display);letter-spacing:var(--display-tracking);text-wrap:balance}p{margin:14px 0 0;font:24px/1.4 var(--font-body);color:color-mix(in oklab,var(--ink) 78%,var(--bg));max-width:34em;text-wrap:pretty}`);
    const n = this.getAttribute("name"), t = this.getAttribute("note");
    this.shadowRoot!.append(...[n && h("h2", {}, n), t && h("p", {}, t)].filter(Boolean) as Node[], h("slot"));
  }
}
class Note extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" });
    css(this as any, `:host{display:block;box-sizing:border-box;padding-top:18px;border-top:4px solid var(--accent);font:24px/1.42 var(--font-body);color:var(--ink);text-wrap:pretty}::slotted(:first-child){margin-top:0}::slotted(p){margin:0 0 .7em}::slotted(h3){margin:0 0 .5em;font:var(--display-weight) 32px/1.1 var(--font-display);letter-spacing:var(--display-tracking)}`);
    this.shadowRoot!.append(h("slot"));
  }
}
class Link extends HTMLElement { connectedCallback() { this.style.display = "none"; } }
const HEAD = `:where(af-canvas)>:where([data-af-head]){margin:0;color:var(--ink)}:where(af-canvas)>:where([data-af-head="1"]){font:var(--display-weight) calc(92px*var(--display-scale,1))/1 var(--font-display);letter-spacing:var(--display-tracking);text-wrap:balance}:where(af-canvas)>:where([data-af-head="2"]){font:28px/1.4 var(--font-body);color:color-mix(in oklab,var(--ink) 78%,var(--bg));text-wrap:pretty}`;
document.head.append(h("style", { "data-af-dress": "canvas" }, HEAD));
define("af-note", Note);
define("af-link", Link);
define("af-row", Row);
define("af-frame", Frame);
define("af-canvas", Canvas);
