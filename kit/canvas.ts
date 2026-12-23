import { af, css, define, h, parsed } from "./_base.ts";
import { Surface, typing } from "./_surface.ts";

/** <af-canvas> of <af-frame>s: live screens at true size, laid out in rows, on a surface you can move around. */
class Canvas extends HTMLElement {
  private surface!: Surface;
  private world!: HTMLElement;
  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" });
    css(this as any, `:host{display:block;position:fixed;inset:0;overflow:hidden;background:color-mix(in oklab,var(--ink) 9%,var(--bg));touch-action:none;outline:none}:host([inline]){position:relative;inset:auto;height:70vh}
.world{position:absolute;left:0;top:0;transform-origin:0 0}.hud{position:absolute;right:14px;bottom:14px;display:flex;background:var(--ink);color:var(--bg);border-radius:8px;font:600 13px/1 system-ui;overflow:hidden}.hud button{all:unset;padding:11px 13px;cursor:pointer;font-variant-numeric:tabular-nums}.hud button:hover{background:color-mix(in oklab,var(--bg) 18%,transparent)}.hud button:focus-visible{outline:2px solid var(--bg);outline-offset:-3px}`);
    this.world = h("div", { class: "world" }, h("slot"));
    const pct = h("button", { title: "Fit everything (1)", onclick: () => this.fit() }, "Fit");
    this.shadowRoot!.append(this.world, h("div", { class: "hud" }, h("button", { "aria-label": "Zoom out", onclick: () => this.surface.zoom(this.surface.k / 1.25) }, "−"), pct, h("button", { "aria-label": "Zoom in", onclick: () => this.surface.zoom(this.surface.k * 1.25) }, "+")));
    this.surface = new Surface(this, this.world, () => { pct.textContent = `${Math.round(this.surface.k * 100)}%`; this.style.setProperty("--k", String(1 / this.surface.k)); }, (e) => !(e.target as Element).closest?.("af-frame") || e.altKey);
    this.tabIndex = 0;
    addEventListener("keydown", (e) => { if (typing(e) || e.metaKey || e.ctrlKey) return; if (e.key === "1" || e.key === "0") this.fit(); if (e.key === "+" || e.key === "=") this.surface.zoom(this.surface.k * 1.25); if (e.key === "-") this.surface.zoom(this.surface.k / 1.25); });
    parsed(() => { this.lay(); this.fit(); new ResizeObserver(() => this.fit()).observe(this); af?.keep?.(() => [this.surface.x, this.surface.y, this.surface.k], ([x, y, k]: number[]) => { Object.assign(this.surface, { x, y, k }); this.surface.apply(); }); });
  }
  private box = { x: 0, y: 0, w: 1, h: 1 };
  private lay() {
    const rows = new Map<string, HTMLElement[]>();
    for (const f of this.querySelectorAll<HTMLElement>(":scope>af-frame")) { const r = f.getAttribute("row") ?? "1"; (rows.get(r) ?? (rows.set(r, []), rows.get(r)!)).push(f); }
    let y = 0, w = 0;
    for (const [, fs] of [...rows].sort((a, b) => Number(a[0]) - Number(b[0]))) {
      let x = 0, tall = 0;
      for (const f of fs) { const fw = Number(f.getAttribute("width")) || 390, fh = Number(f.getAttribute("height")) || f.scrollHeight; f.style.cssText += `;position:absolute;left:${x}px;top:${y + 48}px;width:${fw}px;height:${fh}px`; x += fw + 80; tall = Math.max(tall, fh); }
      w = Math.max(w, x - 80); y += tall + 140;
    }
    this.box = { x: 0, y: 0, w, h: y - 92 };
  }
  fit() { this.surface.frame(this.box, 50, 1); }
}
class Frame extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" });
    css(this as any, `:host{display:block;box-sizing:border-box;container-type:size}.f{position:absolute;inset:0;overflow:auto;background:var(--bg);color:var(--ink);border-radius:min(var(--radius),12px);box-shadow:0 0 0 1px var(--line)}.t{position:absolute;left:0;bottom:calc(100% + 8px*var(--k,1));font:600 13px/1.3 system-ui,sans-serif;color:var(--ink);white-space:nowrap;transform:scale(var(--k,1));transform-origin:0 100%;max-width:calc(100%/var(--k,1));overflow:hidden;text-overflow:ellipsis}`);
    this.shadowRoot!.append(h("div", { class: "t" }, this.getAttribute("name") ?? ""), h("div", { class: "f" }, h("slot")));
  }
}
define("af-frame", Frame);
define("af-canvas", Canvas);
