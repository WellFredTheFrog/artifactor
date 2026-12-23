import { af, arrive, clamp, css, define, h, parsed, ratio, rgb, s, type RGB } from "./_base.ts";

/** <af-chart>: one element, one JSON object, a chart that's a pleasure to read on any screen and in any brand. */
interface Series { name: string; values: (number | null)[]; quiet?: boolean; dash?: boolean; color?: string }
interface Mark { y?: number; x?: string | number; from?: string | number; to?: string | number; label?: string; text?: string }
interface Data {
  x?: (string | number)[]; series?: Series[]; values?: any[]; labels?: string[];
  points?: { x: number; y: number; r?: number; label?: string; group?: string }[];
  spans?: { name: string; from: string; to?: string; note?: string; group?: string }[];
  rows?: string[]; cols?: string[]; links?: { from: string; to: string; value: number }[];
  highlight?: (string | number)[] | string | number; mark?: Mark | Mark[]; total?: string[]; value?: number; target?: number; note?: string;
}
type Tip = { name?: string; value: string; color?: string }[];

const pen = document.createElement("canvas").getContext("2d")!;
const DAY = 86400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EASE = "cubic-bezier(.2,.8,.2,1)";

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
const tint = (c: string, p: number, on = "var(--bg)") => `color-mix(in oklab,${c} ${Math.round(p)}%,${on})`;
/** Low is nearly the page, high is deeper than the accent. */
const ramp = (t: number) => (t <= 0.72 ? tint("var(--accent)", 7 + (t / 0.72) * 93) : tint("var(--accent)", 100 - ((t - 0.72) / 0.28) * 42, "var(--ink)"));
const f1 = (n: number) => n.toFixed(1);

