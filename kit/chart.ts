import { css, define, h, parsed, s } from "./_base.ts";

/** <af-chart>: one element, one JSON object, a chart that reads well on any screen and in any brand. */
interface Series { name: string; values: (number | null)[]; quiet?: boolean; dash?: boolean; color?: string }
interface Data { x?: (string | number)[]; series?: Series[]; values?: any[]; points?: { x: number; y: number; r?: number; label?: string; group?: string }[]; rows?: string[]; cols?: string[]; mark?: Mark | Mark[]; note?: string; labels?: string[] }
interface Mark { y?: number; x?: string | number; label?: string }

const text = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
const DAY = 86400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "0,0" "0.0" "0%" "$0.0a" and "0a": a prefix, a pattern, an optional a (short scale) or %, a suffix. */
export function format(f: string | null) {
  const m = (f ?? "").match(/^([^0#]*)(0,0|0)(\.0+)?(a)?(%)?(.*)$/);
  return (v: number | null | undefined, axis = false): string => {
    if (v === null || v === undefined || Number.isNaN(v)) return "–";
    if (!m) { const a = Math.abs(v); return a >= 1e4 && axis ? short(v) : v.toLocaleString("en", { maximumFractionDigits: a < 10 ? 2 : a < 100 ? 1 : 0 }); }
    const [, pre, , dec, abbr, pct, post] = m, d = dec ? dec.length - 1 : 0, neg = v < 0 ? "−" : "", n = Math.abs(pct ? v * 100 : v);
    const body = abbr ? short(n, d) : n.toLocaleString("en", { minimumFractionDigits: axis && Number.isInteger(n) ? 0 : d, maximumFractionDigits: d });
    return `${neg}${pre}${body}${pct ?? ""}${post}`;
  };
}
const short = (v: number, d = 1) => { const a = Math.abs(v), [k, u] = a >= 1e9 ? [1e9, "B"] : a >= 1e6 ? [1e6, "M"] : a >= 1e3 ? [1e3, "K"] : [1, ""]; return `${Number((v / k).toFixed(u ? d : Math.min(d, 2))).toLocaleString("en")}${u}`; };
export function ticks(lo: number, hi: number, n: number) {
  if (lo === hi) hi = lo + 1;
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw - 1e-12)!;
  const a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step, out: number[] = [];
  for (let v = a; v <= b + step / 2; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

class Chart extends HTMLElement {
  static observedAttributes = ["type", "label", "unit", "height", "format", "min", "max"];
  private value: Data | null = null;
  private box!: HTMLElement;
  private size = 0;
  private drawn = false;
  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      css(this as any, `
:host{display:block;position:relative;font-family:var(--font-body);color:var(--ink);font-size:13px;line-height:1.35;contain:inline-size}
:host([type=spark]){display:inline-block;width:120px;vertical-align:middle}
.key{display:flex;flex-wrap:wrap;gap:4px 18px;margin:0 0 10px;padding:0;list-style:none;color:var(--ink)}
.key li{display:flex;align-items:center;gap:7px}.key i{width:14px;height:3px;border-radius:2px;background:var(--k);flex:none}.key.block i{width:10px;height:10px;border-radius:3px}.key .q{color:var(--muted)}
svg{display:block;width:100%;overflow:visible;touch-action:pan-y}svg text{font:inherit;fill:var(--muted);font-variant-numeric:tabular-nums}svg text.strong{fill:var(--ink);font-weight:600}
svg:focus-visible{outline:2px solid var(--accent);outline-offset:4px;border-radius:4px}
.tip{position:absolute;z-index:3;pointer-events:none;min-width:110px;max-width:260px;padding:9px 12px;border-radius:min(var(--radius),8px);background:var(--ink);color:var(--bg);font-size:13px;opacity:0;transition:opacity .1s;left:0;top:0}
.tip b{display:block;font-weight:600;margin-bottom:3px}.tip div{display:flex;justify-content:space-between;gap:16px;font-variant-numeric:tabular-nums}.tip span{display:flex;align-items:center;gap:6px}.tip i{width:8px;height:8px;border-radius:2px;background:var(--k);box-shadow:0 0 0 1px color-mix(in srgb,var(--bg) 40%,transparent)}
.note{margin:8px 0 0;color:var(--muted);max-width:70ch}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.err{padding:14px 16px;border:1px dashed var(--bad);border-radius:6px;color:var(--bad)}`);
      this.box = h("div");
      this.shadowRoot!.append(this.box);
      new ResizeObserver((e) => { const w = Math.round(e[0].contentRect.width); if (w && w !== this.size) { this.size = w; this.draw(); } }).observe(this);
    }
    parsed(() => { if (!this.value) this.read(); this.draw(); });
  }
  attributeChangedCallback() { if (this.drawn) this.draw(); }
  get data() { return this.value; }
  set data(d: Data | null) { this.value = d; this.draw(); }
  private problem = "";
  private read() {
    const src = (this.querySelector("script,template") as any)?.textContent || (this.querySelector("template")?.content.textContent ?? "") || this.textContent || "";
    if (!src.trim()) return;
    try { this.value = JSON.parse(src); this.replaceChildren(); } catch (e) { this.problem = `This chart's data isn't valid JSON: ${(e as Error).message}`; }
  }
  private color(i: number, sr?: Series) { return sr?.color ?? (sr?.quiet ? "color-mix(in oklab,var(--muted) 65%,var(--bg))" : `var(--c${i + 1})`); }

  private draw() {
    if (!this.shadowRoot || !this.isConnected) return;
    const w = this.size || this.clientWidth, d = this.value, type = this.getAttribute("type") ?? "line";
    if (!d) { if (this.problem) this.box.replaceChildren(h("div", { class: "err", role: "alert" }, this.problem)); return; }
    if (!w) return;
    this.drawn = true;
    const cs = getComputedStyle(this);
    text.font = `400 13px ${cs.fontFamily}`;
    const names = (d.series ?? []).filter((x) => x.name);
    if ((d.series?.length ?? 0) > 8) return this.box.replaceChildren(h("div", { class: "err" }, "A chart can show up to eight series. Group the rest as Other, or draw several small charts."));
    const kids: Node[] = [];
    if (names.length > 1 && type !== "spark" && type !== "donut") kids.push(h("ul", { class: `key${/bar|stack/.test(type) ? " block" : ""}`, "aria-hidden": "true" }, ...names.map((n) => { const li = h("li", n.quiet ? { class: "q" } : {}, h("i"), n.name); li.style.setProperty("--k", this.color(d.series!.indexOf(n), n)); return li; })));
    const groups = [...new Set((d.points ?? []).map((p) => p.group).filter(Boolean))] as string[];
    if (groups.length > 1) kids.push(h("ul", { class: "key block", "aria-hidden": "true" }, ...groups.map((g, i) => { const li = h("li", {}, h("i"), g); li.style.setProperty("--k", `var(--c${i + 1})`); return li; })));
    const tip = h("div", { class: "tip", "aria-hidden": "true" });
    const H = Number(this.getAttribute("height")) || (type === "spark" ? 32 : type === "hbar" ? 0 : type === "donut" ? 220 : clampH(w));
    const g = type === "hbar" ? this.hbar(d, w, tip) : type === "donut" ? this.donut(d, w, H, tip) : type === "scatter" ? this.scatter(d, w, H, tip, groups) : type === "heat" ? this.heat(d, w, tip) : this.cartesian(d, w, H, type, tip);
    const label = this.getAttribute("label") ?? "Chart";
    g.setAttribute("role", "img");
    g.setAttribute("aria-label", label);
    kids.push(g, tip);
    if (d.note) kids.push(h("p", { class: "note" }, d.note));
    if (type !== "spark") kids.push(this.table(d, label));
    this.box.replaceChildren(...kids);
  }

  private table(d: Data, label: string) {
    const f = format(this.getAttribute("format"));
    const rows: string[][] = d.points ? [["", "x", "y"], ...d.points.map((p) => [p.label ?? p.group ?? "", String(p.x), String(p.y)])] : d.rows ? [["", ...(d.cols ?? [])], ...d.rows.map((r, i) => [r, ...(d.values as number[][])[i].map((v) => f(v))])] : [["", ...(d.series ?? []).map((x) => x.name || label)], ...(d.x ?? d.labels ?? []).map((x, i) => [String(x), ...(d.series ?? [{ name: "", values: d.values ?? [] } as Series]).map((sr) => f(sr.values[i]))])];
    return h("table", { class: "sr" }, h("caption", {}, label), ...rows.slice(0, 400).map((r, i) => h("tr", {}, ...r.map((c, j) => h(i && j ? "td" : "th", {}, c)))));
  }
  private show(tip: HTMLElement, x: number, y: number, w: number, title: string, rows: { name?: string; value: string; color?: string }[]) {
    tip.replaceChildren(h("b", {}, title), ...rows.map((r) => { const i = r.color ? h("i") : null; i?.style.setProperty("--k", r.color!); return h("div", {}, h("span", {}, i, r.name ?? ""), h("span", {}, r.value)); }));
    tip.style.opacity = "1";
    const top = (this.shadowRoot!.querySelector("svg") as SVGElement).getBoundingClientRect().top - this.getBoundingClientRect().top;
    const tw = tip.offsetWidth, left = x + 14 + tw > w ? x - 14 - tw : x + 14;
    tip.style.transform = `translate(${Math.max(0, left)}px,${Math.max(0, top + y - tip.offsetHeight / 2)}px)`;
  }

  private cartesian(d: Data, W: number, H: number, type: string, tip: HTMLElement) {
    const spark = type === "spark", bars = type === "bar" || type === "stack", stack = type === "stack" || (type === "area" && (d.series?.length ?? 0) > 1);
    const xs = d.x ?? (d.series?.[0].values ?? d.values ?? []).map((_, i) => i + 1);
    const series: Series[] = d.series ?? [{ name: this.getAttribute("label") ?? "", values: (d.values as number[]) ?? [] }];
    const fmt = format(this.getAttribute("format")), marks = ([] as Mark[]).concat(d.mark ?? []);
    const sums = xs.map((_, i) => series.reduce((n, sr) => n + Math.max(0, sr.values[i] ?? 0), 0));
    const every = stack ? sums : series.flatMap((sr) => sr.values.filter((v): v is number => v !== null));
    const lo0 = this.hasAttribute("min") ? Number(this.getAttribute("min")) : bars || type === "area" ? Math.min(0, ...every) : Math.min(...every, ...marks.flatMap((m) => m.y ?? []));
    const hi0 = this.hasAttribute("max") ? Number(this.getAttribute("max")) : Math.max(...every, ...marks.flatMap((m) => m.y ?? []));
    // Lines start at zero unless that would flatten them.
    const lo = !this.hasAttribute("min") && lo0 > 0 && lo0 < hi0 * 0.45 ? 0 : lo0;
    const yt = spark ? [lo0, hi0] : ticks(lo, hi0, Math.max(3, Math.round(H / 64)));
    const y0 = yt[0], y1 = yt.at(-1)!, unit = this.getAttribute("unit");
    const lab = yt.map((t) => fmt(t, true));
    const wide = (t: string) => text.measureText(t).width;
    const ends = !spark && !bars && !stack && series.length > 1 && series.length <= 4 && W > 520;
    const L = spark ? 2 : Math.ceil(Math.max(...lab.map(wide))) + 12, R = spark ? 4 : ends ? Math.min(140, Math.max(...series.map((x) => wide(x.name))) + 16) : 10, T = spark ? 4 : unit ? 26 : 12, B = spark ? 4 : 28;
    const iw = W - L - R, ih = H - T - B;
    const time = xs.length > 1 && xs.every((x) => /^\d{4}-\d\d(-\d\d)?/.test(String(x)));
    const at = time ? xs.map((x) => Date.parse(String(x).length === 7 ? `${x}-01` : String(x))) : null;
    const band = iw / Math.max(1, xs.length);
    const X = (i: number) => L + (bars ? band * (i + 0.5) : at ? ((at[i] - at[0]) / (at.at(-1)! - at[0] || 1)) * iw : xs.length === 1 ? iw / 2 : (i / (xs.length - 1)) * iw);
    const Y = (v: number) => T + ih - ((v - y0) / (y1 - y0 || 1)) * ih;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, height: H }) as SVGSVGElement;

    if (!spark) {
      yt.forEach((t, i) => svg.append(s("line", { x1: L, x2: W - R, y1: Y(t), y2: Y(t), stroke: t === 0 && y0 < 0 ? "var(--muted)" : "var(--line)", "stroke-width": 1, "shape-rendering": "crispEdges" }), s("text", { x: L - 8, y: Y(t) + 4, "text-anchor": "end" }, lab[i])));
      if (unit) svg.append(s("text", { x: 0, y: 11 }, unit));
      for (const [i, t] of this.xticks(xs, at, iw, wide)) svg.append(s("text", { x: X(i), y: H - 7, "text-anchor": !bars && i === 0 ? "start" : !bars && i === xs.length - 1 ? "end" : "middle" }, t));
    }
    if (bars) {
      const n = stack ? 1 : series.length, bw = Math.min(24, (band * 0.72 - (n - 1) * 2) / n), gw = bw * n + 2 * (n - 1);
      xs.forEach((_, i) => {
        let base = 0;
        series.forEach((sr, k) => {
          const v = sr.values[i];
          if (v === null || v === undefined || (!v && stack)) return;
          const x = X(i) - gw / 2 + (stack ? 0 : k * (bw + 2)), a = Y(stack ? base : Math.max(0, y0)), b = Y(stack ? base + v : v);
          const top = !stack || !series.slice(k + 1).some((z) => (z.values[i] ?? 0) > 0);
          if (stack) base += v;
          svg.append(s("path", { d: bar(x, a, bw, b, top ? Math.min(4, bw / 2) : 0, stack && k > 0 ? 2 : 0), fill: this.color(k, sr), "data-i": i }));
        });
      });
      if (n === 1 && xs.length <= 12 && band > 34) { const all = stack ? sums : series[0].values; const top = Math.max(...(all as number[])); all.forEach((v, i) => { if (v === top || all.length <= 6) svg.append(s("text", { class: "strong", x: X(i), y: Y(Math.max(0, v ?? 0)) - 6, "text-anchor": "middle" }, fmt(v))); }); }
    } else {
      const under = xs.map(() => 0);
      const shapes = series.map((sr, k) => {
        const pts = sr.values.map((v, i) => (v === null || v === undefined ? null : [X(i), Y(stack ? (under[i] += v) : v), Y(stack ? under[i] - v : Math.max(y0, 0))]));
        return { sr, k, pts };
      });
      for (const { sr, k, pts } of shapes.reverse()) {
        const runs: number[][][] = []; let cur: number[][] = [];
        for (const p of pts) if (p) cur.push(p); else if (cur.length) { runs.push(cur); cur = []; }
        if (cur.length) runs.push(cur);
        for (const r of runs) {
          const line = r.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");
          if (type === "area" || spark) svg.append(s("path", { d: `${line}${[...r].reverse().map((p) => `L${p[0].toFixed(1)} ${(spark ? H - 2 : p[2]).toFixed(1)}`).join("")}Z`, fill: this.color(k, sr), opacity: stack ? 0.28 : 0.1 }));
          svg.append(s("path", { d: line, fill: "none", stroke: this.color(k, sr), "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round", "stroke-dasharray": sr.dash ? "5 5" : null }));
          if (r.length === 1) svg.append(s("circle", { cx: r[0][0], cy: r[0][1], r: 4, fill: this.color(k, sr) }));
        }
        const last = pts.findLast((p) => p);
        if (last && (spark || !stack)) svg.append(s("circle", { cx: last[0], cy: last[1], r: spark ? 3 : 4, fill: this.color(k, sr), stroke: "var(--bg)", "stroke-width": 2 }));
      }
      if (ends) { const spots = series.map((sr, k) => ({ k, sr, y: Y(sr.values.findLast((v) => v !== null) ?? 0) })).sort((a, b) => a.y - b.y); for (let i = 1; i < spots.length; i++) spots[i].y = Math.max(spots[i].y, spots[i - 1].y + 16); const spill = (spots.at(-1)?.y ?? 0) - (T + ih); if (spill > 0) spots.forEach((p) => (p.y -= spill)); for (const p of spots) svg.append(s("text", { x: W - R + 10, y: p.y + 4, class: p.sr.quiet ? "" : "strong" }, p.sr.name)); }
    }
    for (const m of marks) {
      if (m.y !== undefined) svg.append(s("line", { x1: L, x2: W - R, y1: Y(m.y), y2: Y(m.y), stroke: "var(--ink)", "stroke-width": 1.5, "stroke-dasharray": "5 4" }), s("text", { class: "strong halo", x: L + 4, y: Y(m.y) - 6, stroke: "var(--bg)", "stroke-width": 4, "paint-order": "stroke" }, m.label ?? ""));
      if (m.x !== undefined) { const i = xs.findIndex((x) => String(x) === String(m.x)); if (i >= 0) { const right = X(i) > L + iw * 0.7; svg.append(s("line", { x1: X(i), x2: X(i), y1: T - 4, y2: T + ih, stroke: "var(--ink)", "stroke-width": 1.5, "stroke-dasharray": "5 4" }), s("text", { class: "strong", x: X(i) + (right ? -7 : 7), y: T + 6, "text-anchor": right ? "end" : "start", stroke: "var(--bg)", "stroke-width": 4, "paint-order": "stroke" }, m.label ?? "")); } }
    }
    if (spark) return svg;

    const hair = s("line", { y1: T, y2: T + ih, stroke: "var(--ink)", "stroke-width": 1, opacity: 0 }), dots = s("g");
    svg.append(hair, dots);
    const say = (i: number) => {
      const x = X(i);
      if (!bars) { hair.setAttribute("x1", String(x)); hair.setAttribute("x2", String(x)); hair.setAttribute("opacity", ".35"); dots.replaceChildren(...(stack ? [] : series.flatMap((sr, k) => (sr.values[i] == null ? [] : [s("circle", { cx: x, cy: Y(sr.values[i]!), r: 4.5, fill: this.color(k, sr), stroke: "var(--bg)", "stroke-width": 2 })])))); }
      else svg.querySelectorAll<SVGElement>("path[data-i]").forEach((p) => p.setAttribute("opacity", p.dataset.i === String(i) ? "1" : ".45"));
      this.show(tip, x, T + ih / 2, W, at ? longDate(at[i], String(xs[i]).length === 7) : String(xs[i]), [...series.map((sr, k) => ({ name: series.length > 1 ? sr.name : (unit ?? ""), value: fmt(sr.values[i]), color: series.length > 1 ? this.color(k, sr) : undefined })), ...(stack && series.length > 1 ? [{ name: "Total", value: fmt(sums[i]) }] : [])]);
    };
    const hide = () => { tip.style.opacity = "0"; hair.setAttribute("opacity", "0"); dots.replaceChildren(); svg.querySelectorAll("path[data-i]").forEach((p) => p.removeAttribute("opacity")); };
    this.reads(svg, xs.length, (px) => { let best = 0; for (let i = 1; i < xs.length; i++) if (Math.abs(X(i) - px) < Math.abs(X(best) - px)) best = i; return best; }, say, hide);
    return svg;
  }
  /** Pointer and arrow keys read the same values. */
  private reads(svg: SVGSVGElement, n: number, near: (x: number, y: number) => number, say: (i: number) => void, hide: () => void) {
    let i = -1;
    svg.setAttribute("tabindex", "0");
    svg.addEventListener("pointermove", (e) => { const r = svg.getBoundingClientRect(); i = near(e.clientX - r.left, e.clientY - r.top); i < 0 ? hide() : say(i); });
    svg.addEventListener("pointerdown", (e) => { const r = svg.getBoundingClientRect(); i = near(e.clientX - r.left, e.clientY - r.top); if (i >= 0) say(i); });
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("blur", hide);
    svg.addEventListener("keydown", (e) => { const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!k) return; e.preventDefault(); i = (i + k + n) % n; say(i); });
  }
  private xticks(xs: (string | number)[], at: number[] | null, iw: number, wide: (t: string) => number): [number, string][] {
    if (at) {
      const span = (at.at(-1)! - at[0]) / DAY, seen = new Set<string>(), out: [number, string][] = [];
      const key = (t: number) => { const d = new Date(t); return span > 900 ? `${d.getUTCFullYear()}` : span > 70 ? `${MONTHS[d.getUTCMonth()]}${d.getUTCMonth() === 0 || t === at[0] ? ` ${d.getUTCFullYear()}` : ""}` : `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`; };
      at.forEach((t, i) => { const k = key(t), id = span > 70 && span <= 900 ? k.slice(0, 3) + new Date(t).getUTCFullYear() : k; if (!seen.has(id)) { seen.add(id); out.push([i, k]); } });
      const max = Math.max(2, Math.floor(iw / (Math.max(...out.map((o) => wide(o[1]))) + 22))), step = Math.ceil(out.length / max);
      return out.filter((_, i) => i % step === 0);
    }
    const w = Math.max(...xs.map((x) => wide(String(x)))) + 14, step = Math.max(1, Math.ceil((w * xs.length) / iw));
    return xs.map((x, i) => [i, String(x)] as [number, string]).filter(([i]) => i % step === 0);
  }

  private hbar(d: Data, W: number, tip: HTMLElement) {
    const names = (d.x ?? d.labels ?? []).map(String), series: Series[] = d.series ?? [{ name: "", values: d.values as number[] }], fmt = format(this.getAttribute("format"));
    const wide = (t: string) => text.measureText(t).width, n = series.length, bh = n > 1 ? 14 : 20, row = n * bh + (n - 1) * 2 + 16;
    const L = Math.min(W * 0.42, Math.max(...names.map(wide)) + 14), all = series.flatMap((x) => x.values as number[]), hi = this.hasAttribute("max") ? Number(this.getAttribute("max")) : Math.max(...all), R = Math.max(...all.map((v) => wide(fmt(v)))) + 14, H = names.length * row;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, height: H }) as SVGSVGElement;
    names.forEach((nm, i) => {
      let t = nm; while (wide(t) > L - 14 && t.length > 4) t = `${t.slice(0, -2).trimEnd()}…`;
      const g = s("g", { "data-i": i }, s("text", { x: L - 12, y: i * row + row / 2 + 4, "text-anchor": "end", style: "fill:var(--ink)" }, t));
      series.forEach((sr, k) => { const v = sr.values[i] ?? 0, y = i * row + 8 + k * (bh + 2), w = Math.max(2, (v / (hi || 1)) * (W - L - R)); g.append(s("path", { d: `M${L} ${y}h${w - 4 > 0 ? w - 4 : 0}q4 0 4 4v${bh - 8}q0 4 -4 4h-${w - 4 > 0 ? w - 4 : 0}z`, fill: this.color(k, sr) }), s("text", { class: i === 0 || n > 1 ? "strong" : "", x: L + w + 7, y: y + bh / 2 + 4.5, style: "fill:var(--ink)" }, fmt(v))); });
      svg.append(g);
    });
    void tip;
    return svg;
  }
  private donut(d: Data, W: number, H: number, tip: HTMLElement) {
    const names = (d.x ?? d.labels ?? d.series?.map((x) => x.name) ?? []).map(String), v = (d.values as number[]) ?? d.series?.map((x) => x.values[0] ?? 0) ?? [], total = v.reduce((a, b) => a + b, 0) || 1, fmt = format(this.getAttribute("format"));
    const r = Math.min(H / 2 - 4, 110), cx = W > 380 ? r + 4 : W / 2, side = W > 380, HH = side ? Math.max(2 * r + 8, names.length * 30) : 2 * r + 24 + names.length * 28, cy = r + 4;
    const svg = s("svg", { viewBox: `0 0 ${W} ${HH}`, height: HH }) as SVGSVGElement;
    let a = -Math.PI / 2;
    v.forEach((x, i) => { const b = a + (x / total) * Math.PI * 2, gap = v.length > 1 ? 2 / r : 0; svg.append(s("path", { d: arc(cx, cy, r, r * 0.62, a + gap / 2, Math.max(a + gap / 2 + 0.004, b - gap / 2)), fill: `var(--c${i + 1})` })); a = b; });
    svg.append(s("text", { class: "strong", x: cx, y: cy + 3, "text-anchor": "middle", style: `font-size:${Math.round(r * 0.3)}px` }, fmt(total, true)), s("text", { x: cx, y: cy + 3 + r * 0.22, "text-anchor": "middle" }, this.getAttribute("unit") ?? "in all"));
    names.forEach((nm, i) => { const x = side ? cx + r + 34 : 0, y = side ? cy - (names.length * 28) / 2 + i * 28 + 18 : 2 * r + 40 + i * 28; svg.append(s("rect", { x, y: y - 10, width: 11, height: 11, rx: 3, fill: `var(--c${i + 1})` }), s("text", { x: x + 20, y, style: "fill:var(--ink)" }, nm), s("text", { class: "strong", x: side ? Math.min(W, x + 260) : W, y, "text-anchor": "end" }, `${Math.round((v[i] / total) * 100)}%`)); });
    void tip;
    return svg;
  }
  private scatter(d: Data, W: number, H: number, tip: HTMLElement, groups: string[]) {
    const p = d.points ?? [], fmt = format(this.getAttribute("format")), wide = (t: string) => text.measureText(t).width;
    const yt = ticks(Math.min(...p.map((q) => q.y)), Math.max(...p.map((q) => q.y)), Math.round(H / 64)), xt = ticks(Math.min(...p.map((q) => q.x)), Math.max(...p.map((q) => q.x)), Math.round(W / 110));
    const unit = this.getAttribute("unit"), xu = this.getAttribute("x-unit"), L = Math.max(...yt.map((t) => wide(fmt(t, true)))) + 12, T = unit ? 26 : 12, B = xu ? 46 : 28, R = 12, iw = W - L - R, ih = H - T - B;
    const X = (v: number) => L + ((v - xt[0]) / (xt.at(-1)! - xt[0])) * iw, Y = (v: number) => T + ih - ((v - yt[0]) / (yt.at(-1)! - yt[0])) * ih;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, height: H }) as SVGSVGElement;
    for (const t of yt) svg.append(s("line", { x1: L, x2: W - R, y1: Y(t), y2: Y(t), stroke: "var(--line)", "shape-rendering": "crispEdges" }), s("text", { x: L - 8, y: Y(t) + 4, "text-anchor": "end" }, fmt(t, true)));
    for (const t of xt) svg.append(s("text", { x: X(t), y: T + ih + 20, "text-anchor": "middle" }, t.toLocaleString("en")));
    if (unit) svg.append(s("text", { x: 0, y: 11 }, unit));
    if (xu) svg.append(s("text", { x: W - R, y: H - 4, "text-anchor": "end" }, xu));
    const R0 = Math.max(...p.map((q) => q.r ?? 0)) || 1, rad = (q: any) => (q.r ? 4 + Math.sqrt(q.r / R0) * 20 : 5);
    const marks = p.map((q) => s("circle", { cx: X(q.x), cy: Y(q.y), r: rad(q), fill: `var(--c${Math.max(0, groups.indexOf(q.group ?? "")) + 1})`, "fill-opacity": 0.82, stroke: "var(--bg)", "stroke-width": 2 }));
    svg.append(...marks);
    const taken: [number, number, number, number][] = [];
    [...p].map((q, i) => ({ q, i })).filter((o) => o.q.label).sort((a, b) => (b.q.r ?? b.q.y) - (a.q.r ?? a.q.y)).slice(0, 12).forEach(({ q }) => { const w = wide(q.label!), x = X(q.x) + rad(q) + 6, y = Y(q.y) + 4, box: [number, number, number, number] = [x, y - 12, x + w, y + 4]; if (x + w > W || taken.some((t) => t[0] < box[2] && t[2] > box[0] && t[1] < box[3] && t[3] > box[1]) || p.some((o) => o !== q && X(o.x) + rad(o) > box[0] && X(o.x) - rad(o) < box[2] && Y(o.y) + rad(o) > box[1] && Y(o.y) - rad(o) < box[3])) return; taken.push(box); svg.append(s("text", { x, y, style: "fill:var(--ink)" }, q.label!)); });
    const say = (i: number) => { marks.forEach((m, j) => m.setAttribute("opacity", j === i ? "1" : ".4")); this.show(tip, X(p[i].x), Y(p[i].y), W, p[i].label ?? p[i].group ?? "", [{ name: unit ?? "y", value: fmt(p[i].y) }, { name: xu ?? "x", value: p[i].x.toLocaleString("en") }]); };
    this.reads(svg, p.length, (x, y) => { let b = -1, bd = 1600; p.forEach((q, i) => { const dd = (X(q.x) - x) ** 2 + (Y(q.y) - y) ** 2; if (dd < bd) { bd = dd; b = i; } }); return b; }, say, () => { tip.style.opacity = "0"; marks.forEach((m) => m.removeAttribute("opacity")); });
    return svg;
  }
  private heat(d: Data, W: number, tip: HTMLElement) {
    const rows = d.rows ?? [], cols = d.cols ?? [], v = d.values as (number | null)[][], fmt = format(this.getAttribute("format")), all = v.flat().filter((x): x is number => x !== null), lo = Math.min(...all), hi = Math.max(...all), wide = (t: string) => text.measureText(t).width;
    const L = Math.min(W * 0.3, Math.max(...rows.map(wide)) + 12), cw = (W - L) / cols.length, ch = Math.max(24, Math.min(40, cw)), H = 24 + rows.length * ch, step = Math.ceil((Math.max(...cols.map(wide)) + 10) / cw);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, height: H }) as SVGSVGElement;
    // Black or white, whichever reads better on the colour the cell really gets.
    const probe = h("i"); this.box.append(probe);
    const over = (t: number) => { probe.style.color = `color-mix(in oklab,var(--accent) ${Math.round(6 + t * 94)}%,var(--bg))`; text.clearRect(0, 0, 1, 1); text.fillStyle = getComputedStyle(probe).color; text.fillRect(0, 0, 1, 1); const [r, g, b] = [...text.getImageData(0, 0, 1, 1).data].map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.183 ? "#0b0c0f" : "#fff"; };
    cols.forEach((c, j) => j % step === 0 && svg.append(s("text", { x: L + j * cw + cw / 2, y: 13, "text-anchor": "middle" }, c)));
    rows.forEach((r, i) => { svg.append(s("text", { x: L - 10, y: 24 + i * ch + ch / 2 + 4, "text-anchor": "end", style: "fill:var(--ink)" }, r)); v[i].forEach((x, j) => { const t = x === null ? 0 : (x - lo) / (hi - lo || 1); svg.append(s("rect", { x: L + j * cw + 1, y: 25 + i * ch, width: cw - 2, height: ch - 2, rx: 3, fill: x === null ? "transparent" : `color-mix(in oklab,var(--accent) ${Math.round(6 + t * 94)}%,var(--bg))`, stroke: x === null ? "var(--line)" : null })); if (cw > 44 && x !== null) svg.append(s("text", { x: L + j * cw + cw / 2, y: 24 + i * ch + ch / 2 + 4, "text-anchor": "middle", style: `fill:${over(t)}` }, fmt(x))); }); });
    const n = cols.length;
    this.reads(svg, rows.length * n, (x, y) => { const j = Math.floor((x - L) / cw), i = Math.floor((y - 24) / ch); return i >= 0 && j >= 0 && i < rows.length && j < n ? i * n + j : -1; }, (k) => { const i = Math.floor(k / n), j = k % n; this.show(tip, L + j * cw + cw / 2, 24 + i * ch + ch / 2, W, `${rows[i]}, ${cols[j]}`, [{ name: this.getAttribute("unit") ?? "", value: fmt(v[i][j]) }]); }, () => (tip.style.opacity = "0"));
    return svg;
  }
}
const clampH = (w: number) => Math.round(Math.min(360, Math.max(220, w * 0.42)));
const longDate = (t: number, month: boolean) => { const d = new Date(t); return `${month ? "" : `${d.getUTCDate()} `}${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
/** A bar with rounded corners at its data end only. */
function bar(x: number, a: number, w: number, b: number, r: number, gap: number) {
  const up = b <= a, len = Math.abs(a - b), q = Math.min(r, len);
  const base = a - (up ? gap : -gap), e = b, k = up ? 1 : -1;
  if (len <= gap) return `M${x} ${base}h${w}`;
  return `M${x} ${base}V${e + k * q}q0 ${-k * q} ${q} ${-k * q}h${w - 2 * q}q${q} 0 ${q} ${k * q}V${base}z`;
}
function arc(cx: number, cy: number, r: number, q: number, a: number, b: number) { const L = b - a > Math.PI ? 1 : 0, p = (rr: number, t: number) => `${(cx + rr * Math.cos(t)).toFixed(2)} ${(cy + rr * Math.sin(t)).toFixed(2)}`; return `M${p(r, a)}A${r} ${r} 0 ${L} 1 ${p(r, b)}L${p(q, b)}A${q} ${q} 0 ${L} 0 ${p(q, a)}Z`; }
define("af-chart", Chart);
