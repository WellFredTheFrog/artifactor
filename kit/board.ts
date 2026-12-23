import { af, css, define, h, later, parsed, s } from "./_base.ts";
import { shared, type Item } from "./_shared.ts";
import { glyph, Surface, typing } from "./_surface.ts";

/** <af-board>: notes, shapes, arrows and drawings on an endless surface, moved together live. */
interface Thing extends Item { type: "note" | "text" | "box" | "round" | "diamond" | "frame" | "arrow" | "pen" | "image"; x: number; y: number; w: number; h: number; text?: string; color?: number; from?: string; to?: string; pts?: number[]; z?: number; src?: string }
const NOTE = ["#ffe27a", "#ffb8a3", "#b8e6c1", "#b5d8ff", "#dcc7ff", "#ffffff"];
const TOOLS = [["pick", "Select (V)", "M5 3l6.5 16 2.3-6.2L20 10.500z"], ["note", "Note (N)", "M5 4h14v10l-5 5H5zM14 19v-5h5"], ["text", "Text (T)", "M5 6V4h14v2M12 4v16M9 20h6"], ["box", "Shape (R)", "M4 6h16v12H4z"], ["arrow", "Arrow (A)", "M5 19L19 5M10 5h9v9"], ["pen", "Draw (P)", "M4 20c3-8 5-12 8-12s0 8 3 8 3-4 5-6"], ["frame", "Frame (F)", "M7 3v18M17 3v18M3 7h18M3 17h18"]] as const;
const uid = () => af._.newId(10);