class Chart extends HTMLElement {
  static observedAttributes = ["type", "label", "unit", "height", "format", "min", "max", "curve", "highlight", "total", "target"];
  private value: Data | null = null;
  private box!: HTMLElement;
  private size = "";
  private drawn = false;
  private arrived = false;
  /** Text size, and how much bigger than on an ordinary page everything is drawn. */
  private fs = 13;
  private u = 1;
  private moves: (() => void)[] = [];
  private svg!: SVGSVGElement;
  private tip!: HTMLElement;
  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      css(this as any, `
:host{display:block;position:relative;font-family:var(--font-body);color:var(--ink);line-height:1.35;contain:inline-size;font-variant-numeric:tabular-nums;font-weight:450;letter-spacing:0;text-transform:none}
:host([type=spark]){display:inline-block;width:120px;vertical-align:middle}
:host([unit]:not([fill])){padding-top:.55em}:host([fill]){height:100%;min-height:0}
.box{font-size:var(--fs)}
.key{display:flex;flex-wrap:wrap;gap:.35em 1.4em;margin:0 0 .9em;padding:0;list-style:none;color:var(--ink);font-weight:550}
.key li{display:flex;align-items:center;gap:.5em}.key i{width:1.25em;height:.28em;border-radius:1em;background:var(--k);flex:none}.key.block i{width:.8em;height:.8em;border-radius:.25em}.key .q{color:var(--muted)}.key .d{background:repeating-linear-gradient(90deg,var(--k) 0 .3em,transparent .3em .48em)}
svg{display:block;width:100%;overflow:visible;touch-action:pan-y}svg text{font:inherit;fill:var(--muted)}svg text.strong{fill:var(--ink);font-weight:650}svg text.ink{fill:var(--ink)}svg text.big{font-family:var(--font-display);font-weight:var(--display-weight);letter-spacing:var(--display-tracking);fill:var(--ink)}
.halo{stroke:var(--bg);stroke-width:.34em;paint-order:stroke;stroke-linejoin:round}
svg:focus{outline:none}svg:focus-visible{outline:2px solid var(--accent);outline-offset:6px;border-radius:6px}
[data-i]{transition:opacity .16s}
.tip{position:absolute;z-index:3;pointer-events:none;min-width:8.500em;max-width:22em;padding:.75em .95em;border-radius:min(var(--radius),12px);background:var(--ink);color:var(--af-on-ink,var(--bg));font-size:var(--fs);box-shadow:0 .9em 2.200em -.9em rgb(0 0 0/.55);opacity:0;transition:opacity .12s,transform .12s ${EASE};left:0;top:0}
.tip b{display:block;font-weight:500;opacity:.72;margin-bottom:.3em}.tip div{display:flex;justify-content:space-between;align-items:baseline;gap:1.4em}.tip div>span:last-child{font-weight:700}.tip span{display:flex;align-items:center;gap:.5em}.tip i{width:.7em;height:.7em;border-radius:.2em;background:var(--k);box-shadow:0 0 0 1px color-mix(in srgb,var(--bg) 40%,transparent)}
.note{margin:.9em 0 0;color:var(--muted);max-width:70ch}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.err{padding:14px 16px;border:1px dashed var(--bad);border-radius:6px;color:var(--bad)}
@media print{.tip{display:none}}`);
      this.box = h("div", { class: "box" });
      this.shadowRoot!.append(this.box);
      new ResizeObserver(() => { const k = `${this.clientWidth}x${this.hasAttribute("fill") ? this.clientHeight : 0}`; if (this.clientWidth && k !== this.size) this.draw(); }).observe(this);
      af?.onTheme?.(() => /^(heat|calendar|treemap|split|funnel)$/.test(this.getAttribute("type") ?? "") && this.draw());
    }
    parsed(() => { if (!this.value) this.read(); this.draw(); });
  }
  attributeChangedCallback() { if (this.drawn) this.draw(); }
  get data() { return this.value; }
  set data(d: Data | null) { this.value = d; this.draw(); }
  private problem = "";
  /** The data as it was written, for a document that keeps the page's own words. */
  source = "";
  /** Draws from a table on the page and follows it, so a figure someone edits changes the chart too. */
  private follow(sel: string) {
    const find = () => document.querySelector<HTMLTableElement>(sel)?.closest("table") ?? document.querySelector<HTMLTableElement>(`${sel} table`);
    const num = (s: string) => { const m = s.replace(/[,\s\u00a0]/g, "").match(/^[^\d−-]*([−-]?\d+(?:\.\d+)?)/); return m ? Number(m[1].replace("−", "-")) : null; };
    let had = "";
    /** True when there's something new to draw. */
    const take = () => {
      const t = find(); if (!t) return false;
      const rows = [...t.rows].map((r) => [...r.cells].map((c) => c.textContent!.trim())), body = rows.slice(1).filter((r) => r.length > 1 && !/^total/i.test(r[0])), want = this.getAttribute("columns")?.split(",").map((x) => x.trim().toLowerCase()), cols = (rows[0] ?? []).map((n, i) => ({ n, i })).slice(1).filter((c) => (want ? want.includes(c.n.toLowerCase()) : body.every((r) => num(r[c.i] ?? "") !== null)));
      const now = { x: body.map((r) => r[0]), ...(cols.length === 1 ? { values: body.map((r) => num(r[cols[0].i] ?? "") ?? 0) } : { series: cols.map((c) => ({ name: c.n, values: body.map((r) => num(r[c.i] ?? "")) })) }) }, is = JSON.stringify(now);
      if (is === had) return false;
      had = is; this.value = { ...this.value, ...now }; this.problem = cols.length ? "" : `None of the columns in "${sel}" holds only numbers.`;
      return true;
    };
    // The table may come later on the page, and a document puts a new one in its place when somebody else edits it.
    let wait = 0; const again = () => { clearTimeout(wait); wait = window.setTimeout(() => { if (take()) this.draw(); }, 160); };
    if (!take()) window.setTimeout(() => { if (take()) this.draw(); else if (!had) { this.fail(`There's no table at "${sel}" for this chart to draw.`); } }, 900);
    new MutationObserver(again).observe(this.closest("af-doc") ?? document.body, { childList: true, subtree: true, characterData: true });
  }
  private read() {
    if (this.hasAttribute("from")) { const src = this.textContent?.trim(); if (src) try { this.value = JSON.parse(src); this.source = src; this.replaceChildren(); } catch (e) { this.problem = `This chart's data isn't valid JSON: ${(e as Error).message}`; } return this.follow(this.getAttribute("from")!); }
    const src = (this.querySelector("script,template") as any)?.textContent || (this.querySelector("template")?.content.textContent ?? "") || this.textContent || "";
    if (!src.trim()) return;
    try { this.value = JSON.parse(src); this.source = src; this.replaceChildren(); } catch (e) { this.problem = `This chart's data isn't valid JSON: ${(e as Error).message}`; }
  }
  private color(i: number, sr?: Series) { return sr?.color ?? (sr?.quiet ? tint("var(--muted)", 52) : `var(--c${(i % 8) + 1})`); }
  private wide = (t: string, bold = false) => { pen.font = `${bold ? 650 : 450} ${this.fs}px ${getComputedStyle(this).fontFamily}`; return pen.measureText(t).width; };
  private cut(t: string, w: number) {
    if (this.wide(t) <= w) return t;
    while (t.length > 2 && this.wide(`${t}…`) > w) t = t.slice(0, -1).trimEnd();
    return `${t}…`;
  }
  /** Days and months have short names everyone knows, used for all of them as soon as one doesn't fit. */
  private brief(xs: string[], w: number) { return xs.some((x) => this.wide(x) > w) && xs.every((x) => /^((mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december)$/i.test(x)) ? xs.map((x) => x.slice(0, 3)) : xs; }
  /** Black or white, whichever reads better on a fill. */
  /** A shade in the middle of a scale can be too dark for black words and too light for white ones: it gives way a little. */
  private legible(fill: string) {
    const best = (c: RGB) => Math.max(ratio(c, [255, 255, 255]), ratio(c, [12, 12, 15]));
    if (best(rgb(fill, this)) >= 4.6) return fill;
    for (const p of [94, 88, 82, 76]) for (const to of ["#000", "#fff"]) { const c = `color-mix(in oklab,${fill} ${p}%,${to})`; if (best(rgb(c, this)) >= 4.6) return c; }
    return fill;
  }
  private over(fill: string) { const c = rgb(fill, this); return ratio(c, [255, 255, 255] as RGB) >= ratio(c, [12, 12, 15] as RGB) ? "#fff" : "#0c0c0f"; }
  private fail(say: string) { this.problem = say; console.error(`af-chart: ${say}`); this.box.replaceChildren(h("div", { class: "err", role: "alert" }, say)); }

  /** What is said about the data can stand in the tag as well as beside the numbers. */
  private asked(d: Data): Data {
    const h = this.getAttribute("highlight"), t = this.getAttribute("total"), goal = this.getAttribute("target"), out = { ...d };
    const names = new Set([...(d.x ?? []), ...(d.labels ?? []), ...(d.rows ?? []), ...(d.cols ?? []), ...(d.series ?? []).map((s) => s.name), ...(d.points ?? []).map((p) => p.label), ...(d.spans ?? []).map((p) => p.name)].map(String));
    const list = (s: string) => (names.has(s) ? [s] : s.split(",").map((x) => x.trim()).filter(Boolean));
    if (h !== null && d.highlight === undefined) out.highlight = list(h);
    if (t && !d.total) out.total = list(t);
    if (goal && d.target === undefined && !Number.isNaN(Number(goal))) out.target = Number(goal);
    return out;
  }
  private draw() {
    if (!this.shadowRoot || !this.isConnected) return;
    const d = this.value && this.asked(this.value), type = this.getAttribute("type") ?? "line", w = this.clientWidth;
    if (!d) { if (this.problem) this.fail(this.problem); return; }
    if (!w || (this.hasAttribute("from") && !d.x)) return;
    this.size = `${w}x${this.hasAttribute("fill") ? this.clientHeight : 0}`;
    this.drawn = true;
    this.moves = [];
    // Charts are read at the size of the text around them: bigger on a slide, and on a wall.
    const near = parseFloat(getComputedStyle(this).fontSize);
    this.fs = type === "spark" ? 12 : Math.round(clamp(Math.max(near * 0.8, w > 1500 ? 17 : w > 1150 ? 14.500 : 0), 13, 34) * 10) / 10;
    this.u = this.fs / 13;
    this.box.style.setProperty("--fs", `${this.fs}px`);
    if ((d.series?.length ?? 0) > 8) return this.fail("A chart can show up to eight series. Group the rest as Other, or draw several small charts.");
    const kids: Node[] = [], legend = (block: boolean, items: { name: string; color: string; quiet?: boolean; dash?: boolean }[]) => h("ul", { class: `key${block ? " block" : ""}`, "aria-hidden": "true" }, ...items.map((n) => { const li = h("li", n.quiet ? { class: "q" } : {}, h("i", n.dash ? { class: "d" } : {}), n.name); li.style.setProperty("--k", n.color); return li; }));
    const named = (d.series ?? []).filter((x) => x.name), groups = [...new Set([...(d.points ?? []), ...(d.spans ?? [])].map((p) => p.group).filter(Boolean))] as string[];
    const direct = this.endLabels(d, type, w);
    if (named.length > 1 && !direct && !/spark|donut|slope|treemap|flow|gauge|waterfall/.test(type)) kids.push(legend(/bar|stack|split|units|range|area/.test(type), named.map((n) => ({ name: n.name, color: this.color(d.series!.indexOf(n), n), quiet: n.quiet, dash: n.dash }))));
    if (groups.length > 1) kids.push(legend(true, groups.map((g, i) => ({ name: g, color: `var(--c${i + 1})` }))));
    const note = d.note ? h("p", { class: "note" }, d.note) : null;
    this.tip = h("div", { class: "tip", "aria-hidden": "true" });
    this.box.replaceChildren(...kids, ...(note ? [note] : []));
    const spare = this.hasAttribute("fill") ? this.clientHeight - this.box.offsetHeight - 4 : 0;
    const H = Math.round(Number(this.getAttribute("height")) || (spare > 80 ? spare : type === "spark" ? 32 : clamp(w * 0.42, 230, 380) * Math.min(1.5, Math.max(1, this.u * 0.94))));
    const fills = !!Number(this.getAttribute("height")) || spare > 80;
    try {
      this.svg = s("svg", {}) as SVGSVGElement;
      const label = this.getAttribute("label") ?? "Chart";
      const HH = this.paint(type, d, w, H, fills, groups, direct) ?? H;
      this.svg.setAttribute("viewBox", `0 0 ${w} ${f1(HH)}`);
      this.svg.setAttribute("height", f1(HH));
      this.svg.setAttribute("role", "img");
      this.svg.setAttribute("aria-label", label);
      this.box.replaceChildren(...kids, this.svg, this.tip, ...(note ? [note] : []), ...(type === "spark" ? [] : [this.table(d, label)]));
    } catch (e) { return this.fail(`This ${type} chart couldn't be drawn from its data (${(e as Error).message}). Check the shape of the JSON against the guide.`); }
    if (!this.arrived) { this.arrived = true; const go = this.moves; if (type !== "spark") arrive(this, () => go.forEach((f) => f())); }
  }
  private paint(type: string, d: Data, w: number, H: number, fills: boolean, groups: string[], direct: boolean): number | void {
    const need = (ok: unknown, what: string) => { if (!ok) throw new Error(`it needs ${what}`); };
    switch (type) {
      case "line": case "area": case "bar": case "stack": case "spark": need(d.series?.length || d.values?.length, `"series" or "values"`); return this.cartesian(d, w, H, type, direct);
      case "hbar": need(d.series?.length || d.values?.length, `"x" and "values"`); return this.hbar(d, w, fills ? H : 0);
      case "split": need(d.series?.length, `"x" and "series"`); return this.split(d, w, fills ? H : 0);
      case "range": need(d.series?.length === 2, `"x" and two "series"`); return this.range(d, w, fills ? H : 0);
      case "donut": need(d.values?.length || d.series?.length, `"labels" and "values"`); return this.donut(d, w, H);
      case "scatter": need(d.points?.length, `"points"`); return this.scatter(d, w, H, groups);
      case "heat": need(d.rows && d.cols && Array.isArray(d.values?.[0]), `"rows", "cols" and "values" as a list of rows`); return this.heat(d, w, fills ? H : 0);
      case "calendar": need(d.x && d.values, `"x" as dates and "values"`); return this.calendar(d, w, fills ? H : 0);
      case "waterfall": need(d.x && d.values, `"x" and "values"`); return this.waterfall(d, w, H);
      case "slope": need(d.series?.length, `"x" with two names and "series" with two values each`); return this.slope(d, w, H);
      case "treemap": need(d.labels && d.values, `"labels" and "values"`); return this.treemap(d, w, H);
      case "flow": need(d.links?.length, `"links" as [{from, to, value}]`); return this.flow(d, w, H);
      case "gauge": need(d.value !== undefined || d.values?.length, `"value"`); return this.gauge(d, w, H);
      case "units": need(d.values?.length || d.series?.length, `"labels" and "values", or "x" and "series"`); return this.units(d, w, H);
      case "timeline": case "gantt": need(d.spans?.length, `"spans" as [{name, from, to, note, group}]`); return this.timeline(d, w, fills ? H : 0, groups);
      case "funnel": need(d.labels && d.values, `"labels" and "values"`); return this.funnel(d, w, fills ? H : 0);
      default: throw new Error(`there's no type "${type}"; the types are line, area, bar, hbar, stack, split, range, slope, waterfall, funnel, donut, gauge, units, treemap, flow, scatter, timeline, heat, calendar and spark`);
    }
  }

  // ---- Shared parts --------------------------------------------------------------------------------
  private add(...n: Node[]) { this.svg.append(...n); return n[0] as SVGElement; }
  private words(x: number, y: number, t: string, o: { cls?: string; at?: "start" | "middle" | "end"; size?: number; fill?: string; into?: Element } = {}) {
    const e = s("text", { x: f1(x), y: f1(y), class: o.cls, "text-anchor": o.at, style: `${o.size ? `font-size:${f1(o.size)}px;` : ""}${o.fill ? `fill:${o.fill}` : ""}` || null }, t);
    (o.into ?? this.svg).append(e);
    return e;
  }
  /** The name of a row, on two lines when one is too short for it and the row is tall enough. */
  private row(x: number, mid: number, t: string, w: number, tall: number, o: { cls?: string; at?: "start" | "middle" | "end"; into?: Element }) {
    const fs = this.fs, spots = [...t.matchAll(/[\s/–-]+/g)].map((m) => m.index! + m[0].trimEnd().length).filter((i) => i > 0 && i < t.length);
    if (this.wide(t) > w && spots.length && tall >= fs * 2.35) {
      const worst = (i: number) => Math.max(this.wide(t.slice(0, i).trim()), this.wide(t.slice(i).trim())), at = spots.sort((a, b) => worst(a) - worst(b))[0];
      this.words(x, mid - fs * 0.24, this.cut(t.slice(0, at).trim(), w), o); this.words(x, mid + fs * 0.9, this.cut(t.slice(at).trim(), w), o);
    } else this.words(x, mid + fs * 0.35, this.cut(t, w), o);
  }
  private grow(e: SVGElement, from: string, origin: string, delay: number, ms = 720) { e.style.transformOrigin = origin; this.moves.push(() => e.animate([{ transform: from }, { transform: "none" }], { duration: ms, delay, easing: EASE, fill: "backwards" })); }
  private fade(e: Element, delay: number) { this.moves.push(() => e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay, fill: "backwards" })); }
  /** Which items the page wants looked at; the rest step back. */
  private lit(d: Data, i: number, name: string | number | undefined) { if (d.highlight === undefined) return true; const l = ([] as (string | number)[]).concat(d.highlight); return l.some((x) => x === i || String(x) === String(name)); }
  private table(d: Data, label: string) {
    const f = format(this.getAttribute("format"));
    const rows: string[][] = d.spans ? [["", "From", "To", ""], ...d.spans.map((x) => [x.name, x.from, x.to ?? "", x.note ?? ""])] : d.points ? [["", "x", "y"], ...d.points.map((p) => [p.label ?? p.group ?? "", String(p.x), String(p.y)])] : d.links ? [["From", "To", "Value"], ...d.links.map((l) => [l.from, l.to, f(l.value)])] : d.rows ? [["", ...(d.cols ?? [])], ...d.rows.map((r, i) => [r, ...((d.values as number[][])[i] ?? []).map((v) => f(v))])] : d.value !== undefined ? [["", "Value"], [label, f(d.value)]] : [["", ...(d.series ?? [{ name: label } as Series]).map((x) => x.name || label)], ...(d.x ?? d.labels ?? []).map((x, i) => [String(x), ...(d.series ?? [{ name: "", values: d.values ?? [] } as Series]).map((sr) => f(sr.values[i]))])];
    return h("div", { class: "sr" }, h("table", {}, h("caption", {}, label), ...rows.slice(0, 400).map((r, i) => h("tr", {}, ...r.map((c, j) => h(i && j ? "td" : "th", {}, c))))));
  }
  private show(x: number, y: number, title: string, rows: Tip) {
    const t = this.tip, w = this.clientWidth;
    t.replaceChildren(...(title ? [h("b", {}, title)] : []), ...rows.map((r) => { const i = r.color ? h("i") : null; i?.style.setProperty("--k", r.color!); return h("div", {}, h("span", {}, i, r.name ?? ""), h("span", {}, r.value)); }));
    t.style.opacity = "1";
    const top = this.svg.getBoundingClientRect().top - this.getBoundingClientRect().top, k = this.getBoundingClientRect().width / w || 1;
    const tw = t.offsetWidth, gap = 14 * this.u, left = x + gap + tw > w ? x - gap - tw : x + gap;
    t.style.transform = `translate(${f1(Math.max(0, left))}px,${f1(Math.max(-8, top / k + y - t.offsetHeight / 2))}px)`;
  }
  private hush = () => { this.tip.style.opacity = "0"; };
  /** Pointer and arrow keys read the same values. */
  private reads(n: number, near: (x: number, y: number) => number, say: (i: number) => void, hide: () => void) {
    let i = -1; const svg = this.svg;
    const at = (e: PointerEvent) => { const r = svg.getBoundingClientRect(), k = this.clientWidth / r.width; i = near((e.clientX - r.left) * k, (e.clientY - r.top) * k); i < 0 ? hide() : say(i); };
    svg.setAttribute("tabindex", "0");
    svg.addEventListener("pointermove", at);
    svg.addEventListener("pointerdown", at);
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("blur", hide);
    svg.addEventListener("keydown", (e) => { const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!k) return; e.preventDefault(); e.stopPropagation(); i = (i + k + n) % n; say(i); });
  }
  /** Hover for marks that carry data-i: the one pointed at stays, the rest step back. */
  private marks(n: number, tell: (i: number) => { x: number; y: number; title: string; rows: Tip }) {
    const all = () => [...this.svg.querySelectorAll<SVGElement>("[data-i]")];
    let hit = -1;
    this.svg.addEventListener("pointerover", (e) => { const t = (e.target as Element).closest<SVGElement>("[data-i]"); hit = t ? Number(t.dataset.i) : -1; }, true);
    this.reads(n, () => hit, (i) => { all().forEach((m) => (m.style.opacity = Number(m.dataset.i) === i ? "1" : ".38")); const t = tell(i); this.show(t.x, t.y, t.title, t.rows); }, () => { all().forEach((m) => (m.style.opacity = "")); this.hush(); });
  }

  // ---- Lines, areas, columns ----------------------------------------------------------------------
  private endLabels(d: Data, type: string, w: number) { const n = d.series?.length ?? 0; return type === "line" && n > 1 && n <= 5 && w > 560 && d.series!.every((x) => x.name && x.name.length < 26 && x.values.at(-1) !== null); }
  private cartesian(d: Data, W: number, H: number, type: string, ends: boolean) {
    const u = this.u, spark = type === "spark", bars = type === "bar" || type === "stack", stack = type === "stack" || (type === "area" && (d.series?.length ?? 0) > 1);
    const xs = d.x ?? d.labels ?? (d.series?.[0].values ?? d.values ?? []).map((_, i) => i + 1);
    const series: Series[] = d.series ?? [{ name: this.getAttribute("label") ?? "", values: (d.values as number[]) ?? [] }];
    const fmt = format(this.getAttribute("format")), marks = ([] as Mark[]).concat(d.mark ?? []), wide = this.wide;
    const sums = xs.map((_, i) => series.reduce((n, sr) => n + Math.max(0, sr.values[i] ?? 0), 0));
    const every = stack ? sums : series.flatMap((sr) => sr.values.filter((v): v is number => v !== null));
    const lines = marks.flatMap((m) => (m.x === undefined && m.y !== undefined ? [m.y] : []));
    const lo0 = this.hasAttribute("min") ? Number(this.getAttribute("min")) : bars || type === "area" ? Math.min(0, ...every) : Math.min(...every, ...lines);
    const hi0 = this.hasAttribute("max") ? Number(this.getAttribute("max")) : Math.max(...every, ...lines);
    // Lines start at zero unless that would flatten them.
    const lo = !this.hasAttribute("min") && lo0 > 0 && lo0 < hi0 * 0.45 ? 0 : lo0;
    const yt = spark ? [lo0, hi0] : ticks(lo, hi0, Math.max(2, Math.round(H / (76 * u))));
    // A few plain columns carry their own numbers, and then an axis has nothing left to say.
    const bare = type === "bar" && series.length === 1 && xs.length <= 9 && (W - 20) / xs.length > Math.max(...series[0].values.map((v) => wide(fmt(v), true))) + 8 * u && !lines.length;
    const y0 = yt[0], y1 = bare ? Math.max(hi0, 0) : yt.at(-1)!, unit = this.getAttribute("unit"), lab = yt.map((t) => fmt(t, true));
    const tail = ends ? Math.max(...series.map((x) => Math.max(wide(x.name, true), wide(fmt(x.values.at(-1)))))) + 20 * u : 0;
    const L = spark ? 2 : bare ? 0 : Math.ceil(Math.max(...lab.map((t) => wide(t)))) + 14 * u, R = spark ? 5 : ends ? Math.min(W * 0.26, tail) : bare ? 0 : 8 * u, T = spark ? 5 : (unit && !bare ? 30 : bare ? 26 : 12) * u + (marks.some((m) => m.text || m.from !== undefined || (m.x !== undefined && m.label)) ? 16 * u : 0), B = spark ? 4 : 30 * u;
    const iw = W - L - R, ih = H - T - B;
    const time = xs.length > 1 && xs.every((x) => /^\d{4}-\d\d(-\d\d)?/.test(String(x)));
    const at = time ? xs.map((x) => Date.parse(String(x).length === 7 ? `${x}-01` : String(x))) : null;
    const band = iw / Math.max(1, xs.length);
    const X = (i: number) => L + (bars ? band * (i + 0.5) : at ? ((at[i] - at[0]) / (at.at(-1)! - at[0] || 1)) * iw : xs.length === 1 ? iw / 2 : (i / (xs.length - 1)) * iw);
    const Y = (v: number) => T + ih - ((v - y0) / (y1 - y0 || 1)) * ih;
    const find = (x: string | number | undefined) => xs.findIndex((v) => String(v) === String(x));
    for (const m of marks) if (m.from !== undefined || m.to !== undefined) {
      const a = Math.max(0, find(m.from)), b = m.to === undefined ? xs.length - 1 : find(m.to); if (b < 0) continue;
      const x0 = X(a) - (bars ? band / 2 : 0), x1 = X(b) + (bars ? band / 2 : 0);
      this.add(s("rect", { x: x0, y: T - 4 * u, width: Math.max(2, x1 - x0), height: ih + 4 * u, rx: 6 * u, fill: tint("var(--accent)", 9) }));
      this.words(x0 + 8 * u, T - 11 * u, m.label ?? "", { cls: "strong halo" });
    }
    if (!spark) {
      if (!bare) yt.forEach((t, i) => { const base = t === 0 || (i === 0 && !bars); this.add(s("line", { x1: L, x2: W - R, y1: Y(t), y2: Y(t), stroke: base ? tint("var(--ink)", 42) : "var(--line)", "stroke-width": base ? 1.2 * u : u * 0.9, "stroke-dasharray": base ? null : `${1.5 * u} ${4.5 * u}`, "stroke-linecap": "round" })); this.words(L - 10 * u, Y(t) + this.fs * 0.35, lab[i], { at: "end" }); });
      else this.add(s("line", { x1: 0, x2: W, y1: Y(Math.max(0, y0)), y2: Y(Math.max(0, y0)), stroke: tint("var(--ink)", 42), "stroke-width": 1.2 * u }));
      if (unit && !bare) this.words(0, 11 * u, unit, { cls: "strong" });
      for (const [i, t] of this.xticks(xs, at, iw)) this.words(X(i), H - 7 * u, t, { at: !bars && i === 0 ? "start" : !bars && i === xs.length - 1 && !ends ? "end" : "middle", cls: bare && this.lit(d, i, xs[i]) ? "ink" : "" });
    }
    if (bars) {
      const n = stack ? 1 : series.length, gap = 3 * u, bw = Math.min(64 * u, (band * (xs.length > 20 ? 0.78 : 0.68) - (n - 1) * gap) / n), gw = bw * n + gap * (n - 1), zero = Y(Math.max(0, y0));
      const paints = series.map((sr, k) => this.color(k, sr)), dim = series.map((sr, k) => tint(this.color(k, sr), 30));
      xs.forEach((_, i) => {
        let base = 0; const col = s("g", { "data-i": i });
        series.forEach((sr, k) => {
          const v = sr.values[i]; if (v === null || v === undefined || (!v && stack)) return;
          const x = X(i) - gw / 2 + (stack ? 0 : k * (bw + gap)), a = Y(stack ? base : Math.max(0, y0)), b = Y(stack ? base + v : v);
          const top = !stack || !series.slice(k + 1).some((z) => (z.values[i] ?? 0) > 0);
          // The gap between two parts belongs only where there is a part underneath, and never swallows a small one.
          const under = stack && base > 0; if (stack) base += v;
          col.append(s("path", { d: bar(x, a, bw, b, top ? Math.min(6 * u, bw * 0.3, Math.abs(a - b) * 0.5) : 0, under ? Math.min(2 * u, Math.abs(a - b) * 0.3) : 0), fill: this.lit(d, i, xs[i]) || this.lit(d, -1, sr.name) ? paints[k] : dim[k] }));
        });
        this.add(col); this.grow(col, "scaleY(0)", `0 ${f1(zero)}px`, i * Math.min(38, 500 / xs.length));
      });
      if (n === 1 && band > 30 * u) { const all = (stack ? sums : series[0].values) as number[], top = Math.max(...all); all.forEach((v, i) => { if (v === null || !(bare || (stack && xs.length <= 9) || (v === top && xs.length <= 16))) return; const t = fmt(v); if (wide(t, true) > band + 6) return; this.fade(this.words(X(i), Y(Math.max(0, v)) - 9 * u, t, { cls: "strong", at: "middle", size: bare && band > 74 * u ? this.fs * 1.32 : undefined }), 380 + i * 30); }); }
    } else {
      const under = xs.map(() => 0), how = this.getAttribute("curve"), straight = how === "straight" || (how !== "smooth" && !spark && (xs.length < 4 || series.some((x) => jagged(x.values)))), step = this.getAttribute("curve") === "step";
      const shapes = series.map((sr, k) => ({ sr, k, pts: sr.values.map((v, i) => (v === null || v === undefined ? null : [X(i), Y(stack ? (under[i] += v) : v), Y(stack ? under[i] - v : Math.max(y0, 0))])) }));
      const clip = s("rect", { x: 0, y: -20, width: W + 40, height: H + 40 }) as SVGElement, g = s("g", { "clip-path": "url(#in)" }); this.add(s("clipPath", { id: "in" }, clip), g);
      clip.style.transformOrigin = `${f1(L)}px 0`; this.moves.push(() => clip.animate([{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 1100, easing: "cubic-bezier(.4,.1,.2,1)", fill: "backwards" }));
      const lone = !stack && series.filter((x) => !x.quiet).length === 1;
      for (const { sr, k, pts } of [...shapes].reverse()) {
        const c = this.color(k, sr), runs: number[][][] = []; let cur: number[][] = [];
        for (const p of pts) if (p) cur.push(p); else if (cur.length) { runs.push(cur); cur = []; }
        if (cur.length) runs.push(cur);
        for (const r of runs) {
          const line = step ? `M${r.map((p, i) => `${f1(p[0])} ${f1(p[1])}${r[i + 1] ? `H${f1(r[i + 1][0])}` : ""}`).join("L")}` : curve(r, straight), lower = [...r].reverse().map((p) => [p[0], spark ? H : p[2]]);
          if (type === "area" || spark || (lone && !sr.quiet)) {
            const id = `a${k}`, strong = stack ? 0.92 : type === "area" ? 0.42 : 0.2;
            if (!this.svg.querySelector(`#${id}`)) this.add(s("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 }, s("stop", { style: `stop-color:${c}`, "stop-opacity": strong }), s("stop", { offset: 1, style: `stop-color:${c}`, "stop-opacity": stack ? 0.62 : 0 })));
            g.append(s("path", { d: `${line}L${stack ? curve(lower, straight).slice(1) : `${f1(r.at(-1)![0])} ${f1(spark ? H : Y(Math.max(y0, 0)))}L${f1(r[0][0])} ${f1(spark ? H : Y(Math.max(y0, 0)))}`}Z`, fill: `url(#${id})` }));
          }
          g.append(s("path", { d: line, fill: "none", stroke: stack ? "var(--bg)" : c, "stroke-width": (spark ? 1.8 : stack ? 1.6 : sr.quiet ? 2 : 3.2) * u, "stroke-linejoin": "round", "stroke-linecap": "round", "stroke-dasharray": sr.dash ? `${0.1 * u} ${6 * u}` : null }));
          if (r.length === 1) g.append(s("circle", { cx: r[0][0], cy: r[0][1], r: 4 * u, fill: c }));
        }
        const last = pts.findLast((p) => p);
        if (last && (spark || !stack)) { const dot = s("g", {}, ...(sr.quiet || spark ? [] : [s("circle", { cx: last[0], cy: last[1], r: 11 * u, fill: c, opacity: 0.18 })]), s("circle", { cx: last[0], cy: last[1], r: (spark ? 3 : sr.quiet ? 3.5 : 5.5) * u, fill: c, stroke: "var(--bg)", "stroke-width": 2 * u })); this.add(dot); this.fade(dot, 900); }
      }
      if (ends) {
        const lh = this.fs * 2.55, spots = series.map((sr, k) => ({ k, sr, v: sr.values.findLast((v) => v !== null) ?? 0, y: Y(sr.values.findLast((v) => v !== null) ?? 0) })).sort((a, b) => a.y - b.y);
        for (let i = 1; i < spots.length; i++) spots[i].y = Math.max(spots[i].y, spots[i - 1].y + lh);
        for (const over = (spots.at(-1)?.y ?? 0) - (T + ih - this.fs * 0.6); over > 0; ) { spots.at(-1)!.y -= over; for (let i = spots.length - 2; i >= 0; i--) spots[i].y = Math.min(spots[i].y, spots[i + 1].y - lh); break; }
        for (const p of spots) { this.fade(this.words(W - R + 16 * u, p.y - this.fs * 0.1, p.sr.name, { cls: p.sr.quiet ? "" : "strong" }), 900); this.fade(this.words(W - R + 16 * u, p.y + this.fs * 1.1, fmt(p.v), { fill: p.sr.quiet ? undefined : p.sr.color ?? "var(--ink)" }), 900); }
      }
    }
    // Words on moments stay inside the drawing, and step down a line where they'd run into each other.
    const said: { a: number; b: number; y: number }[] = [], tell = (x: number, y: number, t: string, right: boolean, gap: number) => {
      const w = Math.min(wide(t, true), W - 4), a = clamp(right ? x + gap - w : x - gap, 2, Math.max(2, W - w - 2)); let top = y;
      for (let i = 0; i < 3 && said.some((o) => Math.abs(o.y - top) < this.fs * 1.2 && a < o.b + 8 * u && a + w > o.a - 8 * u); i++) top += this.fs * 1.35;
      said.push({ a, b: a + w, y: top }); this.words(a, top, this.wide(t, true) > w ? this.cut(t, w) : t, { cls: "strong halo" }); return top;
    };
    for (const m of marks) {
      if (m.from !== undefined || m.to !== undefined) continue;
      if (m.x === undefined && m.y !== undefined) { this.add(s("line", { x1: L, x2: W - R, y1: Y(m.y), y2: Y(m.y), stroke: "var(--ink)", "stroke-width": 1.6 * u, "stroke-dasharray": `${5 * u} ${4 * u}` })); this.words(L + 6 * u, Y(m.y) - 8 * u, m.label ?? "", { cls: "strong halo" }); continue; }
      const i = find(m.x); if (i < 0) continue;
      const x = X(i), right = x > L + iw * 0.66, say = m.text ?? m.label ?? "", v = m.y ?? (stack ? sums[i] : series[0].values[i] ?? 0), y = Y(v);
      if (m.text || m.y !== undefined) { const top = tell(x, Math.max(T - 6 * u, Math.min(y - 46 * u, T + 8 * u)) - 2 * u, say, right, 5 * u) + 2 * u; this.add(s("path", { d: `M${f1(x)} ${f1(top + 5 * u)}V${f1(y - 9 * u)}`, stroke: "var(--ink)", "stroke-width": 1.4 * u }), s("circle", { cx: x, cy: y, r: 6 * u, fill: "var(--bg)", stroke: "var(--ink)", "stroke-width": 2.4 * u })); }
      else { this.add(s("line", { x1: x, x2: x, y1: T - 8 * u, y2: T + ih, stroke: "var(--ink)", "stroke-width": 1.6 * u, "stroke-dasharray": `${5 * u} ${4 * u}` })); tell(x, T, say, right, -8 * u); }
    }
    if (spark) return;

    const hair = s("line", { y1: T, y2: T + ih, stroke: "var(--ink)", "stroke-width": 1.2 * u, opacity: 0 }), dots = s("g");
    this.add(hair, dots);
    const say = (i: number) => {
      const x = X(i);
      if (!bars) { hair.setAttribute("x1", String(x)); hair.setAttribute("x2", String(x)); hair.setAttribute("opacity", ".4"); dots.replaceChildren(...(stack ? [] : series.flatMap((sr, k) => (sr.values[i] == null ? [] : [s("circle", { cx: x, cy: Y(sr.values[i]!), r: 6 * u, fill: this.color(k, sr), stroke: "var(--bg)", "stroke-width": 2.5 * u })])))); }
      else this.svg.querySelectorAll<SVGElement>("g[data-i]").forEach((p) => (p.style.opacity = p.dataset.i === String(i) ? "1" : ".4"));
      this.show(x, T + ih * 0.42, at ? longDate(at[i], String(xs[i]).length === 7) : String(xs[i]), [...series.map((sr, k) => ({ name: series.length > 1 ? sr.name : (unit ?? sr.name), value: fmt(sr.values[i]), color: series.length > 1 ? this.color(k, sr) : undefined })), ...(stack && series.length > 1 ? [{ name: "Total", value: fmt(sums[i]) }] : [])]);
    };
    this.reads(xs.length, (px) => { let best = 0; for (let i = 1; i < xs.length; i++) if (Math.abs(X(i) - px) < Math.abs(X(best) - px)) best = i; return best; }, say, () => { this.hush(); hair.setAttribute("opacity", "0"); dots.replaceChildren(); this.svg.querySelectorAll<SVGElement>("g[data-i]").forEach((p) => (p.style.opacity = "")); });
  }
  private xticks(xs: (string | number)[], at: number[] | null, iw: number): [number, string][] {
    const u = this.u, wide = this.wide;
    if (at) {
      const span = (at.at(-1)! - at[0]) / DAY, seen = new Set<string>(), out: [number, string][] = [];
      const key = (t: number) => { const d = new Date(t); return span > 900 ? `${d.getUTCFullYear()}` : span > 70 ? `${MONTHS[d.getUTCMonth()]}${d.getUTCMonth() === 0 || t === at[0] ? ` ${d.getUTCFullYear()}` : ""}` : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
      at.forEach((t, i) => { const k = key(t), id = span > 70 && span <= 900 ? k.slice(0, 3) + new Date(t).getUTCFullYear() : k; if (!seen.has(id)) { seen.add(id); out.push([i, k]); } });
      const max = Math.max(2, Math.floor(iw / (Math.max(...out.map((o) => wide(o[1]))) + 26 * u))), least = Math.ceil(out.length / max), daily = span <= 70 && at.length > 8 && at[1] - at[0] === DAY, step = daily ? ([1, 2, 7, 14, 28].find((n) => n >= least) ?? least) : least;
      return out.filter((_, i) => i % step === 0);
    }
    const w = Math.max(...xs.map((x) => wide(String(x)))) + 14 * u, band = iw / xs.length;
    // Long names on a few columns are shortened; on many, every second or third is shown.
    if (w > band && xs.length <= 8) return this.brief(xs.map(String), band - 14 * u).map((x, i) => [i, this.cut(x, band - 6 * u)]);
    const step = Math.max(1, Math.ceil(w / band));
    return xs.map((x, i) => [i, String(x)] as [number, string]).filter(([i]) => i % step === 0);
  }

  // ---- Rows ---------------------------------------------------------------------------------------
  private rows(d: Data, W: number, max = 0.4) { const names = (d.x ?? d.labels ?? []).map(String); return { names, L: Math.min(W * max, Math.max(...names.map((n) => this.wide(n))) + 18 * this.u) }; }
  private hbar(d: Data, W: number, fit: number) {
    const u = this.u, { names, L } = this.rows(d, W), series: Series[] = d.series ?? [{ name: "", values: d.values as number[] }], fmt = format(this.getAttribute("format")), n = series.length;
    const natural = n * (n > 1 ? 16 : 24) * u + (n - 1) * 3 * u + 16 * u, row = fit ? clamp(fit / names.length, 20 * u, 78 * u) : natural, bh = ((row - 14 * u - (n - 1) * 3 * u) / n) * (fit ? 0.86 : 1), pad = (row - n * bh - (n - 1) * 3 * u) / 2;
    const all = series.flatMap((x) => x.values as number[]), hi = this.hasAttribute("max") ? Number(this.getAttribute("max")) : Math.max(...all), R = Math.max(...all.map((v) => this.wide(fmt(v), true))) + 16 * u, H = names.length * row;
    const paints = series.map((sr, k) => this.color(k, sr));
    names.forEach((nm, i) => {
      const on = this.lit(d, i, nm), g = s("g", { "data-i": i }); this.row(L - 14 * u, i * row + row / 2, nm, L - 16 * u, row, { at: "end", cls: on && d.highlight !== undefined ? "strong" : "ink", into: g });
      series.forEach((sr, k) => {
        const v = sr.values[i] ?? 0, y = i * row + pad + k * (bh + 3 * u), w = Math.max(3 * u, (v / (hi || 1)) * (W - L - R)), r = Math.min(bh / 2.6, 9 * u, w / 2);
        if (n === 1) g.append(s("rect", { x: L, y, width: W - L - R, height: bh, rx: r, fill: tint("var(--ink)", 5) }));
        const b = s("path", { d: `M${f1(L)} ${f1(y)}h${f1(w - r)}q${f1(r)} 0 ${f1(r)} ${f1(r)}v${f1(bh - 2 * r)}q0 ${f1(r)} ${f1(-r)} ${f1(r)}h${f1(-(w - r))}z`, fill: on ? paints[k] : tint(this.color(k, sr), 32) }); g.append(b);
        this.grow(b, "scaleX(0)", `${f1(L)}px 0`, i * 45 + k * 40);
        this.fade(this.words(L + w + 9 * u, y + bh / 2 + this.fs * 0.35, fmt(v), { cls: on ? "strong" : "", into: g }), 420 + i * 45);
      });
      this.add(g);
    });
    this.marks(names.length, (i) => ({ x: L + ((series[0].values[i] ?? 0) / hi) * (W - L - R) * 0.5, y: i * row + row / 2, title: names[i], rows: series.map((sr, k) => ({ name: sr.name || (this.getAttribute("unit") ?? ""), value: fmt(sr.values[i]), color: n > 1 ? this.color(k, sr) : undefined })) }));
    return H;
  }
  /** What happens when: one bar for each stretch of time, on a real calendar, so its length is how long it takes. */
  private timeline(d: Data, W: number, fit: number, groups: string[]) {
    const u = this.u, fs = this.fs, months = (t: number, n: number) => { const x = new Date(t); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1); };
    const day = (x: string | number, end = false) => { const t = Date.parse(String(x).length === 7 ? `${x}-01` : String(x)); if (Number.isNaN(t)) throw new Error(`"${x}" isn't a date; write them as YYYY-MM-DD`); return !end ? t : String(x).length === 7 ? months(t, 1) : t + DAY; };
    const spans = d.spans!.map((p) => ({ ...p, a: day(p.from), b: p.to === undefined ? null : day(p.to, true) })), marks = ([] as Mark[]).concat(d.mark ?? []).map((m) => ({ ...m, a: day(m.from ?? m.x ?? ""), b: m.to === undefined ? null : day(m.to, true), now: false }));
    let lo = Math.min(...spans.map((p) => p.a)), hi = Math.max(...spans.map((p) => p.b ?? p.a + DAY));
    const long = (hi - lo) / DAY > 50; if (long) { lo = months(lo, 0); const h1 = months(hi - 1, 1); hi = h1; } else { lo -= DAY; hi += DAY; }
    if (this.hasAttribute("today") && Date.now() > lo && Date.now() < hi) marks.push({ label: "Today", a: Date.now(), b: null, now: true });
    const X = (t: number) => ((t - lo) / (hi - lo)) * W, wide = W > 640 * u, short = (t: number) => { const x = new Date(t); return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`; }, when = (p: (typeof spans)[number]) => (p.b === null ? short(p.a) : p.b - DAY <= p.a ? short(p.a) : `${short(p.a)} – ${short(p.b - DAY)}`);
    // The scale: days, weeks, months or years, whichever leaves room for its names.
    const cols: { t: number; say: string; big: boolean }[] = [], room = 46 * u, per = W / ((hi - lo) / DAY);
    if (long) { const step = [1, 2, 3, 6, 12].find((n) => n * 30.4 * per >= (n === 12 ? 0 : room)) ?? 12; for (let t = lo, i = 0; t < hi; t = months(t, 1), i++) { const m = new Date(t).getUTCMonth(); if (m % step === 0 || (step > 1 && i === 0 && (step - (m % step)) * 30.4 * per > room)) cols.push({ t, say: step === 12 ? String(new Date(t).getUTCFullYear()) : MONTHS[m], big: i === 0 || m === 0 }); } }
    else { const step = [1, 2, 7, 14].find((n) => n * per >= room) ?? 14; for (let t = Math.ceil(lo / DAY) * DAY; t < hi; t += step * DAY) cols.push({ t, say: short(t), big: false }); }
    const years = long && cols.some((c) => c.big) && !/^\d/.test(cols[0].say), top = (years ? 46 : 28) * u, foot = marks.length ? 26 * u : 4 * u;
    const fold = (t: string, w: number) => { const out: string[] = []; for (const x of t.split(/\s+/)) { const l = out.at(-1); if (l !== undefined && this.wide(`${l} ${x}`) <= w) out[out.length - 1] = `${l} ${x}`; else out.push(x); } return out; };
    // On a wide chart the words sit in and beside the bar; on a narrow one, above it.
    const rows = spans.map((p) => { const notes = wide || !p.note ? [] : fold(p.note, W).slice(0, 3); return { p, notes, h: wide ? 58 * u : fs * 1.42 * (1 + notes.length) + 38 * u }; }), natural = rows.reduce((n, r) => n + r.h, 0), more = fit ? clamp((fit - top - foot) / natural, 0.8, 1.7) : 1, H = top + natural * more + foot;
    cols.forEach((c, i) => {
      const x = X(c.t), next = cols[i + 1] ? X(cols[i + 1].t) : W;
      if (i % 2 === 0) this.add(s("rect", { x, y: top - 6 * u, width: Math.max(0, next - x), height: H - top - foot + 6 * u, fill: tint("var(--ink)", 3.5) }));
      if (next - x > this.wide(c.say) + 4 * u) this.words(x + (long ? 7 : 0) * u, top - 14 * u, c.say, { cls: "ink" });
      if (years && c.big) this.words(x + 7 * u, 14 * u, String(new Date(c.t).getUTCFullYear()), { cls: "strong" });
    });
    for (const m of marks) if (m.b !== null) { this.add(s("rect", { x: X(m.a), y: top - 6 * u, width: Math.max(2, X(m.b) - X(m.a)), height: H - top - foot + 6 * u, fill: tint("var(--accent-2)", 16) })); this.words(clamp((X(m.a) + X(m.b)) / 2, this.wide(m.label ?? "") / 2, W - this.wide(m.label ?? "") / 2), H - 6 * u, m.label ?? "", { at: "middle", cls: "ink" }); }
    let y = top;
    rows.forEach(({ p, notes, h: hh }, i) => {
      const g = s("g", { "data-i": i }), full = hh * more, on = this.lit(d, i, p.name), k = p.group ? groups.indexOf(p.group) : 0, base = `var(--c${(k % 8) + 1})`, c = on ? base : tint(base, 34), x0 = X(p.a), x1 = p.b === null ? x0 : Math.max(X(p.b), x0 + 6 * u), bh = wide ? Math.min(full - 14 * u, 52 * u) : 16 * u, by = wide ? y + (full - bh) / 2 : y + full - bh - 14 * u;
      if (p.b === null) g.append(s("path", { d: `M${f1(x0)} ${f1(by + bh / 2 - 11 * u)}l${f1(11 * u)} ${f1(11 * u)}l${f1(-11 * u)} ${f1(11 * u)}l${f1(-11 * u)} ${f1(-11 * u)}z`, fill: c, stroke: "var(--bg)", "stroke-width": 2 * u, "stroke-linejoin": "round" }));
      else { const b = s("rect", { x: x0, y: by, width: x1 - x0, height: bh, rx: Math.min(wide ? 9 * u : bh / 2, (x1 - x0) / 2), fill: c }); g.append(b); this.grow(b, "scaleX(0)", `${f1(x0)}px 0`, 80 + i * 70); }
      if (wide) {
        const inside = p.b !== null && this.wide(p.name, true) * 1.14 + 30 * u <= x1 - x0; if (inside) this.fade(this.words(x0 + 15 * u, by + bh / 2 + fs * 0.4, p.name, { cls: "strong", fill: on ? this.over(base) : "var(--ink)", size: fs * 1.14, into: g }), 420 + i * 70);
        const pad = (p.b === null ? 20 : 13) * u, say = [[inside ? "" : p.name, when(p)], [p.note ?? ""]], need = Math.max(this.wide(say[0].filter(Boolean).join("  "), true), this.wide(p.note ?? "")), left = W - x1 - pad < need && x0 - pad > W - x1 - pad, space = left ? x0 - pad : W - x1 - pad, x = left ? x0 - pad : x1 + pad, mid = by + bh / 2, two = !!p.note && space > 60 * u;
        const line = s("text", { x: f1(x), y: f1(mid + (two ? -fs * 0.28 : fs * 0.36)), "text-anchor": left ? "end" : "start", class: "halo" }, ...(inside ? [] : [s("tspan", { style: "fill:var(--ink);font-weight:650" }, this.cut(p.name, space))]), ...(inside || this.wide(p.name, true) + this.wide(when(p)) + 12 * u < space ? [s("tspan", { dx: inside ? 0 : 8 * u, style: inside ? "fill:var(--ink);font-weight:550" : null }, when(p))] : [])); g.append(line); this.fade(line, 420 + i * 70);
        if (two) this.fade(this.words(x, mid + fs * 1.06, this.cut(p.note!, space), { at: left ? "end" : "start", cls: "halo", into: g }), 460 + i * 70);
      } else {
        const w = Math.min(W, Math.max(this.wide(p.name, true) + this.wide(when(p)) + 12 * u, ...notes.map((n) => this.wide(n)))), x = clamp(x0, 0, Math.max(0, W - w)), t0 = y + fs * 1.2;
        g.append(s("text", { x: f1(x), y: f1(t0), class: "halo" }, s("tspan", { style: "fill:var(--ink);font-weight:650" }, this.cut(p.name, W - this.wide(when(p)) - 12 * u)), s("tspan", { dx: 8 * u }, when(p))));
        notes.forEach((n, j) => this.words(x, t0 + fs * 1.38 * (j + 1), n, { cls: "halo", into: g }));
      }
      this.add(g); y += full;
    });
    for (const m of marks) if (m.b === null) { const x = X(m.a), w = this.wide(m.label ?? "", true) / 2; this.add(s("line", { x1: x, x2: x, y1: top - 6 * u, y2: H - foot + 2 * u, stroke: m.now ? "var(--accent-ink)" : "var(--ink)", "stroke-width": (m.now ? 2 : 1.4) * u, "stroke-dasharray": m.now ? null : `${5 * u} ${4 * u}` })); this.words(clamp(x, w, W - w), H - 5 * u, m.label ?? "", { at: "middle", cls: "strong" }); }
    let yy = top; const mids = rows.map((r) => { const m = yy + (r.h * more) / 2; yy += r.h * more; return m; });
    this.marks(spans.length, (i) => ({ x: clamp((X(spans[i].a) + X(spans[i].b ?? spans[i].a)) / 2, 0, W), y: mids[i], title: spans[i].name, rows: [{ name: when(spans[i]), value: spans[i].b === null ? "" : ((n) => (n >= 21 ? `${Math.round(n / 7)} weeks` : `${n} day${n === 1 ? "" : "s"}`))(Math.round((spans[i].b! - spans[i].a) / DAY)) }, ...(spans[i].note ? [{ name: spans[i].note, value: "" }] : [])] }));
    return H;
  }
  /** Each row is a whole, cut into its parts. */
  private split(d: Data, W: number, fit: number) {
    const u = this.u, series = d.series!, { names, L } = this.rows({ ...d, x: d.x ?? [""] }, W), left = names.join("") ? L : 0, row = fit ? clamp(fit / names.length, 34 * u, 96 * u) : 50 * u, bh = row - 14 * u, fmt = format(this.getAttribute("format"));
    names.forEach((nm, i) => {
      const total = series.reduce((n, sr) => n + (sr.values[i] ?? 0), 0) || 1, g = s("g", {}); let x = left;
      if (nm) this.row(left - 14 * u, i * row + row / 2, nm, left - 16 * u, row, { at: "end", cls: "ink", into: g });
      series.forEach((sr, k) => {
        const v = sr.values[i] ?? 0, w = (v / total) * (W - left); if (w <= 0) return;
        const c = this.color(k, sr), first = x === left, last = !series.slice(k + 1).some((z) => (z.values[i] ?? 0) > 0), r = 9 * u, pct = `${Math.round((v / total) * 100)}%`;
        const p = s("path", { "data-i": i * series.length + k, d: box(x + (first ? 0 : 1.5 * u), i * row + 7 * u, w - (first ? 0 : 1.5 * u), bh, first ? r : 2 * u, last ? r : 2 * u), fill: c }); g.append(p);
        if (w > this.wide(pct, true) + 12 * u) this.words(x + w / 2, i * row + row / 2 + this.fs * 0.35, pct, { at: "middle", cls: "strong", fill: this.over(c), into: g });
        x += w;
      });
      this.add(g); this.grow(g, "scaleX(.6)", `${f1(left)}px 0`, i * 60); this.fade(g, i * 60);
    });
    this.marks(names.length * series.length, (q) => { const i = Math.floor(q / series.length), k = q % series.length, total = series.reduce((n, sr) => n + (sr.values[i] ?? 0), 0) || 1, before = series.slice(0, k).reduce((n, sr) => n + (sr.values[i] ?? 0), 0); return { x: left + ((before + (series[k].values[i] ?? 0) / 2) / total) * (W - left), y: i * row + row / 2, title: names[i], rows: [{ name: series[k].name, value: `${fmt(series[k].values[i])}`, color: this.color(k, series[k]) }] }; });
    return names.length * row;
  }
  /** From one value to another: before and after, low and high. */
  private range(d: Data, W: number, fit: number) {
    const u = this.u, [a, b] = d.series!, { names, L } = this.rows(d, W), fmt = format(this.getAttribute("format")), row = fit ? clamp((fit - 30 * u) / names.length, 30 * u, 76 * u) : 42 * u, all = [...a.values, ...b.values] as number[], t = ticks(this.hasAttribute("min") ? Number(this.getAttribute("min")) : Math.min(...all), Math.max(...all), Math.max(2, Math.round(W / (150 * u)))), R = this.wide(fmt(t.at(-1)), true) / 2 + 30 * u;
    const back = a.values.some((v, i) => (b.values[i] ?? 0) < (v ?? 0)) ? Math.max(...b.values.map((v) => this.wide(fmt(v), true))) + 26 * u : 18 * u, X = (v: number) => L + back + ((v - t[0]) / (t.at(-1)! - t[0])) * (W - L - R - back), H = names.length * row + 30 * u;
    for (const v of t) { this.add(s("line", { x1: X(v), x2: X(v), y1: 0, y2: names.length * row, stroke: "var(--line)", "stroke-width": 0.9 * u, "stroke-dasharray": `${1.5 * u} ${4.5 * u}`, "stroke-linecap": "round" })); this.words(X(v), H - 8 * u, fmt(v, true), { at: "middle" }); }
    names.forEach((nm, i) => {
      const p = a.values[i] ?? 0, q = b.values[i] ?? 0, y = i * row + row / 2, g = s("g", { "data-i": i }), on = this.lit(d, i, nm), id = `r${i}`;
      this.words(L - 8 * u, y + this.fs * 0.35, this.cut(nm, L - 12 * u), { at: "end", cls: on && d.highlight !== undefined ? "strong" : "ink", into: g });
      this.add(s("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: X(p), x2: X(q), y1: 0, y2: 0 }, s("stop", { style: `stop-color:${tint(this.color(0, a), 55)}` }), s("stop", { offset: 1, style: `stop-color:${this.color(1, b)}` })));
      const bar = s("line", { x1: X(p), x2: X(q), y1: y, y2: y + 0.01, stroke: `url(#${id})`, "stroke-width": 7 * u, "stroke-linecap": "round", opacity: on ? 1 : 0.35 }); g.append(bar);
      g.append(s("circle", { cx: X(p), cy: y, r: 7 * u, fill: "var(--bg)", stroke: this.color(0, a), "stroke-width": 3 * u }), s("circle", { cx: X(q), cy: y, r: 9 * u, fill: this.color(1, b), stroke: "var(--bg)", "stroke-width": 2 * u }));
      this.words(X(q) + (q >= p ? 15 : -15) * u, y + this.fs * 0.35, fmt(q), { at: q >= p ? "start" : "end", cls: "strong halo", into: g });
      this.add(g); this.grow(bar, "scaleX(0)", `${f1(X(p))}px 0`, i * 60);
    });
    this.marks(names.length, (i) => ({ x: (X(a.values[i] ?? 0) + X(b.values[i] ?? 0)) / 2, y: i * row + row / 2, title: names[i], rows: [{ name: a.name, value: fmt(a.values[i]), color: this.color(0, a) }, { name: b.name, value: fmt(b.values[i]), color: this.color(1, b) }] }));
    return H;
  }
  private funnel(d: Data, W: number, fit: number) {
    const u = this.u, names = d.labels!, v = d.values as number[], n = v.length, row = fit ? clamp(fit / n, 44 * u, 130 * u) : 62 * u, fmt = format(this.getAttribute("format")), hi = Math.max(...v), side = W > 280 * u, L = side ? Math.min(W * 0.38, Math.max(...names.map((x) => this.wide(x, true))) + 24 * u) : 0, R = W > 460 * u ? 78 * u : 0, mid = L + (W - L - R) / 2, half = (x: number) => Math.max(5 * u, ((x / hi) * (W - L - R)) / 2);
    v.forEach((x, i) => {
      const y = i * row, a = half(x), b = half(v[i + 1] ?? x * 0.86), hh = row - 4 * u, c = tint("var(--accent)", 100 - (i / Math.max(1, n - 1)) * 58, i === n - 1 && n > 2 ? "var(--bg)" : "var(--bg)"), g = s("g", { "data-i": i });
      g.append(s("path", { d: `M${f1(mid - a)} ${f1(y)}H${f1(mid + a)}C${f1(mid + a)} ${f1(y + hh * 0.62)} ${f1(mid + b)} ${f1(y + hh * 0.4)} ${f1(mid + b)} ${f1(y + hh)}H${f1(mid - b)}C${f1(mid - b)} ${f1(y + hh * 0.4)} ${f1(mid - a)} ${f1(y + hh * 0.62)} ${f1(mid - a)} ${f1(y)}Z`, fill: c }));
      const inside = Math.min(a, b) * 2 > this.wide(fmt(x), true) * 1.4 + 16 * u;
      this.words(mid, y + hh / 2 + this.fs * 0.46, fmt(x), { at: "middle", cls: inside ? "strong" : "strong halo", size: this.fs * 1.35, fill: inside ? this.over(c) : undefined, into: g });
      if (side) { this.words(0, y + hh / 2 + this.fs * 0.35, names[i], { cls: "strong", into: g }); if (i && R) this.words(W, y + 1 + this.fs * 0.2, `${Math.round((x / v[i - 1]) * 100)}%`, { at: "end", cls: "halo", into: g }); this.add(s("line", { x1: 0, x2: W, y1: y - 2 * u, y2: y - 2 * u, stroke: i ? "var(--line)" : "none", "stroke-width": u * 0.9 })); }
      else this.words(0, y + hh / 2 + this.fs * 0.35, names[i], { cls: "strong halo", into: g });
      this.add(g); this.grow(g, "translateY(-14px)", "0 0", i * 80); this.fade(g, i * 80);
    });
    this.marks(n, (i) => ({ x: mid, y: i * row + row / 2, title: names[i], rows: [{ name: this.getAttribute("unit") ?? "", value: fmt(v[i]) }, ...(i ? [{ name: "Of the step before", value: `${Math.round((v[i] / v[i - 1]) * 100)}%` }, { name: "Of the start", value: `${Math.round((v[i] / v[0]) * 100)}%` }] : [])] }));
    return n * row;
  }

  // ---- Parts of a whole ---------------------------------------------------------------------------
  private donut(d: Data, W: number, H: number) {
    const u = this.u, names = (d.labels ?? d.x ?? d.series?.map((x) => x.name) ?? []).map(String), v = (d.values as number[]) ?? d.series?.map((x) => x.values[0] ?? 0) ?? [], total = v.reduce((a, b) => a + b, 0) || 1, fmt = format(this.getAttribute("format"));
    const side = W > 400 * u, r = Math.min(side ? W * 0.27 : W / 2 - 8, H / 2 - 6 * u, 230 * u), lh = Math.min(40 * u, (r * 2) / names.length), cx = side ? r + 6 * u : W / 2, cy = r + 6 * u, HH = side ? 2 * r + 12 * u : 2 * r + 34 * u + names.length * 30 * u, th = r * 0.3, mid = r - th / 2;
    let a = -Math.PI / 2;
    const arcs = v.map((x, i) => { const b = a + (x / total) * Math.PI * 2, gap = v.length > 1 ? (4.500 * u) / mid : 0, e = s("path", { "data-i": i, d: slice(cx, cy, r, r - th, a + gap / 2, Math.max(a + gap / 2 + 0.01, b - gap / 2), Math.min(5 * u, th / 4)), fill: this.lit(d, i, names[i]) ? `var(--c${(i % 8) + 1})` : tint(`var(--c${(i % 8) + 1})`, 30) }); a = b; return e; });
    this.add(...arcs); arcs.forEach((e, i) => { e.style.transformOrigin = `${f1(cx)}px ${f1(cy)}px`; this.moves.push(() => e.animate([{ transform: "rotate(-70deg) scale(.86)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 760, delay: i * 55, easing: EASE, fill: "backwards" })); });
    const big = this.words(cx, cy + r * 0.1, fmt(total, true), { cls: "big", at: "middle", size: Math.min(r * 0.42, (r * 1.12) / Math.max(3, fmt(total, true).length) / 0.56) }), small = this.words(cx, cy + r * 0.1 + this.fs * 1.55, this.getAttribute("unit") ?? "in all", { at: "middle" });
    names.forEach((nm, i) => {
      const x = side ? cx + r + 40 * u : 0, y = side ? cy - ((names.length - 1) * lh) / 2 + i * lh : 2 * r + 44 * u + i * 30 * u, end = side ? Math.min(W, x + 340 * u) : W, g = s("g", { "data-i": i });
      g.append(s("rect", { x, y: y - 6 * u, width: 12 * u, height: 12 * u, rx: 3.5 * u, fill: `var(--c${(i % 8) + 1})` }), s("line", { x1: x, x2: end, y1: y + lh / 2, y2: y + lh / 2, stroke: i < names.length - 1 ? "var(--line)" : "none", "stroke-width": 0.9 * u }));
      this.words(x + 22 * u, y + this.fs * 0.35, this.cut(nm, end - x - 90 * u), { cls: "ink", into: g }); this.words(end, y + this.fs * 0.35, `${Math.round((v[i] / total) * 100)}%`, { cls: "strong", at: "end", into: g }); this.add(g);
    });
    let hit = -1; const back = () => { big.textContent = fmt(total, true); small.textContent = this.getAttribute("unit") ?? "in all"; this.svg.querySelectorAll<SVGElement>("[data-i]").forEach((m) => (m.style.opacity = "")); };
    this.svg.addEventListener("pointerover", (e) => { const t = (e.target as Element).closest<SVGElement>("[data-i]"); hit = t ? Number(t.dataset.i) : -1; }, true);
    this.reads(v.length, () => hit, (i) => { big.textContent = fmt(v[i], true); small.textContent = this.cut(names[i], r * 1.2); this.svg.querySelectorAll<SVGElement>("[data-i]").forEach((m) => (m.style.opacity = Number(m.dataset.i) === i ? "1" : ".35")); }, back);
    return HH;
  }
  private gauge(d: Data, W: number, H: number) {
    const u = this.u, v = d.value ?? (d.values as number[])[0], hi = Number(this.getAttribute("max") ?? 100), lo = Number(this.getAttribute("min") ?? 0), fmt = format(this.getAttribute("format")), r = Math.min(W / 2 - 14 * u, (H - 30 * u) / 1.52, 250 * u), cx = W / 2, cy = r + 14 * u, th = r * 0.17, A = Math.PI * 0.79, Z = Math.PI * 2.21, t = clamp((v - lo) / (hi - lo || 1), 0, 1), at = (q: number) => A + (Z - A) * q, rm = r - th / 2;
    const arcAt = (a: number, b: number) => `M${f1(cx + Math.cos(a) * rm)} ${f1(cy + Math.sin(a) * rm)}A${f1(rm)} ${f1(rm)} 0 ${b - a > Math.PI ? 1 : 0} 1 ${f1(cx + Math.cos(b) * rm)} ${f1(cy + Math.sin(b) * rm)}`, len = rm * (Z - A) * t;
    this.add(s("path", { d: arcAt(A, Z), fill: "none", stroke: tint("var(--ink)", 9), "stroke-width": th, "stroke-linecap": "round" }));
    const line = s("path", { d: arcAt(A, Math.max(A + 0.01, at(t))), fill: "none", stroke: "var(--accent)", "stroke-width": th, "stroke-linecap": "round" }); this.add(line);
    this.moves.push(() => line.animate([{ strokeDasharray: `0 ${f1(len + th)}` }, { strokeDasharray: `${f1(len + th)} ${f1(len + th)}` }], { duration: 1100, easing: EASE }));
    if (d.target !== undefined) { const q = at(clamp((d.target - lo) / (hi - lo || 1), 0, 1)), p = (k: number) => `${f1(cx + Math.cos(q) * k)} ${f1(cy + Math.sin(q) * k)}`; this.add(s("path", { d: `M${p(r + 6 * u)}L${p(r - th - 6 * u)}`, stroke: "var(--ink)", "stroke-width": 3 * u, "stroke-linecap": "round" })); }
    const t0 = fmt(v); this.words(cx, cy + r * 0.12, t0, { cls: "big", at: "middle", size: Math.min(r * 0.62, (r * 1.24) / Math.max(2, t0.length) / 0.56) });
    this.words(cx, cy + r * 0.12 + this.fs * 1.9, d.target !== undefined ? `${this.getAttribute("unit") ? `${this.getAttribute("unit")}, ` : ""}target ${fmt(d.target)}` : (this.getAttribute("unit") ?? `of ${fmt(hi)}`), { at: "middle" });
    return cy + r * 0.72 + 12 * u;
  }
  /** One mark for each thing counted. */
  private units(d: Data, W: number, H: number) {
    const u = this.u, fmt = format(this.getAttribute("format"));
    if (d.series) {
      const xs = d.x ?? [], sums = xs.map((_, i) => d.series!.reduce((n, sr) => n + Math.round(sr.values[i] ?? 0), 0)), top = Math.max(...sums), B = 30 * u, T = 26 * u, band = W / xs.length, bw = Math.min(band * 0.84, 70 * u), step = Math.min((H - B - T) / top, 24 * u), hh = step * 0.74, base = H - B;
      xs.forEach((_, i) => { const g = s("g", { "data-i": i }); let n = 0; d.series!.forEach((sr, k) => { for (let j = 0; j < Math.round(sr.values[i] ?? 0); j++) { g.append(s("rect", { x: f1(band * (i + 0.5) - bw / 2), y: f1(base - (n + 1) * step), width: f1(bw), height: f1(hh), rx: f1(Math.min(3 * u, hh / 3)), fill: this.lit(d, i, xs[i]) ? this.color(k, sr) : tint(this.color(k, sr), 34) })); n++; } }); this.add(g); this.grow(g, "translateY(24px)", "0 0", i * Math.min(30, 500 / xs.length)); this.fade(g, i * Math.min(30, 500 / xs.length)); });
      for (const [i, t] of this.xticks(xs, null, W)) this.words(band * (i + 0.5), H - 7 * u, t, { at: "middle" });
      for (const m of ([] as Mark[]).concat(d.mark ?? [])) { const i = xs.findIndex((x) => String(x) === String(m.x)); if (i >= 0) { const x = band * (i + 0.5), t = m.text ?? m.label ?? "", w = this.wide(t, true) / 2; this.words(clamp(x, w, W - w), base - sums[i] * step - 9 * u, t, { at: "middle", cls: "strong halo" }); } }
      this.marks(xs.length, (i) => ({ x: band * (i + 0.5), y: base - (sums[i] * step) / 2, title: String(xs[i]), rows: d.series!.map((sr, k) => ({ name: sr.name, value: fmt(sr.values[i]), color: this.color(k, sr) })) }));
      return H;
    }
    const names = d.labels ?? [], v = (d.values as number[]).map((x) => Math.round(x)), total = v.reduce((a, b) => a + b, 0), said = names.map((nm, i) => `${nm} ${fmt(v[i])}`), line = 30 * u;
    // The names go under the dots, on as many lines as they need.
    const spots: number[][] = []; { let x = 0, y = 0; for (const t of said) { const w = this.wide(t, true) + 18 * u; if (x && x + w > W) { x = 0; y++; } spots.push([x, y]); x += w + 26 * u; } }
    const foot = names.length ? 14 * u + line * ((spots.at(-1)?.[1] ?? 0) + 1) : 0, most = 46 * u;
    let cols = Math.max(1, Math.min(total, Math.round(W / Math.min(Math.sqrt((W * Math.max(40, H - foot)) / total), most)))); while (cols < total && Math.ceil(total / cols) * Math.min(W / cols, most) > H - foot) cols++;
    const step = W / cols, rows = Math.ceil(total / cols), size = Math.min(step, most);
    let n = 0; v.forEach((q, i) => { const g = s("g", { "data-i": i }), c = this.lit(d, i, names[i]) ? `var(--c${(i % 8) + 1})` : tint(`var(--c${(i % 8) + 1})`, 30); for (let j = 0; j < q; j++, n++) g.append(s("circle", { cx: f1((n % cols) * step + step / 2), cy: f1(Math.floor(n / cols) * size + size / 2), r: f1(size * 0.39), fill: c })); this.add(g); this.fade(g, i * 160); });
    said.forEach((t, i) => { const [x, l] = spots[i], y = rows * size + 14 * u + line * (l + 0.5); this.add(s("circle", { cx: x + 6 * u, cy: y, r: 6 * u, fill: `var(--c${(i % 8) + 1})` })); this.words(x + 18 * u, y + this.fs * 0.35, t, { cls: "strong" }); });
    this.marks(v.length, (i) => { const before = v.slice(0, i).reduce((a, b) => a + b, 0) + v[i] / 2; return { x: (before % cols) * step, y: Math.floor(before / cols) * size, title: names[i] ?? "", rows: [{ name: this.getAttribute("unit") ?? "", value: fmt(v[i]) }, { name: "Share", value: `${Math.round((v[i] / total) * 100)}%` }] }; });
    return rows * size + foot;
  }
  private treemap(d: Data, W: number, H: number) {
    const u = this.u, fmt = format(this.getAttribute("format")), items = d.labels!.map((name, i) => ({ name, v: Number(d.values![i]) || 0, i })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v), total = items.reduce((n, x) => n + x.v, 0), hi = items[0].v;
    const out: { it: (typeof items)[0]; x: number; y: number; w: number; h: number }[] = [];
    // Squarified: each strip takes items while that keeps them close to square.
    let x = 0, y = 0, w = W, hh = H, rest = items.map((it) => ({ it, a: (it.v / total) * W * H }));
    while (rest.length) {
      const side = Math.min(w, hh), worst = (l: { a: number }[]) => { const t = l.reduce((n, q) => n + q.a, 0); return Math.max(...l.map((q) => Math.max((side * side * q.a) / (t * t), (t * t) / (side * side * q.a)))); };
      let n = 1; while (n < rest.length && worst(rest.slice(0, n + 1)) <= worst(rest.slice(0, n))) n++;
      const strip = rest.slice(0, n), t = strip.reduce((m, q) => m + q.a, 0), deep = t / side; let off = 0;
      for (const q of strip) { const l = q.a / deep; out.push(w >= hh ? { it: q.it, x, y: y + off, w: deep, h: l } : { it: q.it, x: x + off, y, w: l, h: deep }); off += l; }
      if (w >= hh) { x += deep; w -= deep; } else { y += deep; hh -= deep; }
      rest = rest.slice(n);
    }
    const g2 = 2 * u;
    out.forEach(({ it, x, y, w, h: ph }, q) => {
      const c = d.highlight !== undefined ? (this.lit(d, it.i, it.name) ? "var(--accent)" : tint("var(--accent)", 20)) : this.legible(ramp(0.2 + 0.62 * Math.sqrt(it.v / hi))), g = s("g", { "data-i": q }), ink = this.over(c), big = clamp(Math.sqrt(w * ph) / 7.5, this.fs, this.fs * 2.7), share = fmt(it.v);
      g.append(s("rect", { x: x + g2, y: y + g2, width: Math.max(1, w - 2 * g2), height: Math.max(1, ph - 2 * g2), rx: Math.min(8 * u, w / 6, ph / 6), fill: c }));
      const said = this.cut(it.name, w - 22 * u);
      if (ph > this.fs * 1.9 && (said === it.name || said.length > Math.max(5, it.name.length * 0.6))) { this.words(x + 13 * u, y + 10 * u + this.fs, said, { cls: "strong", fill: ink, into: g }); if (ph > this.fs * 2.4 + big + 14 * u && w > (share.length * big) / 1.7 + 20 * u) this.words(x + 12 * u, y + 12 * u + this.fs + big * 1.08, share, { cls: "big", size: big, fill: ink, into: g }); }
      this.add(g); this.grow(g, "scale(.9)", `${f1(x + w / 2)}px ${f1(y + ph / 2)}px`, q * 40); this.fade(g, q * 40);
    });
    this.marks(out.length, (q) => ({ x: out[q].x + out[q].w / 2, y: out[q].y + out[q].h / 2, title: out[q].it.name, rows: [{ name: this.getAttribute("unit") ?? "", value: fmt(out[q].it.v) }, { name: "Share", value: `${((out[q].it.v / total) * 100).toFixed(out[q].it.v / total < 0.1 ? 1 : 0)}%` }] }));
  }
  /** Where things go: every ribbon is as thick as what it carries. */
  private flow(d: Data, W: number, H: number) {
    const u = this.u, links = d.links!, fmt = format(this.getAttribute("format")), names = [...new Set(links.flatMap((l) => [l.from, l.to]))], depth = new Map(names.map((n) => [n, 0]));
    for (let k = 0; k < names.length; k++) for (const l of links) depth.set(l.to, Math.max(depth.get(l.to)!, Math.min(names.length, depth.get(l.from)! + 1)));
    const D = Math.max(...depth.values()) || 1, size = (n: string) => Math.max(links.filter((l) => l.from === n).reduce((a, l) => a + l.value, 0), links.filter((l) => l.to === n).reduce((a, l) => a + l.value, 0));
    const cols = Array.from({ length: D + 1 }, (_, k) => names.filter((n) => depth.get(n) === k)), gap = 16 * u, k = Math.min(...cols.map((c) => (H - gap * (c.length - 1) - 4) / c.reduce((a, n) => a + size(n), 0))), nw = 14 * u;
    const lw = Math.min(W * 0.2, Math.max(...cols[0].map((n) => this.wide(n, true))) + 14 * u), rw = Math.min(W * 0.24, Math.max(...cols[D].map((n) => this.wide(n, true))) + 14 * u), X = (n: string) => lw + (depth.get(n)! / D) * (W - lw - rw - nw), pos = new Map<string, { y: number; h: number; o: number; i: number }>();
    for (const c of cols) { let y = (H - c.reduce((a, n) => a + size(n) * k, 0) - gap * (c.length - 1)) / 2; for (const n of c) { pos.set(n, { y, h: size(n) * k, o: 0, i: 0 }); y += size(n) * k + gap; } }
    const hue = (n: string) => { const c0 = cols[0].indexOf(n); return this.lit(d, -1, n) ? (d.highlight !== undefined ? "var(--accent)" : c0 >= 0 ? `var(--c${(c0 % 8) + 1})` : "var(--ink)") : tint("var(--muted)", 45); };
    const ord = [...links].map((l, i) => ({ l, i })).sort((a, b) => pos.get(a.l.to)!.y - pos.get(b.l.to)!.y || pos.get(a.l.from)!.y - pos.get(b.l.from)!.y), mid = new Map<number, number[]>();
    for (const { l, i } of ord) {
      const a = pos.get(l.from)!, b = pos.get(l.to)!, t = l.value * k, x0 = X(l.from) + nw, x1 = X(l.to), y0 = a.y + a.o + t / 2, y1 = b.y + b.i + t / 2, m = (x0 + x1) / 2; a.o += t; b.i += t; mid.set(i, [m, (y0 + y1) / 2]);
      const root = cols[0].includes(l.from) ? l.from : (links.find((z) => z.to === l.from)?.from ?? l.from), id = `f${i}`;
      this.add(s("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: x0, x2: x1, y1: 0, y2: 0 }, s("stop", { style: `stop-color:${hue(root)}`, "stop-opacity": 0.62 }), s("stop", { offset: 1, style: `stop-color:${hue(root)}`, "stop-opacity": 0.26 })));
      const p = s("path", { "data-i": i, d: `M${f1(x0)} ${f1(y0)}C${f1(m)} ${f1(y0)} ${f1(m)} ${f1(y1)} ${f1(x1)} ${f1(y1 + 0.02)}`, fill: "none", stroke: `url(#${id})`, "stroke-width": Math.max(1.5, t) }); this.add(p); this.fade(p, 200 + depth.get(l.from)! * 260);
    }
    for (const n of names) { const p = pos.get(n)!, x = X(n), left = depth.get(n) === 0, last = depth.get(n) === D; this.add(s("rect", { x, y: p.y, width: nw, height: Math.max(2, p.h), rx: Math.min(4 * u, p.h / 2), fill: hue(n) })); const tx = left ? x - 9 * u : x + nw + 9 * u, at = left ? "end" : "start", ty = p.y + p.h / 2; this.words(tx, ty - (p.h > 26 * u ? 2 * u : -this.fs * 0.35), this.cut(n, left ? lw : last ? rw : 150 * u), { cls: "strong halo", at }); if (p.h > 26 * u) this.words(tx, ty + this.fs * 1.05, fmt(size(n), true), { at, cls: "halo" }); }
    this.marks(links.length, (i) => ({ x: mid.get(i)![0], y: mid.get(i)![1], title: `${links[i].from} to ${links[i].to}`, rows: [{ name: this.getAttribute("unit") ?? "", value: fmt(links[i].value) }] }));
  }

  // ---- Change ---------------------------------------------------------------------------------------
  /** How a start becomes an end, one step at a time. */
  private waterfall(d: Data, W: number, H: number) {
    const u = this.u, xs = d.x!.map(String), v = d.values as number[], fmt = format(this.getAttribute("format")), isT = (i: number) => (d.total ?? []).includes(xs[i]) || i === 0; let run = 0;
    const st = v.map((x, i) => { const a = isT(i) ? 0 : run, b = isT(i) ? x : run + x; run = b; return { a, b }; }), lo = Math.min(0, ...st.map((q) => q.b)), hi = Math.max(...st.map((q) => Math.max(q.a, q.b))), T = 28 * u, below = st.some((q, i) => Math.min(q.a, q.b) === lo && q.b < q.a), B = (below ? 54 : 32) * u, band = W / xs.length, bw = Math.min(76 * u, band * 0.7);
    // Cut the foot off tall totals when the steps would otherwise be slivers, and say so by leaving them open.
    const Y = (q: number) => T + (H - T - B) * (1 - (q - lo) / (hi - lo || 1));
    this.add(s("line", { x1: 0, x2: W, y1: Y(0), y2: Y(0), stroke: tint("var(--ink)", 42), "stroke-width": 1.2 * u }));
    st.forEach(({ a, b }, i) => {
      const x = band * (i + 0.5), up = b >= a, c = isT(i) ? (b < 0 ? "var(--bad)" : "var(--ink)") : up ? "var(--accent)" : "var(--accent-2)", g = s("g", { "data-i": i }), y = Math.min(Y(a), Y(b)), hh = Math.max(3 * u, Math.abs(Y(a) - Y(b)));
      g.append(s("rect", { x: x - bw / 2, y, width: bw, height: hh, rx: Math.min(6 * u, hh / 2), fill: this.lit(d, i, xs[i]) ? c : tint(c, 32) }));
      if (i < st.length - 1) this.add(s("line", { x1: x + bw / 2, x2: x + band - bw / 2, y1: Y(b), y2: Y(b), stroke: "var(--muted)", "stroke-width": 1.2 * u, "stroke-dasharray": `${2 * u} ${3 * u}` }));
      this.words(x, up ? y - 9 * u : y + hh + 9 + this.fs * 0.78, isT(i) ? fmt(b) : `${v[i] >= 0 ? "+" : ""}${fmt(v[i])}`, { cls: "strong halo", at: "middle", into: g }); this.words(x, H - 8 * u, this.cut(xs[i], band - 6 * u), { at: "middle", cls: isT(i) ? "strong" : "ink" });
      this.add(g); this.grow(g, "scaleY(0)", `0 ${f1(Y(a))}px`, i * 110, 520);
    });
    this.marks(xs.length, (i) => ({ x: band * (i + 0.5), y: (Y(st[i].a) + Y(st[i].b)) / 2, title: xs[i], rows: [{ name: isT(i) ? "Total" : "Change", value: fmt(v[i]) }, ...(isT(i) ? [] : [{ name: "Running total", value: fmt(st[i].b) }])] }));
  }
  private slope(d: Data, W: number, H: number) {
    const u = this.u, xs = (d.x ?? ["Before", "After"]).map(String), sr = d.series!, fmt = format(this.getAttribute("format")), all = sr.flatMap((x) => [x.values[0]!, x.values.at(-1)!]), lo = Math.min(...all), hi = Math.max(...all), T = 40 * u, B = 14 * u;
    const say = (x: Series, i: 0 | 1) => (i ? `${fmt(x.values.at(-1))}  ${x.name}` : `${x.name}  ${fmt(x.values[0])}`), L = Math.min(W * 0.36, Math.max(...sr.map((x) => this.wide(say(x, 0), true))) + 18 * u), R = Math.min(W * 0.36, Math.max(...sr.map((x) => this.wide(say(x, 1), true))) + 18 * u), Y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
    [[L, xs[0]], [W - R, xs.at(-1)!]].forEach(([x, t], i) => { this.add(s("line", { x1: x, x2: x, y1: T - 10 * u, y2: H - B + 8 * u, stroke: tint("var(--ink)", 42), "stroke-width": 1.2 * u })); this.words(x as number, T - 20 * u, t as string, { cls: "strong", at: i ? "start" : "end" }); });
    const place = (i: 0 | 1) => { const l = sr.map((x, k) => ({ k, y: Y(i ? x.values.at(-1)! : x.values[0]!) })).sort((a, b) => a.y - b.y); for (let q = 1; q < l.length; q++) l[q].y = Math.max(l[q].y, l[q - 1].y + this.fs * 1.32); return new Map(l.map((q) => [q.k, q.y])); }, yl = place(0), yr = place(1);
    sr.map((x, k) => ({ x, k, on: d.highlight === undefined ? !x.quiet : this.lit(d, k, x.name) })).sort((a, b) => Number(a.on) - Number(b.on)).forEach(({ x, k, on }) => {
      const a = Y(x.values[0]!), b = Y(x.values.at(-1)!), c = on ? this.color(d.highlight !== undefined ? 0 : k, x) : tint("var(--muted)", 45), g = s("g", { "data-i": k });
      g.append(s("line", { x1: L, x2: W - R, y1: a, y2: b, stroke: c, "stroke-width": (on ? 4 : 2) * u, "stroke-linecap": "round" }), ...[[L, a], [W - R, b]].map(([p, q]) => s("circle", { cx: p, cy: q, r: (on ? 6.5 : 4.5) * u, fill: c, stroke: "var(--bg)", "stroke-width": 2 * u })));
      this.words(L - 14 * u, yl.get(k)! + this.fs * 0.35, this.cut(say(x, 0), L), { at: "end", cls: on ? "strong halo" : "halo", into: g }); this.words(W - R + 14 * u, yr.get(k)! + this.fs * 0.35, this.cut(say(x, 1), R), { cls: on ? "strong halo" : "halo", into: g }); this.add(g); this.fade(g, k * 60);
    });
    this.marks(sr.length, (k) => ({ x: W / 2, y: (Y(sr[k].values[0]!) + Y(sr[k].values.at(-1)!)) / 2, title: sr[k].name, rows: [{ name: xs[0], value: fmt(sr[k].values[0]) }, { name: xs.at(-1)!, value: fmt(sr[k].values.at(-1)) }, { name: "Change", value: fmt(sr[k].values.at(-1)! - sr[k].values[0]!) }] }));
  }

  // ---- Relations and patterns -----------------------------------------------------------------------
  private scatter(d: Data, W: number, H: number, groups: string[]) {
    const u = this.u, p = d.points!, fmt = format(this.getAttribute("format")), xf = format(this.getAttribute("x-format")), wide = this.wide, yt = ticks(Math.min(...p.map((q) => q.y)), Math.max(...p.map((q) => q.y)), Math.max(2, Math.round(H / (76 * u)))), xt = ticks(Math.min(...p.map((q) => q.x)), Math.max(...p.map((q) => q.x)), Math.max(2, Math.round(W / (130 * u))));
    const unit = this.getAttribute("unit"), xu = this.getAttribute("x-unit"), L = Math.max(...yt.map((t) => wide(fmt(t, true)))) + 14 * u, T = (unit ? 32 : 16) * u, B = (xu ? 52 : 30) * u, R = 16 * u, iw = W - L - R, ih = H - T - B, X = (v: number) => L + ((v - xt[0]) / (xt.at(-1)! - xt[0])) * iw, Y = (v: number) => T + ih - ((v - yt[0]) / (yt.at(-1)! - yt[0])) * ih;
    const dash = { stroke: "var(--line)", "stroke-width": 0.9 * u, "stroke-dasharray": `${1.5 * u} ${4.5 * u}`, "stroke-linecap": "round" };
    for (const t of yt) { this.add(s("line", { x1: L, x2: W - R, y1: Y(t), y2: Y(t), ...dash })); this.words(L - 10 * u, Y(t) + this.fs * 0.35, fmt(t, true), { at: "end" }); }
    for (const t of xt) { this.add(s("line", { x1: X(t), x2: X(t), y1: T, y2: T + ih, ...dash })); this.words(X(t), T + ih + 22 * u, xf(t, true), { at: "middle" }); }
    if (unit) this.words(0, 11 * u, unit, { cls: "strong" });
    if (xu) this.words(W - R, H - 5 * u, xu, { at: "end", cls: "strong" });
    const R0 = Math.max(...p.map((q) => q.r ?? 0)) || 1, rad = (q: any) => (q.r ? 5 + Math.sqrt(q.r / R0) * Math.min(38, W / 18) : 7) * (u > 1.3 ? u * 0.8 : 1), col = (q: any) => `var(--c${Math.max(0, groups.indexOf(q.group ?? "")) + 1})`;
    if (this.hasAttribute("trend") && p.length > 2) { const n = p.length, mx = p.reduce((a, q) => a + q.x, 0) / n, my = p.reduce((a, q) => a + q.y, 0) / n, k = p.reduce((a, q) => a + (q.x - mx) * (q.y - my), 0) / (p.reduce((a, q) => a + (q.x - mx) ** 2, 0) || 1), a = Math.min(...p.map((q) => q.x)), b = Math.max(...p.map((q) => q.x)); this.add(s("line", { x1: X(a), x2: X(b), y1: Y(my + k * (a - mx)), y2: Y(my + k * (b - mx)), stroke: "var(--ink)", "stroke-width": 2 * u, "stroke-dasharray": `${7 * u} ${6 * u}`, opacity: 0.55, "stroke-linecap": "round" })); }
    const order = p.map((q, i) => ({ q, i })).sort((a, b) => (b.q.r ?? 0) - (a.q.r ?? 0));
    for (const { q, i } of order) { const on = this.lit(d, i, q.label), c = s("circle", { "data-i": i, cx: f1(X(q.x)), cy: f1(Y(q.y)), r: f1(rad(q)), fill: col(q), "fill-opacity": on ? (q.r ? 0.55 : 0.85) : 0.16, stroke: col(q), "stroke-opacity": on ? 1 : 0.3, "stroke-width": 1.8 * u }); this.add(c); this.grow(c, "scale(0)", `${f1(X(q.x))}px ${f1(Y(q.y))}px`, 60 + (X(q.x) / W) * 420, 560); }
    const taken: number[][] = [];
    order.map((o) => o).filter((o) => o.q.label && this.lit(d, o.i, o.q.label)).sort((a, b) => (b.q.r ?? b.q.y) - (a.q.r ?? a.q.y)).slice(0, 14).forEach(({ q }) => { const w = wide(q.label!, true), inside = q.r && rad(q) * 1.75 > w, tries = inside ? [[X(q.x) - w / 2, Y(q.y) + this.fs * 0.35]] : [[X(q.x) + rad(q) + 7 * u, Y(q.y) + this.fs * 0.35], [X(q.x) - rad(q) - 7 * u - w, Y(q.y) + this.fs * 0.35], [X(q.x) - w / 2, Y(q.y) - rad(q) - 7 * u]]; for (const [x, y] of tries) { const b = [x, y - this.fs, x + w, y + 4]; if (b[2] > W || b[0] < L || taken.some((t) => t[0] < b[2] && t[2] > b[0] && t[1] < b[3] && t[3] > b[1]) || (!inside && p.some((o) => o !== q && X(o.x) + rad(o) > b[0] && X(o.x) - rad(o) < b[2] && Y(o.y) + rad(o) > b[1] && Y(o.y) - rad(o) < b[3]))) continue; taken.push(b); this.fade(this.words(x, y, q.label!, { cls: "strong halo" }), 600); break; } });
    const dots = () => [...this.svg.querySelectorAll<SVGElement>("circle[data-i]")];
    this.reads(p.length, (x, y) => { let b = -1, bd = (44 * u) ** 2; p.forEach((q, i) => { const dd = Math.max(0, Math.hypot(X(q.x) - x, Y(q.y) - y) - rad(q)) ** 2; if (dd < bd) { bd = dd; b = i; } }); return b; }, (i) => { dots().forEach((m) => (m.style.opacity = Number(m.dataset.i) === i ? "1" : ".3")); this.show(X(p[i].x), Y(p[i].y), p[i].label ?? p[i].group ?? "", [{ name: unit ?? "y", value: fmt(p[i].y) }, { name: xu ?? "x", value: xf(p[i].x) }]); }, () => { this.hush(); dots().forEach((m) => (m.style.opacity = "")); });
  }
  private scale(y: number, W: number, lo: number, hi: number, fmt: (v: number, a?: boolean) => string) { const u = this.u, w = Math.min(150 * u, W * 0.4), a = fmt(lo, true), b = fmt(hi, true), x1 = W - this.wide(b) - 8 * u, x0 = x1 - w; for (let i = 0; i < 5; i++) this.add(s("rect", { x: x0 + (i * w) / 5, y, width: w / 5 - 2 * u, height: 9 * u, rx: 2.5 * u, fill: ramp(i / 4) })); this.words(x0 - 8 * u, y + 8.500 * u, a, { at: "end" }); this.words(W, y + 8.500 * u, b, { at: "end" }); }
  private heat(d: Data, W: number, room = 0) {
    const u = this.u, rows = d.rows!, cols = d.cols!, v = d.values as (number | null)[][], fmt = format(this.getAttribute("format")), all = v.flat().filter((x): x is number => x !== null && x !== undefined), lo = Math.min(...all), hi = Math.max(...all);
    const L = Math.min(W * 0.3, Math.max(...rows.map((r) => this.wide(r))) + 14 * u), cw = (W - L) / cols.length, T = 26 * u, ch = room ? clamp((room - T - 30 * u) / rows.length, this.fs * 1.15, cw * 1.6) : clamp(cw * 0.72, 26 * u, 54 * u), H = T + rows.length * ch + 30 * u, step = Math.ceil((Math.max(...cols.map((c) => this.wide(c))) + 10 * u) / cw), g2 = 1.5 * u, words = cw > Math.max(...all.map((x) => this.wide(fmt(x), true))) + 12 * u;
    cols.forEach((c, j) => j % step === 0 && this.words(L + j * cw + cw / 2, 14 * u, c, { at: "middle" }));
    rows.forEach((r, i) => { this.words(L - 12 * u, T + i * ch + ch / 2 + this.fs * 0.35, r, { at: "end", cls: "ink" }); const g = s("g", {}); cols.forEach((_, j) => { const x = v[i]?.[j] ?? null, t = x === null ? 0 : (x - lo) / (hi - lo || 1), c = x === null ? tint("var(--ink)", 4) : words ? this.legible(ramp(t)) : ramp(t); g.append(s("rect", { "data-i": i * cols.length + j, x: f1(L + j * cw + g2), y: f1(T + i * ch + g2), width: f1(cw - 2 * g2), height: f1(ch - 2 * g2), rx: f1(Math.min(7 * u, cw / 4)), fill: c })); if (words && x !== null) this.words(L + j * cw + cw / 2, T + i * ch + ch / 2 + this.fs * 0.35, fmt(x), { at: "middle", cls: "strong", fill: this.over(c), into: g }); }); this.add(g); this.fade(g, i * 60); });
    this.scale(H - 14 * u, W, lo, hi, fmt);
    const n = cols.length, cells = () => [...this.svg.querySelectorAll<SVGElement>("rect[data-i]")];
    this.reads(rows.length * n, (x, y) => { const j = Math.floor((x - L) / cw), i = Math.floor((y - T) / ch); return i >= 0 && j >= 0 && i < rows.length && j < n ? i * n + j : -1; }, (k) => { const i = Math.floor(k / n), j = k % n; cells().forEach((c) => { const on = c.dataset.i === String(k); c.setAttribute("stroke", on ? "var(--ink)" : "none"); c.setAttribute("stroke-width", String(2 * u)); }); this.show(L + j * cw + cw / 2, T + i * ch + ch / 2, `${rows[i]}, ${cols[j]}`, [{ name: this.getAttribute("unit") ?? "", value: fmt(v[i]?.[j]) }]); }, () => { this.hush(); cells().forEach((c) => c.setAttribute("stroke", "none")); });
    return H;
  }
  /** A year at a glance: weeks across, days down. */
  private calendar(d: Data, W: number, room = 0) {
    const u = this.u, fmt = format(this.getAttribute("format")), days = d.x!.map((x, i) => ({ t: Date.parse(String(x)), v: d.values![i] as number | null })).filter((x) => !Number.isNaN(x.t)).sort((a, b) => a.t - b.t), t0 = days[0].t, wd = (t: number) => (new Date(t).getUTCDay() + 6) % 7, start = t0 - wd(t0) * DAY, weeks = Math.floor((days.at(-1)!.t - start) / DAY / 7) + 1, all = days.map((x) => x.v).filter((x): x is number => x !== null), lo = Math.min(...all), hi = Math.max(...all);
    const L = 34 * u, T = 22 * u, per = Math.max(4, Math.min(weeks, Math.floor((W - L) / (13 * u)))), bands = Math.ceil(weeks / per), c = Math.min((W - L) / per, room ? Math.max(9 * u, ((room - 24 * u) / bands - T - 12 * u) / 7) : 26 * u), bh = 7 * c + T + 12 * u, at = (t: number) => { const w = Math.floor((t - start) / DAY / 7), b = Math.floor(w / per); return [L + (w % per) * c, b * bh + T + wd(t) * c]; };
    for (let b = 0; b < bands; b++) ["Mon", "Wed", "Fri"].forEach((n, i) => this.words(0, b * bh + T + (i * 2 + 0.5) * c + this.fs * 0.33, n, { size: this.fs * 0.9 }));
    const g = s("g"); this.add(g); let last = -1;
    days.forEach((x, i) => { const [px, py] = at(x.t), m = new Date(x.t).getUTCMonth(); if (m !== last && (last < 0 || wd(x.t) < 7)) { if (last < 0 || new Date(x.t).getUTCDate() < 8) this.words(px, py - (wd(x.t) + 0.55) * c, MONTHS[m], { cls: "ink" }); last = m; } g.append(s("rect", { "data-i": i, x: f1(px + u), y: f1(py + u), width: f1(c - 2 * u), height: f1(c - 2 * u), rx: f1(Math.min(4 * u, c / 4)), fill: x.v === null ? tint("var(--ink)", 4) : ramp((x.v - lo) / (hi - lo || 1)) })); });
    this.fade(g, 0); const H = bands * bh + 24 * u; this.scale(H - 14 * u, W, lo, hi, fmt);
    this.marks(days.length, (i) => { const [x, y] = at(days[i].t); return { x: x + c / 2, y: y + c / 2, title: longDate(days[i].t, false), rows: [{ name: this.getAttribute("unit") ?? "", value: fmt(days[i].v) }] }; });
    return H;
  }
}
const longDate = (t: number, month: boolean) => { const d = new Date(t); return `${month ? "" : `${d.getUTCDate()} `}${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
/** Figures that turn back on themselves more often than not: a curve through them would invent hills. */
function jagged(v: (number | null | undefined)[]) { const p = v.filter((x): x is number => x !== null && x !== undefined); if (p.length < 5) return false; const all = Math.max(...p) - Math.min(...p); let turns = 0; for (let i = 1; i < p.length - 1; i++) { const a = p[i] - p[i - 1], b = p[i + 1] - p[i]; if (a * b < 0 && Math.min(Math.abs(a), Math.abs(b)) > all * 0.12) turns++; } return turns >= (p.length - 2) * 0.45; }
/** A smooth line that never swings past its own points. */
function curve(p: number[][], straight: boolean) {
  if (straight || p.length < 3) return `M${p.map((q) => `${f1(q[0])} ${f1(q[1])}`).join("L")}`;
  const n = p.length, dx: number[] = [], m: number[] = [], t: number[] = [];
  for (let i = 0; i < n - 1; i++) { dx.push(p[i + 1][0] - p[i][0] || 1e-6); m.push((p[i + 1][1] - p[i][1]) / dx[i]); }
  t.push(m[0]); for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i])); t.push(m[n - 2]);
  let d = `M${f1(p[0][0])} ${f1(p[0][1])}`;
  for (let i = 0; i < n - 1; i++) d += `C${f1(p[i][0] + dx[i] / 3)} ${f1(p[i][1] + (t[i] * dx[i]) / 3)} ${f1(p[i + 1][0] - dx[i] / 3)} ${f1(p[i + 1][1] - (t[i + 1] * dx[i]) / 3)} ${f1(p[i + 1][0])} ${f1(p[i + 1][1])}`;
  return d;
}
/** A bar with rounded corners at its data end only. */
function bar(x: number, a: number, w: number, b: number, r: number, gap: number) {
  const up = b <= a, len = Math.abs(a - b), q = Math.min(r, len), base = a - (up ? gap : -gap), k = up ? 1 : -1;
  if (len <= gap) return `M${f1(x)} ${f1(base)}h${f1(w)}`;
  return `M${f1(x)} ${f1(base)}V${f1(b + k * q)}q0 ${f1(-k * q)} ${f1(q)} ${f1(-k * q)}h${f1(w - 2 * q)}q${f1(q)} 0 ${f1(q)} ${f1(k * q)}V${f1(base)}z`;
}
/** A box with its own radius on each side. */
const box = (x: number, y: number, w: number, hh: number, l: number, r: number) => { l = Math.min(l, w / 2); r = Math.min(r, w / 2); return `M${f1(x + l)} ${f1(y)}h${f1(w - l - r)}q${f1(r)} 0 ${f1(r)} ${f1(r)}v${f1(hh - 2 * r)}q0 ${f1(r)} ${f1(-r)} ${f1(r)}h${f1(-(w - l - r))}q${f1(-l)} 0 ${f1(-l)} ${f1(-l)}v${f1(-(hh - 2 * l))}q0 ${f1(-l)} ${f1(l)} ${f1(-l)}z`; };
/** A slice of a ring with softened corners. */
function slice(cx: number, cy: number, R: number, Q: number, a: number, b: number, c: number) {
  const L = b - a > Math.PI ? 1 : 0, p = (r: number, t: number) => `${f1(cx + r * Math.cos(t))} ${f1(cy + r * Math.sin(t))}`; c = Math.min(c, ((b - a) * Q) / 2.2); const o = c / R, i = c / Q;
  return `M${p(R, a + o)}A${f1(R)} ${f1(R)} 0 ${L} 1 ${p(R, b - o)}Q${p(R, b)} ${p(R - c, b)}L${p(Q + c, b)}Q${p(Q, b)} ${p(Q, b - i)}A${f1(Q)} ${f1(Q)} 0 ${L} 0 ${p(Q, a + i)}Q${p(Q, a)} ${p(Q + c, a)}L${p(R - c, a)}Q${p(R, a)} ${p(R, a + o)}Z`;
}
define("af-chart", Chart);

/**
 * <af-stat label="Orders" value="1284" was="1102" format="0,0" spark="3 5 4 8">: one number that matters,
 * how it moved, and its recent shape.
 */
class Stat extends HTMLElement {
  static observedAttributes = ["value", "was", "label", "format", "note", "spark"];
  private n = 0;
  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      css(this as any, `:host{display:block;container-type:inline-size;color:var(--ink);font-family:var(--font-body);min-width:0}
.l{font-size:max(.875em,13px);font-weight:550;color:var(--muted);line-height:1.3}.v{display:flex;align-items:flex-end;justify-content:space-between;gap:.8em;margin-top:.25em}
b{font-family:var(--font-display);font-weight:var(--display-weight);letter-spacing:var(--display-tracking);font-size:clamp(2em,17cqi,var(--stat-size,3.4em));line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}:host([size=xl]) b{font-size:clamp(3em,26cqi,11em);line-height:.92}
.d{display:inline-flex;align-items:center;gap:.35em;margin-top:.75em;font-size:max(.875em,13px);font-weight:600;line-height:1.35}.d svg{width:.8em;height:.8em;flex:none}.d .q{font-weight:450;color:var(--muted)}.up{color:var(--good)}.down{color:var(--bad)}.flat{color:var(--muted)}
af-chart{flex:1;max-width:9em;min-width:4em}@container(max-width:170px){af-chart{display:none}}`);
      this.shadowRoot!.append(h("div"));
      af?.onTheme?.(() => this.draw());
    }
    this.draw();
    new ResizeObserver(() => this.fit()).observe(this);
    arrive(this, () => this.count());
  }
  /** The figure keeps to its own column: first the little line beside it goes, then the figure gets smaller. */
  private fit() {
    const b = this.shadowRoot!.querySelector<HTMLElement>("b"), v = b?.parentElement, line = v?.querySelector<HTMLElement>("af-chart"); if (!b || !v?.clientWidth) return;
    b.style.fontSize = ""; const now = b.textContent, size = parseFloat(getComputedStyle(b).fontSize); b.textContent = this.full; const w = b.scrollWidth; b.textContent = now;
    if (line) line.style.display = w + size * 0.9 + 60 > v.clientWidth ? "none" : "";
    if (w > v.clientWidth) b.style.fontSize = `${Math.floor(size * (v.clientWidth / w) * 0.99)}px`;
  }
  private full = "";
  attributeChangedCallback() { if (this.shadowRoot?.firstChild) this.draw(); }
  private draw() {
    const v = Number(this.getAttribute("value")), f = format(this.getAttribute("format")), was = this.getAttribute("was"), good = this.getAttribute("good") ?? "up", kids: Node[] = [];
    this.n = v;
    kids.push(h("div", { class: "l" }, this.getAttribute("label") ?? ""));
    this.full = Number.isNaN(v) ? (this.getAttribute("value") ?? "–") : f(v);
    const row = h("div", { class: "v" }, h("b", {}, this.full)), pts = (this.getAttribute("spark") ?? "").match(/-?[\d.]+/g)?.map(Number);
    if (pts && pts.length > 1) { const c = document.createElement("af-chart") as any; c.setAttribute("type", "spark"); c.setAttribute("height", "40"); c.data = { values: pts }; row.append(c); }
    kids.push(row);
    const note = this.getAttribute("note");
    if (was !== null && Number(was)) {
      const k = (v - Number(was)) / Math.abs(Number(was)), flat = Math.abs(k) < 0.0005, up = k > 0, cls = flat || good === "none" ? "flat" : (up ? "up" : "down") === good ? "up" : "down", t = document.createElement("template");
      t.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" d="${flat ? "M0 5h12v2H0z" : up ? "M6 1l5.500 9h-11z" : "M6 11L.5 2h11z"}"/></svg>`;
      kids.push(h("div", { class: `d ${cls}` }, t.content.firstChild!, `${flat ? "No change" : `${up ? "Up" : "Down"} ${Math.abs(k * 100).toFixed(Math.abs(k) < 0.1 ? 1 : 0)}%`}`, h("span", { class: "q" }, note ?? `from ${f(Number(was))}`)));
    } else if (note) kids.push(h("div", { class: "d" }, h("span", { class: "q" }, note)));
    this.shadowRoot!.firstChild!.replaceWith(h("div", {}, ...kids));
  }
  private count() { const b = this.shadowRoot!.querySelector("b"), f = format(this.getAttribute("format")), to = this.n; if (!b || Number.isNaN(to)) return; const t0 = performance.now(); const tick = (t: number) => { const k = Math.min(1, (t - t0) / 800), e = 1 - (1 - k) ** 4, whole = Number.isInteger(to); b.textContent = f(k === 1 ? to : whole ? Math.round(to * e) : to * e); if (k < 1 && this.isConnected) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
}
define("af-stat", Stat);
