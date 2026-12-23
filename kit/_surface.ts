import { clamp } from "./_base.ts";

/** Panning and zooming with a mouse, a trackpad, fingers or keys. Shared by the board and the canvas. */
export class Surface {
  x = 0; y = 0; k = 1;
  private touches = new Map<number, { x: number; y: number }>();
  private gap = 0;
  private from: { x: number; y: number } | null = null;
  panning = false;
  space = false;
  constructor(private host: HTMLElement, private world: HTMLElement, private moved: () => void, private canPan: (e: PointerEvent) => boolean, private lim: [number, number] = [0.08, 4]) {
    world.dataset.zooms = "";
    host.addEventListener("wheel", (e) => {
      e.preventDefault();
      const r = host.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) this.zoom(this.k * Math.exp(-clamp(e.deltaY, -60, 60) * 0.01), e.clientX - r.left, e.clientY - r.top);
      else { this.x -= e.shiftKey ? e.deltaY : e.deltaX; this.y -= e.shiftKey ? 0 : e.deltaY; this.apply(); }
    }, { passive: false });
    host.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") {
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.touches.size === 2) { const [a, b] = [...this.touches.values()]; this.gap = Math.hypot(a.x - b.x, a.y - b.y); this.panning = true; return; }
      }
      if (e.button === 1 || this.space || canPan(e)) { this.panning = true; this.from = { x: e.clientX, y: e.clientY }; }
    });
    host.addEventListener("pointermove", (e) => {
      const t = this.touches.get(e.pointerId);
      if (this.touches.size === 2 && t) {
        const [a0, b0] = [...this.touches.values()], mid0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 };
        t.x = e.clientX; t.y = e.clientY;
        const [a, b] = [...this.touches.values()], g = Math.hypot(a.x - b.x, a.y - b.y), r = host.getBoundingClientRect(), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        this.x += mid.x - mid0.x; this.y += mid.y - mid0.y;
        this.zoom((this.k * g) / (this.gap || g), mid.x - r.left, mid.y - r.top);
        this.gap = g;
        return;
      }
      // Only a real drag takes hold of the pointer, so a click still reaches the button it was meant for.
      if (this.panning && this.from) { if (Math.hypot(e.clientX - this.from.x, e.clientY - this.from.y) < 4) return; this.x += e.clientX - this.from.x - e.movementX; this.y += e.clientY - this.from.y - e.movementY; this.from = null; try { host.setPointerCapture(e.pointerId); } catch {} host.style.cursor = "grabbing"; }
      if (this.panning) { this.x += e.movementX; this.y += e.movementY; this.apply(); }
    });
    const up = (e: PointerEvent) => { this.touches.delete(e.pointerId); if (!this.touches.size) { this.panning = false; this.from = null; host.style.cursor = ""; } };
    host.addEventListener("pointerup", up);
    host.addEventListener("pointercancel", up);
    addEventListener("keydown", (e) => { if (e.code === "Space" && !typing(e)) { this.space = true; host.style.cursor = "grab"; e.preventDefault(); } });
    addEventListener("keyup", (e) => { if (e.code === "Space") { this.space = false; host.style.cursor = ""; } });
  }
  zoom(k: number, cx = this.host.clientWidth / 2, cy = this.host.clientHeight / 2) { k = clamp(k, ...this.lim); this.x = cx - ((cx - this.x) * k) / this.k; this.y = cy - ((cy - this.y) * k) / this.k; this.k = k; this.apply(); }
  apply() { this.world.style.transform = `translate(${this.x}px,${this.y}px) scale(${this.k})`; this.moved(); }
  /** Shows a rectangle of the world, with some air around it. */
  frame(b: { x: number; y: number; w: number; h: number }, pad = 60, max = 1) { const W = this.host.clientWidth, H = this.host.clientHeight; pad = Math.min(pad, W * 0.06); this.k = clamp(Math.min((W - pad * 2) / b.w, (H - pad * 2) / b.h, max), ...this.lim); this.x = (W - b.w * this.k) / 2 - b.x * this.k; this.y = (H - b.h * this.k) / 2 - b.y * this.k; this.apply(); }
  at(e: { clientX: number; clientY: number }) { const r = this.host.getBoundingClientRect(); return { x: (e.clientX - r.left - this.x) / this.k, y: (e.clientY - r.top - this.y) / this.k }; }
}
export const typing = (e: Event) => { const t = e.composedPath()[0] as HTMLElement; return !!t?.closest?.("input,textarea,select,[contenteditable]:not([contenteditable=false])"); };
export const glyph = (d: string, extra = "") => { const t = document.createElement("template"); t.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d ? `<path d="${d}"/>` : ""}${extra}</svg>`; return t.content.firstChild as SVGElement; };