class Board extends HTMLElement {
  private world!: HTMLElement;
  private lines!: SVGSVGElement;
  private surface!: Surface;
  private data!: ReturnType<typeof shared<Thing>>;
  private els = new Map<string, HTMLElement>();
  private sel = new Set<string>();
  private tool = "pick";
  private color = 0;
  private live = new Map<string, Partial<Thing>>();
  private marquee!: HTMLElement;
  private editing: string | null = null;
  private room: any;
  private placed = false;

  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" });
    css(this as any, `
:host{display:block;position:fixed;inset:0;overflow:hidden;background:var(--bg);color:var(--ink);font-family:var(--font-body);touch-action:none;outline:none;user-select:none;--dot:color-mix(in oklab,var(--ink) 16%,var(--bg));background-image:radial-gradient(var(--dot) 1px,transparent 1.2px);background-size:var(--g,24px) var(--g,24px);background-position:var(--gx,0) var(--gy,0)}
:host([inline]){position:relative;inset:auto;height:72vh;border:1px solid var(--line);border-radius:var(--radius)}
.world{position:absolute;left:0;top:0;transform-origin:0 0}.lines{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;z-index:1}.lines .hit{pointer-events:stroke;stroke:transparent;stroke-width:16;fill:none;cursor:pointer}
.t{position:absolute;box-sizing:border-box;display:flex;cursor:default;border-radius:4px}.t .w{flex:1;min-width:0;outline:none;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.35}
.note{padding:14px;color:#1c1a17;font-size:17px;box-shadow:0 1px 1px rgba(0,0,0,.14),0 6px 14px -8px rgba(0,0,0,.35);flex-direction:column}.note .by{font-size:11px;opacity:.62;margin-top:6px}
.text{font-size:22px;font-weight:600}.box,.round,.diamond{align-items:center;justify-content:center;text-align:center;padding:12px;font-size:17px;font-weight:550}.box{border:2px solid var(--k);background:color-mix(in oklab,var(--k) 12%,var(--bg))}.round{border:2px solid var(--k);background:color-mix(in oklab,var(--k) 12%,var(--bg));border-radius:999px}.diamond{padding:12% 20%}.diamond::before{content:"";position:absolute;inset:0;z-index:-1;background:var(--k);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);opacity:.22}
.frame{border:1.5px solid color-mix(in oklab,var(--ink) 30%,var(--bg));background:color-mix(in oklab,var(--ink) 3%,var(--bg));border-radius:10px}.frame .w{position:absolute;left:0;bottom:calc(100% + 6px);font-weight:650;font-size:20px;white-space:nowrap}
.image img{width:100%;height:100%;object-fit:contain;pointer-events:none}
.t.on{outline:2px solid var(--accent);outline-offset:3px}.grip{position:absolute;right:-9px;bottom:-9px;width:16px;height:16px;border-radius:50%;background:var(--bg);border:2px solid var(--accent);cursor:nwse-resize;display:none}.t.on .grip{display:block}
.mq{position:absolute;border:1px solid var(--accent);background:color-mix(in oklab,var(--accent) 12%,transparent);display:none}
.who{position:absolute;pointer-events:none;transition:transform .08s linear;z-index:20}.who svg{display:block;fill:var(--k);stroke:#fff;stroke-width:1.5}.who b{position:absolute;left:14px;top:15px;padding:2px 8px;border-radius:9px;background:var(--k);color:#fff;font:600 12px/1.4 system-ui;white-space:nowrap}
.tools{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);display:flex;align-items:center;gap:2px;padding:5px;border-radius:12px;background:var(--ink);color:var(--bg);z-index:30;max-width:calc(100% - 20px);box-sizing:border-box;overflow-x:auto}
.tools button{all:unset;box-sizing:border-box;flex:none;display:grid;place-items:center;width:42px;height:42px;border-radius:8px;cursor:pointer}.tools button:hover{background:color-mix(in oklab,var(--bg) 16%,transparent)}.tools button[aria-pressed=true]{background:var(--bg);color:var(--ink)}.tools button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}.tools button:disabled{opacity:.4;cursor:default}
.tools hr{flex:none;width:1px;height:26px;border:0;margin:0 5px;background:color-mix(in oklab,var(--bg) 30%,transparent)}.tools .c{width:26px;height:26px;border-radius:50%;margin:0 2px;background:var(--k)}.tools .c[aria-pressed=true]{background:var(--k);box-shadow:0 0 0 2px var(--ink),0 0 0 4px var(--bg)}
.zoom{position:absolute;right:16px;top:14px;display:flex;border-radius:8px;overflow:hidden;background:var(--surface);border:1px solid var(--line);z-index:30}.zoom button{all:unset;padding:8px 11px;font:600 13px/1 system-ui;cursor:pointer;font-variant-numeric:tabular-nums}.zoom button:hover{background:color-mix(in oklab,var(--ink) 8%,transparent)}
.ro{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);padding:9px 15px;border-radius:8px;background:var(--surface);border:1px solid var(--line);color:var(--muted);font-size:14px;white-space:nowrap}`);
    this.world = h("div", { class: "world" });
    this.lines = s("svg", { class: "lines" }) as SVGSVGElement;
    this.lines.innerHTML = '<defs><marker id="head" viewBox="0 0 10 10" refX="8.500" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1l8 4-8 4" fill="none" stroke="context-stroke" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></marker></defs><g></g>';
    this.marquee = h("div", { class: "mq" });
    this.world.append(this.lines, this.marquee);
    this.shadowRoot!.append(this.world);
    this.tabIndex = 0;
    this.surface = new Surface(this, this.world, () => { const g = 24 * this.surface.k * (this.surface.k < 0.5 ? 4 : 1); this.style.setProperty("--g", `${g}px`); this.style.setProperty("--gx", `${this.surface.x}px`); this.style.setProperty("--gy", `${this.surface.y}px`); const z = this.shadowRoot!.querySelector(".zoom .p"); if (z) z.textContent = `${Math.round(this.surface.k * 100)}%`; }, (e) => e.pointerType === "touch" && this.tool === "pick" && !this.hit(e));
    this.shadowRoot!.append(h("div", { class: "zoom" }, h("button", { "aria-label": "Zoom out", onclick: () => this.surface.zoom(this.surface.k / 1.25) }, "−"), h("button", { class: "p", title: "Show everything (1)", onclick: () => { this.whole = true; this.fit(); } }, "100%"), h("button", { "aria-label": "Zoom in", onclick: () => this.surface.zoom(this.surface.k * 1.25) }, "+")));
    const start = () => {
      let seed: Thing[] = [];
      const src = this.querySelector("script")?.textContent ?? this.textContent ?? "";
      if (src.trim()) try { seed = (JSON.parse(src) as any[]).map((t, i) => ({ id: t.id ?? `s${i}`, type: "note", x: 0, y: 0, z: i, ...size(t.type ?? "note"), ...t })); } catch (e) { console.error(`This board's starting items aren't valid JSON: ${(e as Error).message}`); }
      this.replaceChildren();
      this.data = shared<Thing>(this.getAttribute("collection") ?? "board", () => seed, () => this.draw());
      if (seed.length) { for (const t of seed) this.data.items.set(t.id, t); this.draw(); }
      this.bar();
      af.ready.then(() => { this.bar(); this.meet(); });
      new ResizeObserver(() => { if (!this.placed) this.fit(); }).observe(this);
      af.keep(() => [this.surface.x, this.surface.y, this.surface.k], ([x, y, k]: number[]) => { this.placed = true; Object.assign(this.surface, { x, y, k }); this.surface.apply(); });
    };
    parsed(start);
    this.addEventListener("pointerdown", (e) => this.down(e));
    this.addEventListener("dblclick", (e) => { const t = this.hit(e); if (t && this.can) this.edit(t); else if (this.can && !t) { const p = this.surface.at(e); this.make({ type: "note", x: p.x - 90, y: p.y - 90, ...size("note") }, true); } });
    addEventListener("keydown", (e) => this.key(e));
    addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/")); if (f && this.can) this.picture(f); });
    this.addEventListener("dragover", (e) => e.preventDefault());
    this.addEventListener("drop", (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files ?? [])].find((x) => x.type.startsWith("image/")); if (f && this.can) this.picture(f, this.surface.at(e)); });
  }
  private get can() { return !!this.data?.canWrite; }
  private hit(e: Event) { return (e.composedPath().find((n) => (n as HTMLElement).dataset?.id) as HTMLElement | undefined)?.dataset.id ?? null; }
  private get(id: string): Thing | undefined { const t = this.data.items.get(id); return t && { ...t, ...this.live.get(id) }; }

  private bar() {
    this.shadowRoot!.querySelector(".tools,.ro")?.remove();
    if (!this.can) { this.shadowRoot!.append(h("div", { class: "ro" }, "You can look around. Ask the owner if you'd like to add things.")); return; }
    const b = (id: string, label: string, icon: Node, fn: () => void, on = false) => h("button", { id, title: label, "aria-label": label, "aria-pressed": String(on), onclick: fn }, icon);
    this.shadowRoot!.append(h("div", { class: "tools", role: "toolbar", "aria-label": "Board" }, ...TOOLS.map(([id, label, d]) => b(id, label, glyph(d), () => this.use(id), this.tool === id)), h("hr"), ...NOTE.map((c, i) => { const x = h("button", { class: "c", "aria-label": `Colour ${i + 1}`, "aria-pressed": String(this.color === i), onclick: () => { this.color = i; if (this.sel.size) this.data.run([...this.sel].map((id) => ({ id, set: { color: i } }))); this.bar(); } }); x.style.setProperty("--k", c); return x; }), h("hr"), b("undo", "Undo (Ctrl+Z)", glyph("M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10"), () => this.data.undo())));
  }
  private use(t: string) { this.tool = t; this.style.cursor = t === "pick" ? "" : "crosshair"; this.bar(); }

  private draw() {
    const items = [...this.data.items.values()].sort((a, b) => (a.type === "frame" ? 0 : 1) - (b.type === "frame" ? 0 : 1) || (a.z ?? 0) - (b.z ?? 0));
    const seen = new Set<string>();
    items.forEach((raw, i) => {
      const t = this.get(raw.id)!;
      if (t.type === "arrow" || t.type === "pen") return;
      seen.add(t.id);
      let el = this.els.get(t.id);
      if (!el) { el = h("div", { "data-id": t.id }, h("div", { class: "w" }), h("div", { class: "grip", "data-grip": "" })); this.els.set(t.id, el); this.world.append(el); }
      el.className = `t ${t.type}${this.sel.has(t.id) ? " on" : ""}`;
      el.style.cssText = `left:${t.x}px;top:${t.y}px;width:${t.w}px;${t.type === "text" ? "" : `${t.type === "note" ? "min-height" : "height"}:${t.h}px;`}z-index:${t.type === "frame" ? 0 : i + 2};--k:${`var(--c${((t.color ?? 0) % 8) + 1})`};${t.type === "note" ? `background:${NOTE[(t.color ?? 0) % NOTE.length]}` : ""}`;
      const w = el.firstElementChild as HTMLElement;
      if (this.editing !== t.id && w.textContent !== (t.text ?? "")) w.textContent = t.text ?? "";
      if (t.type === "image" && !el.querySelector("img")) el.prepend(h("img", { src: t.src ?? "", alt: t.text ?? "" }));
    });
    for (const [id, el] of this.els) if (!seen.has(id)) { el.remove(); this.els.delete(id); }
    const g = this.lines.querySelector("g")!;
    g.replaceChildren(...items.flatMap((raw) => {
      const t = this.get(raw.id)!, on = this.sel.has(t.id), stroke = on ? "var(--accent)" : "color-mix(in oklab,var(--ink) 78%,var(--bg))";
      if (t.type === "pen") { const p = t.pts ?? []; let d = ""; for (let i = 0; i < p.length; i += 2) d += `${i ? "L" : "M"}${p[i] + t.x} ${p[i + 1] + t.y}`; return [s("path", { d, fill: "none", stroke: on ? "var(--accent)" : t.color ? `var(--c${(t.color % 8) + 1})` : "var(--ink)", "stroke-width": 3.5, "stroke-linecap": "round", "stroke-linejoin": "round" }), s("path", { d, class: "hit", "data-id": t.id })]; }
      if (t.type !== "arrow") return [];
      const [a, b] = this.ends(t), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = `M${a.x} ${a.y}L${b.x} ${b.y}`;
      const kids: Node[] = [s("path", { d, fill: "none", stroke, "stroke-width": 2.2, "marker-end": "url(#head)" }), s("path", { d, class: "hit", "data-id": t.id })];
      if (t.text) kids.push(s("text", { x: mx, y: my + 5, "text-anchor": "middle", style: "font:550 15px var(--font-body);fill:var(--ink);paint-order:stroke;stroke:var(--bg);stroke-width:7px" }, t.text));
      return kids;
    }));
    const u = this.shadowRoot!.getElementById("undo") as HTMLButtonElement | null;
    if (u) u.disabled = !this.data.canUndo;
    if (!this.placed && items.length && this.clientWidth) this.fit();
  }
  /** Arrows tied to things stop at their edges and follow them around. */
  private ends(t: Thing) {
    const box = (id?: string) => { const o = id ? this.get(id) : undefined; if (!o) return null; const el = this.els.get(o.id); return { x: o.x, y: o.y, w: o.w, h: Math.max(o.type === "text" ? 0 : o.h, el?.offsetHeight ?? 0) }; };
    const A = box(t.from), B = box(t.to), ca = A ? { x: A.x + A.w / 2, y: A.y + A.h / 2 } : { x: t.x, y: t.y }, cb = B ? { x: B.x + B.w / 2, y: B.y + B.h / 2 } : { x: t.x + t.w, y: t.y + t.h };
    const edge = (b: any, c: any, o: any) => { if (!b) return c; const dx = o.x - c.x, dy = o.y - c.y, k = Math.min(dx ? (b.w / 2 + 7) / Math.abs(dx) : 9e9, dy ? (b.h / 2 + 7) / Math.abs(dy) : 9e9); return k < 1 ? { x: c.x + dx * k, y: c.y + dy * k } : c; };
    return [edge(A, ca, cb), edge(B, cb, ca)];
  }
  fit() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const t of this.data?.items.values() ?? []) { if (t.type === "arrow" && (t.from || t.to)) continue; const hh = Math.max(t.h || 0, this.els.get(t.id)?.offsetHeight ?? 0); x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y - (t.type === "frame" ? 34 : 0)); x1 = Math.max(x1, t.x + t.w); y1 = Math.max(y1, t.y + hh); }
    if (x0 === Infinity) { x0 = y0 = -300; x1 = y1 = 300; }
    this.placed = this.clientWidth > 0;
    this.surface.frame({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 + 60 / this.surface.k }, 56, 1.1);
    // On a phone the whole board is too small to read, so begin at its top left corner instead.
    if (this.clientWidth < 600 && this.surface.k < 0.45 && !this.whole) this.surface.frame({ x: x0, y: y0, w: this.clientWidth / 0.72, h: this.clientHeight / 0.72 }, 14, 0.7);
    this.whole = false;
  }
  private whole = false;
  private make(t: Omit<Thing, "id">, edit = false) { const id = uid(); this.data.run([{ id, add: { color: this.color, z: Date.now() % 1e10, ...t, id } as Thing }]); this.sel = new Set([id]); this.draw(); if (edit) this.edit(id); return id; }

  private down(e: PointerEvent) {
    if (e.button || this.surface.space || (e.composedPath() as Element[]).some((x) => x.matches?.(".tools,.zoom"))) return;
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
      const d = size(kind);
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
    const next = (p: { x: number; y: number }) => { const dx = Math.round(p.x - p0.x), dy = Math.round(p.y - p0.y); for (const [i, t] of was) this.live.set(i, grip ? (i === id ? { w: Math.max(40, t.w + dx), h: Math.max(30, t.h + dy) } : {}) : { x: Math.round(t.x + dx), y: Math.round(t.y + dy) }); };
    drag((p) => { next(p); this.draw(); this.room?.set({ drag: Object.fromEntries([...this.live].slice(0, 20)) }); }, (_, moved) => { const ops = [...this.live].filter(([, v]) => Object.keys(v).length).map(([i, set]) => ({ id: i, set })); this.live.clear(); if (moved && ops.length) this.data.run(ops); this.room?.set({ drag: null }); });
  }
  private box(a: { x: number; y: number }, b: { x: number; y: number }) { Object.assign(this.marquee.style, { display: "block", left: `${Math.min(a.x, b.x)}px`, top: `${Math.min(a.y, b.y)}px`, width: `${Math.abs(a.x - b.x)}px`, height: `${Math.abs(a.y - b.y)}px` }); }

  private edit(id: string) {
    const t = this.get(id);
    if (!t || !this.can || t.type === "pen") return;
    if (t.type === "arrow") { const v = prompt("Label", t.text ?? ""); if (v !== null) this.data.run([{ id, set: { text: v } }]); return; }
    const w = this.els.get(id)?.querySelector<HTMLElement>(".w");
    if (!w) return;
    this.editing = id;
    w.contentEditable = "plaintext-only";
    w.style.userSelect = "text";
    w.focus();
    getSelection()?.selectAllChildren(w);
    w.onblur = () => this.done();
  }
  private done() {
    const id = this.editing, w = id && this.els.get(id)?.querySelector<HTMLElement>(".w");
    this.editing = null;
    if (!id || !w) return;
    w.onblur = null;
    w.removeAttribute("contenteditable");
    w.style.userSelect = "";
    const text = w.innerText.replace(/\n$/, ""), t = this.data.items.get(id);
    if (t && !text.trim() && t.type === "text") this.data.run([{ id, set: null }]);
    else if (t && text !== (t.text ?? "")) this.data.run([{ id, set: { text } }]);
  }
  private key(e: KeyboardEvent) {
    if (e.key === "Escape") { if (this.editing) { this.done(); this.focus(); } else { this.sel.clear(); this.use("pick"); this.draw(); } return; }
    if (typing(e)) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (mod && k === "z") { e.preventDefault(); e.shiftKey ? this.data.redo() : this.data.undo(); return; }
    if (mod && k === "a") { e.preventDefault(); this.sel = new Set(this.data.items.keys()); return this.draw(); }
    if (mod && k === "d" && this.can) { e.preventDefault(); const ops = [...this.sel].map((i) => ({ id: uid(), add: { ...this.get(i)! } })); ops.forEach((o) => { o.add.id = o.id; o.add.x += 24; o.add.y += 24; }); if (ops.length) this.data.run(ops); this.sel = new Set(ops.map((o) => o.id)); return this.draw(); }
    if (mod) return;
    if (k === "1" || k === "0") { this.whole = true; return this.fit(); }
    if (!this.can) return;
    if ((k === "delete" || k === "backspace") && this.sel.size) { e.preventDefault(); const gone = new Set(this.sel); for (const t of this.data.items.values()) if (t.type === "arrow" && ((t.from && gone.has(t.from)) || (t.to && gone.has(t.to)))) gone.add(t.id); this.sel.clear(); return void this.data.run([...gone].map((id) => ({ id, set: null }))); }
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
const size = (t: string) => ({ note: { w: 180, h: 180 }, text: { w: 320, h: 32 }, box: { w: 190, h: 90 }, round: { w: 190, h: 90 }, diamond: { w: 200, h: 140 }, frame: { w: 640, h: 440 }, arrow: { w: 160, h: 0 } })[t] ?? { w: 180, h: 120 };
define("af-board", Board);
