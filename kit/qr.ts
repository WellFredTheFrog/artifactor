import { af, css, define, h, lum, measure, parsed, rgb, s } from "./_base.ts";
import { code } from "./_qr.ts";

/**
 * <af-qr>: a code people point a phone at. Without `value` it opens this page.
 * <af-qr label="Join on your phone"> adds the words under it; `address` writes the address out as well.
 */
class Qr extends HTMLElement {
  static observedAttributes = ["value", "label", "address"];
  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      measure();
      css(this as any, `:host{display:inline-block;width:240px;max-width:100%;color:var(--ink);font-family:var(--font-body);text-align:center;vertical-align:top}svg{display:block;width:100%;height:auto;border-radius:min(var(--radius),20px)}b,span{display:block;text-wrap:balance}b{margin-top:.7em;font-weight:650;line-height:1.25}span{margin-top:.25em;font-size:max(.85em,13px);line-height:1.35;color:var(--muted);overflow-wrap:anywhere}.err{padding:14px 16px;border:1px dashed var(--bad);border-radius:6px;color:var(--bad);text-align:left}`);
      af?.onTheme?.(() => this.draw());
    }
    parsed(() => this.draw());
  }
  attributeChangedCallback() { if (this.shadowRoot) this.draw(); }
  private draw() {
    const to = this.getAttribute("value") || af?.url || location.href, label = this.getAttribute("label"), kids: Node[] = [];
    try {
      // Dark on light whatever the page wears, or some cameras won't read it.
      const m = code(to), n = m.length, a = rgb("var(--bg)", this), b = rgb("var(--ink)", this), light = lum(a) > lum(b) ? a : b, dark = light === a ? b : a, far = (lum(light) + 0.05) / (lum(dark) + 0.05), tone = (c: number[]) => `rgb(${c.slice(0, 3).map((x) => Math.round(x)).join(" ")})`, pale = far > 7 && lum(light) > 0.6 ? tone(light) : "#fff", ink = far > 7 && lum(light) > 0.6 ? tone(dark) : "#14161a", acc = rgb("var(--accent)", this), eye = (lum(rgb(pale, this)) + 0.05) / (lum(acc) + 0.05) > 4.5 ? tone(acc) : ink;
      const corner = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
      // Neighbours run together into soft-ended strokes, which read as well as squares and look less like noise.
      let d = ""; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x] && !corner(x, y)) { const t = y && m[y - 1][x] && !corner(x, y - 1), u = y < n - 1 && m[y + 1][x] && !corner(x, y + 1), l = x && m[y][x - 1] && !corner(x - 1, y), r = x < n - 1 && m[y][x + 1] && !corner(x + 1, y), q = (off: unknown) => (off ? 0 : 0.42), [p1, p2, p3, p4] = [q(t || l), q(t || r), q(u || r), q(u || l)]; d += `M${x + p1} ${y}H${x + 1 - p2}${p2 ? `a${p2} ${p2} 0 0 1 ${p2} ${p2}` : ""}V${y + 1 - p3}${p3 ? `a${p3} ${p3} 0 0 1 ${-p3} ${p3}` : ""}H${x + p4}${p4 ? `a${p4} ${p4} 0 0 1 ${-p4} ${-p4}` : ""}V${y + p1}${p1 ? `a${p1} ${p1} 0 0 1 ${p1} ${-p1}` : ""}z`; }
      const eyes = [[0, 0], [n - 7, 0], [0, n - 7]].flatMap(([x, y]) => [s("rect", { x: x + 0.5, y: y + 0.5, width: 6, height: 6, rx: 1.7, fill: "none", stroke: ink, "stroke-width": 1 }), s("rect", { x: x + 2, y: y + 2, width: 3, height: 3, rx: 0.8, fill: eye })]);
      kids.push(s("svg", { viewBox: `-3.5 -3.5 ${n + 7} ${n + 7}`, role: "img", "aria-label": `${label ? `${label}. ` : ""}Code to scan: opens ${to}` }, s("rect", { x: -3.5, y: -3.5, width: n + 7, height: n + 7, fill: pale }), s("path", { d, fill: ink }), ...eyes));
    } catch (e) { kids.push(h("div", { class: "err" }, `This code can't be drawn: ${(e as Error).message}.`)); }
    if (label) kids.push(h("b", {}, label));
    if (this.hasAttribute("address")) kids.push(h("span", {}, to.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")));
    this.shadowRoot!.replaceChildren(...kids);
  }
}
define("af-qr", Qr);
