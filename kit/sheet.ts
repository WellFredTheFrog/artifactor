import { af, clamp, css, define, h, measure, parsed, ratio, rgb, type RGB } from "./_base.ts";
import { colName, Err, evaluate, FUNCTIONS, ref, shift, type Val } from "./_formula.ts";
import { shared, type Item } from "./_shared.ts";
import "./chart.ts";
import "./ui.ts";

/**
 * <af-sheet>: a small spreadsheet people fill in together. Starts from an ordinary table in the page.
 * Anything else on the page can follow its cells: words and stats with data-cell, sliders and fields
 * with data-cell (which write to it), and charts with data-x and data-y.
 */
interface Cell extends Item { v?: string; f?: string; b?: boolean; k?: "in" | "head" | "total" | "title" | "note" }
type Look = { show?: "bar" | "heat"; options?: string[]; f?: string };
class Sheet extends HTMLElement {
  private data!: ReturnType<typeof shared<Cell>>;
  private rows = 0; private cols = 0;
  private at = { c: 0, r: 0 }; private end = { c: 0, r: 0 };
  private memo = new Map<string, Val>(); private open = new Set<string>();
  private grid!: HTMLTableElement; private line!: HTMLInputElement; private box!: HTMLInputElement; private name!: HTMLElement; private sum!: HTMLElement;
  private editing = false; private room: any; private others: any[] = [];
  private widths: number[] = []; private looks: Look[] = []; private deep = 50; private mine = new Map<string, Cell>(); private sizes = false; private cut: { c: number; r: number; w: number; h: number; text: string } | null = null;

  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" });
    css(this as any, `
:host{display:flex;flex-direction:column;position:relative;font-family:var(--font-body);font-size:15.5px;color:var(--ink);border-radius:min(var(--radius),14px);box-shadow:0 0 0 1px var(--line);overflow:clip;background:var(--bg);max-height:min(78vh,760px);min-height:0}:host([fill]){position:fixed;inset:0;max-height:none;box-shadow:none;border-radius:0}
.top{display:flex;align-items:stretch;border-bottom:1px solid var(--line);background:var(--bg);flex:none;height:44px}.name{flex:none;min-width:58px;padding:0 10px;box-sizing:border-box;display:grid;place-items:center;font-weight:650;font-size:14px;font-variant-numeric:tabular-nums}.top input{flex:1;min-width:0;border:0;border-left:1px solid var(--line);padding:0 14px;background:none;color:inherit;font:14.5px var(--font-mono);outline:none}.top input:focus{box-shadow:inset 0 0 0 2px var(--accent-ink)}
.top button{all:unset;box-sizing:border-box;min-width:42px;padding:0 11px;display:grid;place-items:center;font-weight:620;font-size:14px;cursor:pointer;white-space:nowrap;color:var(--muted)}.top button:hover{color:var(--ink);background:color-mix(in oklab,var(--ink) 6%,transparent)}.top button:focus-visible{outline:2px solid var(--accent-ink);outline-offset:-2px}
.sc{flex:1;min-height:0;overflow:auto;position:relative;outline:none;overscroll-behavior:contain;scrollbar-width:thin}table{border-collapse:separate;border-spacing:0;table-layout:fixed;width:max-content}
th{position:sticky;background:var(--surface);color:var(--muted);font-weight:500;font-size:12.5px;user-select:none;z-index:3;transition:background .12s}thead th{top:0;height:26px;border-bottom:1px solid var(--line)}tbody th{left:0;width:40px;min-width:40px;border-right:1px solid var(--line);font-variant-numeric:tabular-nums}thead th:first-child{left:0;z-index:5;width:40px;border-right:1px solid var(--line)}th.on{color:var(--ink);font-weight:680;background:color-mix(in oklab,var(--accent) 20%,var(--surface))}thead th i{position:absolute;right:-4px;top:0;width:9px;height:100%;cursor:col-resize;z-index:1}thead th i:hover{background:linear-gradient(90deg,transparent 3px,var(--accent-ink) 3px 6px,transparent 6px)}
td{--g:color-mix(in oklab,var(--line) 62%,transparent);height:35px;padding:0 12px;box-sizing:border-box;border-bottom:1px solid var(--g);border-right:1px solid color-mix(in oklab,var(--line) 34%,transparent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:cell;position:relative;user-select:none}
td.n{text-align:right;font-variant-numeric:tabular-nums lining-nums}td.b{font-weight:660}td.head{font-weight:660;font-size:14px;background:var(--bg);border-bottom:2px solid var(--ink);border-right-color:transparent;vertical-align:bottom;padding-bottom:8px;height:40px}td.stick{position:sticky;top:26px;z-index:2}td.total{font-weight:680;border-top:2px solid var(--ink);border-bottom-color:transparent;border-right-color:transparent;height:42px;background:var(--bg)}td.neg{color:var(--bad)}td.err{color:var(--bad);font-size:13px;font-weight:600}
:host(:not([used])) td.cur{box-shadow:none}:host(:not([used])) td.in.cur{box-shadow:inset 0 0 0 1px color-mix(in oklab,var(--accent) 30%,var(--bg))}:host(:not([used])) th.on{background:var(--surface);color:var(--muted);font-weight:500}
td.in{color:color-mix(in oklab,var(--accent-ink) 72%,var(--ink));font-weight:600;background:color-mix(in oklab,var(--accent) 12%,var(--bg));box-shadow:inset 0 0 0 1px color-mix(in oklab,var(--accent) 30%,var(--bg))}td.in.neg{color:var(--bad)}
td.title{overflow:visible;height:62px;font:var(--display-weight) calc(27px*var(--display-scale,1))/1 var(--font-display);letter-spacing:var(--display-tracking);border-color:transparent;text-align:left}td.note{overflow:visible;color:var(--muted);border-color:transparent;text-align:left;font-size:15px}td.void{border-color:transparent}
td.bar{background:linear-gradient(90deg,color-mix(in oklab,var(--c,var(--c1)) 30%,var(--bg)) var(--p),transparent var(--p)) 0 50%/100% calc(100% - 12px) no-repeat}td.heat{background:color-mix(in oklab,var(--c1) var(--p),var(--bg))}
td.sel{background-color:color-mix(in oklab,var(--accent) 17%,var(--bg))}td.cur{box-shadow:inset 0 0 0 2px var(--accent-ink)}td .who{position:absolute;right:0;top:0;padding:0 6px;border-radius:0 0 0 6px;font:600 11px/15px var(--font-body);color:#fff;background:var(--k);max-width:100%;overflow:hidden;text-overflow:ellipsis}td[data-who]{box-shadow:inset 0 0 0 2px var(--k)}
td svg{width:17px;height:17px;display:block;margin:auto;color:var(--good)}td.pick::after{content:"";position:absolute;right:11px;top:50%;width:6px;height:6px;margin-top:-5px;border:solid var(--muted);border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}td.pick{padding-right:28px}
.edit{position:absolute;z-index:6;box-sizing:border-box;border:2px solid var(--accent-ink);padding:0 10px;background:var(--bg);color:var(--ink);font:15.5px var(--font-body);outline:none;display:none;box-shadow:0 6px 20px -4px rgba(10,10,20,.3)}
.foot{flex:none;display:flex;justify-content:space-between;gap:16px;padding:8px 14px;border-top:1px solid var(--line);color:var(--muted);font-size:14px;font-variant-numeric:tabular-nums}.foot:not(:has(:not(:empty))){display:none}
:host([plain]){box-shadow:none;border-radius:0;max-height:none}:host([plain]) :is(.top,thead,tbody th,col:first-child){display:none}:host([plain]) td{border-right-color:transparent}:host([plain]) td.stick{top:0}:host([plain]) table{width:100%}:host([plain]) td:first-child,:host([plain]) tbody th+td:not(.in){padding-left:0}
@media(max-width:600px){.top button{display:none}td{height:40px}}@media print{:host{max-height:none!important;box-shadow:none}.top,.foot,thead,tbody th{display:none}}`);
    measure();
    parsed(() => this.start());
  }
  private start() {
    const seed = this.seed();
    this.name = h("div", { class: "name" }, "A1");
    this.line = h("input", { "aria-label": "Cell contents", spellcheck: "false", autocomplete: "off" });
    this.box = h("input", { class: "edit", "aria-label": "Edit cell", spellcheck: "false", autocomplete: "off" });
    this.sum = h("span"); this.shades(); af?.onTheme?.(() => { this.shades(); if (this.data) this.draw(); });
    this.grid = h("table", { role: "grid", "aria-label": this.getAttribute("label") ?? "Sheet" });
    const sc = h("div", { class: "sc", tabIndex: 0 }, this.grid, this.box);
    this.shadowRoot!.append(h("div", { class: "top" }, this.name, this.line, h("button", { title: "Bold (Ctrl+B)", "aria-label": "Bold", onclick: () => this.style2("b") }, "B"), h("button", { title: "Change how numbers are shown", "aria-label": "Number format", onclick: () => this.style2("f") }, "0.0"), h("button", { title: "Save as CSV", onclick: () => this.csv() }, "CSV")), sc, h("div", { class: "foot" }, h("span", { class: "hint" }), this.sum));
    this.data = shared<Cell>(this.getAttribute("collection") ?? "sheet", () => seed, () => { this.grow(); this.draw(); });
    for (const c of seed) this.data.items.set(c.id, c);
    this.fitCols();
    this.grow(); this.draw(); this.bind();
    af.ready.then(() => { this.hint(); this.meet(); });
    af._.hear("me", () => this.hint());
    sc.addEventListener("pointerdown", (e) => this.down(e));
    sc.addEventListener("dblclick", () => this.edit());
    sc.addEventListener("keydown", (e) => this.key(e));
    sc.addEventListener("copy", (e) => this.copy(e)); sc.addEventListener("cut", (e) => { this.copy(e); this.wipe(); }); sc.addEventListener("paste", (e) => this.paste(e));
    this.line.addEventListener("focus", () => { if (!this.data.canWrite) this.line.blur(); });
    this.line.addEventListener("keydown", (e) => { if (e.key === "Enter") { this.put(this.at, this.line.value); this.move(0, 1); sc.focus(); } if (e.key === "Escape") { this.draw(); sc.focus(); } e.stopPropagation(); });
    this.line.addEventListener("change", () => this.put(this.at, this.line.value));
    this.box.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") { this.close(false); sc.focus(); } if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); this.close(true); this.move(e.key === "Tab" ? (e.shiftKey ? -1 : 1) : 0, e.key === "Enter" ? (e.shiftKey ? -1 : 1) : 0); sc.focus(); } });
    this.box.addEventListener("blur", () => this.close(true));
    af.keep(() => [this.at, sc.scrollTop, sc.scrollLeft], ([at, y, x]: any) => { this.at = this.end = at; sc.scrollTo(x, y); this.draw(); });
  }
  private hint() { this.shadowRoot!.querySelector(".hint")!.textContent = this.data.canWrite ? "" : "View only"; this.line.readOnly = !this.data.canWrite; }
  /** Starting cells come from a <table>, or from JSON: {"cells": {"A1": "Rent", "B1": "=…"}}. */
  private seed(): Cell[] {
    const out: Cell[] = [], put = (c: number, r: number, v: string, x: Partial<Cell> = {}) => { if (v !== "") out.push({ id: `${colName(c)}${r + 1}`, v, ...x }); };
    const t = this.querySelector("table"), js = this.querySelector("script")?.textContent;
    if (t) [...t.rows].forEach((row, r) => { let c = 0; for (const td of row.cells) { const top = td.tagName === "TH" && (row.parentElement?.tagName === "THEAD" || td.dataset.k === "head"), k = td.dataset.k ?? (top ? "head" : row.parentElement?.tagName === "TFOOT" ? "total" : td.matches(".input,.in,[data-input]") ? "in" : td.matches(".title") ? "title" : td.matches(".note") ? "note" : undefined), f = td.dataset.format; if (k && !/^(in|head|total|title|note)$/.test(k)) console.error(`af-sheet: data-k="${k}" isn't one of in, head, total, title, note.`);
      if (top) { const l: Look = {}; if (td.dataset.bar !== undefined) l.show = "bar"; if (td.dataset.heat !== undefined) l.show = "heat"; if (f) l.f = f; if (td.dataset.options) l.options = td.dataset.options.split(",").map((o) => o.trim()); if (Object.keys(l).length) this.looks[c] = l; }
      put(c, r, (td.dataset.f ?? td.textContent ?? "").trim(), { ...(k ? { k: k as any } : {}), ...(f && !top ? { f } : {}), ...(td.tagName === "TH" ? { b: true } : {}) }); if (td.dataset.width) this.widths[c] = Number(td.dataset.width); c += td.colSpan; } });
    else if (js) try { const d = JSON.parse(js); for (const [id, v] of Object.entries(d.cells ?? d)) out.push({ id, ...(typeof v === "object" && v ? (v as object) : { v: String(v) }) } as Cell); (d.widths ?? []).forEach((w: number, i: number) => (this.widths[i] = w)); } catch (e) { console.error(`This sheet's starting cells aren't valid JSON: ${(e as Error).message}`); }
    this.replaceChildren();
    return out;
  }
  private grow() {
    let r = 0, c = 0;
    for (const id of this.data.items.keys()) { const p = ref(id); if (p) { r = Math.max(r, p.r); c = Math.max(c, p.c); } }
    if (this.hasAttribute("plain")) { if (r + 1 !== this.rows || c + 1 !== this.cols || !this.grid.rows.length) { this.rows = r + 1; this.cols = c + 1; this.build(); } return; }
    let wide = 0, need = 0; while (wide < this.clientWidth - 40 && need < 60) wide += this.width(need++);
    const rows = Math.min(1000, Math.max(Number(this.getAttribute("rows")) || 0, r + 3, this.hasAttribute("fill") ? Math.ceil(innerHeight / 35) : 8)), cols = Math.min(60, Math.max(Number(this.getAttribute("cols")) || 0, c + 2, need, 4));
    if (rows > this.rows || cols > this.cols || !this.grid.rows.length) { this.rows = Math.max(rows, this.rows); this.cols = Math.max(cols, this.cols); this.build(); }
  }
  /** How strong heat can get before the figures on it are hard to read. */
  private shades() { const a = rgb("var(--c1)", this), b = rgb("var(--bg)", this), ink = rgb("var(--ink)", this); for (this.deep = 78; this.deep > 26; this.deep -= 4) { const k = this.deep / 100; if (ratio([0, 1, 2].map((i) => a[i] * k + b[i] * (1 - k)) as RGB, ink) >= 5) break; } }
  private width(c: number) { return this.widths[c] ?? (c === 0 ? 150 : 108); }
  /** Columns start as wide as what's in them. */
  private fitCols() {
    if (this.sizes) return; this.sizes = true;
    const most: number[] = [];
    for (const [id, cell] of this.data.items) { const p = ref(id); if (!p || cell.k === "title" || cell.k === "note") continue; most[p.c] = Math.max(most[p.c] ?? 0, this.show(this.val(p.c, p.r), cell, p.c).length * (cell.b || cell.k ? 8.7 : 8.1) + 30 + (this.looks[p.c]?.options ? 18 : 0) + (this.looks[p.c]?.show === "bar" ? 40 : 0)); }
    // A column left empty between two others is only there to part them.
    for (let c = 1; c < most.length - 1; c++) if (most[c] === undefined || [...this.data.items.values()].every((x) => ref(x.id)?.c !== c || !x.v)) this.widths[c] ??= 34;
    most.forEach((w, c) => { this.widths[c] ??= Math.round(clamp(w, c ? 92 : 130, 320)); });
  }
  private build() {
    const w = (c: number) => this.width(c);
    this.grid.replaceChildren(h("colgroup", {}, h("col", { style: "width:40px" }), ...Array.from({ length: this.cols }, (_, c) => h("col", { style: `width:${w(c)}px` }))),
      h("thead", {}, h("tr", {}, h("th"), ...Array.from({ length: this.cols }, (_, c) => { const g = h("i"); g.addEventListener("pointerdown", (e) => { e.stopPropagation(); const x = e.clientX, was = w(c); g.setPointerCapture(e.pointerId); g.onpointermove = (m) => { this.widths[c] = Math.max(48, was + m.clientX - x); (this.grid.querySelectorAll("col")[c + 1] as HTMLElement).style.width = `${this.widths[c]}px`; }; g.onpointerup = () => (g.onpointermove = null); }); return h("th", { scope: "col" }, colName(c), g); }))),
      h("tbody", {}, ...Array.from({ length: this.rows }, (_, r) => h("tr", {}, h("th", { scope: "row" }, String(r + 1)), ...Array.from({ length: this.cols }, () => h("td", { role: "gridcell" }))))));
  }
  private td(c: number, r: number) { return this.grid.tBodies[0]?.rows[r]?.cells[c + 1] as HTMLTableCellElement | undefined; }

  /** Values are worked out when asked for, once per change; a loop shows up as #CIRC!. */
  private val = (c: number, r: number): Val => {
    const id = `${colName(c)}${r + 1}`;
    if (this.memo.has(id)) return this.memo.get(id)!;
    const raw = (this.mine.get(id) ?? this.data.items.get(id))?.v;
    if (raw === undefined || raw === null || raw === "") return null;
    if (!raw.startsWith("=")) { const v = literal(raw); this.memo.set(id, v); return v; }
    if (this.open.has(id)) return new Err("#CIRC!");
    this.open.add(id);
    const v = evaluate(raw.slice(1), this.val);
    this.open.delete(id);
    this.memo.set(id, v);
    return v;
  };
  private show(v: Val, cell?: Cell, c = -1): string {
    if (v === null) return "";
    if (v instanceof Err) return v.code;
    if (typeof v === "boolean") return v ? "Yes" : "No";
    if (typeof v === "string") return v;
    const f = cell?.f ?? auto(cell?.v) ?? this.looks[c]?.f;
    if (!f) return `${v < 0 ? "−" : ""}${Math.abs(Number(v.toFixed(Math.abs(v) >= 1000 ? 2 : 4))).toLocaleString("en", { maximumFractionDigits: cell?.v?.startsWith("=") ? 2 : 4 })}`;
    // Whatever stands around the digits is kept: "£0,0", "0.0%", "0,0 kg", "+0%".
    const m = f.match(/^([^0#]*)([0#][0#,]*)(?:\.(0+))?(.*)$/); if (!m) return String(v);
    const d = m[3]?.length ?? 0, n = m[4].startsWith("%") ? v * 100 : v, plus = m[1].startsWith("+"), pre = plus ? m[1].slice(1) : m[1];
    return `${n < 0 && Number(Math.abs(n).toFixed(d)) ? "−" : plus && n > 0 ? "+" : ""}${pre}${Math.abs(n).toLocaleString("en", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: m[2].includes(",") || Math.abs(n) >= 10000 })}${m[4]}`;
  }
  private draw() {
    this.memo.clear();
    const [c0, c1] = [Math.min(this.at.c, this.end.c), Math.max(this.at.c, this.end.c)], [r0, r1] = [Math.min(this.at.r, this.end.r), Math.max(this.at.r, this.end.r)], many = c0 !== c1 || r0 !== r1;
    const picked: number[] = [];
    // Bars and heat are measured against their own column, leaving out its heading and total.
    const scale = this.looks.map((l, c) => { if (!l?.show) return null; let hi = 0, lo = Infinity; for (let r = 0; r < this.rows; r++) { const k = this.data.items.get(`${colName(c)}${r + 1}`)?.k, v = this.val(c, r); if (typeof v === "number" && k !== "total" && k !== "head") { hi = Math.max(hi, Math.abs(v)); lo = Math.min(lo, v); } } return { hi: hi || 1, lo }; });
    // Headings and totals run the whole width, blank cells included.
    const row: string[] = []; let last = 0;
    for (const [id, x] of this.data.items) { const p = ref(id); if (!p) continue; if (x.v) last = Math.max(last, p.c); if (x.k === "head" || x.k === "total") row[p.r] = x.k; }
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const td = this.td(c, r);
      if (!td) continue;
      const cell = this.mine.get(`${colName(c)}${r + 1}`) ?? this.data.items.get(`${colName(c)}${r + 1}`), v = this.val(c, r), look = this.looks[c], sc = scale[c], graded = sc && typeof v === "number" && cell?.k !== "total" && cell?.k !== "head" ? look!.show! : "", sel = c >= c0 && c <= c1 && r >= r0 && r <= r1;
      if (sel && typeof v === "number") picked.push(v);
      const who = this.others.find((p) => p.state.c === c && p.state.r === r);
      const cls = [typeof v === "number" || (cell?.k === "head" && typeof this.val(c, r + 1) === "number") ? "n" : "", v instanceof Err ? "err" : "", typeof v === "number" && v < 0 ? "neg" : "", cell?.b ? "b" : "", cell?.k && cell.k !== row[r] ? cell.k : "", row[r] && c <= last ? row[r] : "", row[0] === "head" && r === 0 ? "stick" : "", graded, look?.options && r > 0 && !row[r] && (cell || this.row(r)) ? "pick" : "", /^(title|note)$/.test(this.data.items.get(`${colName(0)}${r + 1}`)?.k ?? "") && c ? "void" : "", sel && many ? "sel" : "", c === this.at.c && r === this.at.r ? "cur" : ""].filter(Boolean).join(" ");
      if (td.className !== cls) td.className = cls;
      if (graded) { const p = graded === "bar" ? (Math.abs(v as number) / sc!.hi) * 100 : 4 + (((v as number) - sc!.lo) / (sc!.hi - sc!.lo || 1)) * (this.deep - 4); td.style.setProperty("--p", `${p.toFixed(1)}%`); td.style.setProperty("--c", (v as number) < 0 ? "var(--bad)" : "var(--c1)"); }
      const t = this.show(v, cell, c), check = typeof v === "boolean" && (cell?.f === "check" || look?.f === "check"), mark = check ? `\u0000${v}` : t;
      if (td.dataset.t !== mark) { if (check) td.replaceChildren(v ? tick() : ""); else td.textContent = t; td.dataset.t = mark; if (t.length > 14) td.title = t; else td.removeAttribute("title"); }
      if (who) { td.dataset.who = who.id; td.style.setProperty("--k", who.user?.color); if (!td.querySelector(".who")) td.append(h("span", { class: "who" }, who.user?.name ?? "Someone")); } else if (td.dataset.who) { delete td.dataset.who; td.querySelector(".who")?.remove(); }
    }
    this.grid.querySelectorAll("thead th").forEach((t, i) => t.classList.toggle("on", i > 0 && i - 1 >= c0 && i - 1 <= c1));
    this.grid.querySelectorAll("tbody th").forEach((t, i) => t.classList.toggle("on", i >= r0 && i <= r1));
    const id = `${colName(this.at.c)}${this.at.r + 1}`;
    this.name.textContent = many ? `${colName(c0)}${r0 + 1}:${colName(c1)}${r1 + 1}` : id;
    if (this.shadowRoot!.activeElement !== this.line) this.line.value = this.data.items.get(id)?.v ?? "";
    this.follow();
    this.sum.textContent = picked.length > 1 ? `Sum ${this.show(picked.reduce((a, b) => a + b, 0))}   Average ${this.show(round2(picked.reduce((a, b) => a + b, 0) / picked.length))}   Count ${picked.length}` : "";
  }
  private down(e: PointerEvent) {
    this.setAttribute("used", "");
    const p = this.where(e);
    if (!p || e.button) return;
    // While a formula is being typed, clicking a cell drops its name in.
    if (this.editing && /[=(,+\-*/^&<>:]$/.test(this.box.value)) { e.preventDefault(); this.box.value += `${colName(p.c)}${p.r + 1}`; return; }
    if (this.editing) this.close(true);
    if (e.shiftKey) this.end = p; else this.at = this.end = p;
    this.draw(); this.tell();
    const id = `${colName(p.c)}${p.r + 1}`, on = this.val(p.c, p.r);
    if (typeof on === "boolean" && (this.data.items.get(id)?.f === "check" || this.looks[p.c]?.f === "check") && !this.data.items.get(id)?.v?.startsWith("=")) return this.put(p, on ? "FALSE" : "TRUE");
    const sc = this.shadowRoot!.querySelector(".sc")!;
    if (e.pointerType === "touch") return;
    const m = (ev: Event) => { const q = this.where(ev as PointerEvent); if (q && (q.c !== this.end.c || q.r !== this.end.r)) { this.end = q; this.draw(); } };
    sc.addEventListener("pointermove", m);
    addEventListener("pointerup", () => sc.removeEventListener("pointermove", m), { once: true });
  }
  private where(e: PointerEvent) { const td = (e.composedPath() as Element[]).find((x) => x.tagName === "TD") as HTMLTableCellElement | undefined; return td ? { c: td.cellIndex - 1, r: (td.parentElement as HTMLTableRowElement).sectionRowIndex } : null; }
  private move(dc: number, dr: number, extend = false) { const p = extend ? this.end : this.at, q = { c: clamp(p.c + dc, 0, this.cols - 1), r: clamp(p.r + dr, 0, this.rows - 1) }; if (extend) this.end = q; else this.at = this.end = q; this.draw(); this.td(q.c, q.r)?.scrollIntoView({ block: "nearest", inline: "nearest" }); this.tell(); }
  private edit(start?: string) {
    if (!this.data.canWrite) return;
    const td = this.td(this.at.c, this.at.r)!;
    this.editing = true;
    Object.assign(this.box.style, { display: "block", left: `${td.offsetLeft}px`, top: `${td.offsetTop}px`, width: `${Math.max(td.offsetWidth + 1, 140)}px`, height: `${td.offsetHeight + 1}px` });
    this.box.value = start ?? this.data.items.get(`${colName(this.at.c)}${this.at.r + 1}`)?.v ?? "";
    this.box.type = "text";
    const o = this.looks[this.at.c]?.options, root = this.shadowRoot!;
    root.querySelector("datalist")?.remove(); this.box.removeAttribute("list");
    if (o && this.at.r) { root.append(h("datalist", { id: "o" }, ...o.map((v) => h("option", { value: v })))); this.box.setAttribute("list", "o"); if (start === undefined) { this.box.placeholder = this.box.value; this.box.value = ""; } } else this.box.placeholder = "";
    this.box.focus();
    try { if (o && start === undefined) (this.box as any).showPicker?.(); } catch {}
  }
  private close(save: boolean) { if (!this.editing) return; this.editing = false; this.box.style.display = "none"; if (save && !(this.box.placeholder && !this.box.value)) this.put(this.at, this.box.value); }
  private row(r: number) { for (let c = 0; c < this.cols; c++) if (this.data.items.get(`${colName(c)}${r + 1}`)?.v) return true; return false; }

  // ---- What the rest of the page sees -----------------------------------------------------------

  /** A cell's value: el.value("B12"). */
  value(id: string): number | string | boolean | null { const p = ref(id), v = p && this.data && this.val(p.c, p.r); return v instanceof Err ? null : (v ?? null); }
  /** The same, the way the sheet shows it. */
  text(id: string, f?: string): string { const p = ref(id); if (!p || !this.data) return ""; const c = this.mine.get(id.toUpperCase()) ?? this.data.items.get(id.toUpperCase()); return this.show(this.val(p.c, p.r), f ? ({ ...c, f } as Cell) : c, p.c); }
  /** A block of cells, by rows: el.range("A2:B13"). */
  range(from: string): (number | string | boolean | null)[][] { if (!this.data) return []; const [a, b = a] = from.split(":").map((x) => ref(x.trim())!); return Array.from({ length: b.r - a.r + 1 }, (_, y) => Array.from({ length: b.c - a.c + 1 }, (_, x) => { const v = this.val(a.c + x, a.r + y); return v instanceof Err ? null : v; })); }
  /** Changes a cell. Someone who may only look gets the change on their own screen, to try things out. */
  set(id: string, v: string | number | boolean, o: { local?: boolean } = {}) {
    const p = ref(id); if (!p) return; const key = `${colName(p.c)}${p.r + 1}`, raw = typeof v === "boolean" ? String(v).toUpperCase() : String(v);
    if (this.data.canWrite && !o.local) { this.mine.delete(key); return this.put(p, raw); }
    this.mine.set(key, { ...(this.data.items.get(key) ?? {}), id: key, v: raw } as Cell); this.draw();
  }
  private bound: HTMLElement[] = [];
  private bind() {
    const find = () => { const own = (e: HTMLElement) => !e.dataset.sheet || e.dataset.sheet.replace("#", "") === this.id; this.bound = [...document.querySelectorAll<HTMLElement>("[data-cell],af-chart[data-y]")].filter(own); this.follow(); };
    const hears = (e: Event) => { const t = e.target as HTMLInputElement; if (!this.bound.includes(t) || !/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return; // Every step shows at once here; only where it ends up is saved.
      this.set(t.dataset.cell!, t.type === "checkbox" ? t.checked : t.value, { local: e.type === "input" || t.dataset.local !== undefined }); };
    document.addEventListener("input", hears); document.addEventListener("change", hears);
    find();
    let soon = 0; new MutationObserver((l) => { if (l.some((m) => [...m.addedNodes].some((n) => n instanceof HTMLElement && (n.matches("[data-cell],af-chart[data-y]") || n.querySelector("[data-cell],af-chart[data-y]"))))) { cancelAnimationFrame(soon); soon = requestAnimationFrame(find); } }).observe(document.body, { childList: true, subtree: true });
  }
  private follow() {
    for (const e of this.bound) {
      if (e.tagName === "AF-CHART") {
        const ys = e.dataset.y!.split(",").flatMap((y) => { const g = this.range(y), names = typeof g[0]?.[0] === "string" ? g.shift()! : []; return (g[0] ?? []).map((_, c) => ({ name: String(names[c] ?? ""), values: g.map((row) => (typeof row[c] === "number" ? (row[c] as number) : null)) })); }), x = e.dataset.x ? this.range(e.dataset.x).map((row) => String(row[0] ?? "")) : ys[0]?.values.map((_, i) => String(i + 1)), sig = JSON.stringify([x, ys]);
        if (e.dataset.sig !== sig) { e.dataset.sig = sig; (e as any).data = { ...((e as any).data ?? {}), x, series: ys, ...(ys.length === 1 ? { values: ys[0].values } : {}) }; }
        continue;
      }
      const id = e.dataset.cell!, v = this.value(id);
      if (!ref(id)) { console.error(`af-sheet: data-cell="${id}" isn't a cell. Write it like B12.`); continue; }
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)) { const i = e as HTMLInputElement; if (i.type === "checkbox") i.checked = !!v; else if (document.activeElement !== i || i.type === "range") { const t = String(v ?? ""); if (i.value !== t) i.value = t; } }
      else if (e.tagName === "AF-STAT") { if (e.getAttribute("value") !== String(v)) e.setAttribute("value", String(v ?? "")); }
      else { const t = this.text(id, e.dataset.format); if (e.textContent !== t) e.textContent = t; }
    }
    this.dispatchEvent(new CustomEvent("cells"));
  }
  private put(p: { c: number; r: number }, v: string) { this.many([{ ...p, v }]); }
  private many(list: { c: number; r: number; v: string; f?: string; b?: boolean; k?: Cell["k"] }[]) {
    if (!this.data.canWrite) return;
    const ops = list.flatMap(({ c, r, v, ...x }): { id: string; set?: Partial<Cell> | null; add?: Cell }[] => { const id = `${colName(c)}${r + 1}`, cur = this.data.items.get(id); v = v.trim(); if ((cur?.v ?? "") === v && !Object.keys(x).length) return []; if (!cur) return v ? [{ id, add: { id, v, ...x } as Cell }] : []; if (!v && !cur.k && !cur.f && !cur.b) return [{ id, set: null }]; return [{ id, set: { v, ...x } }]; });
    if (ops.length) { this.data.run(ops); this.grow(); this.draw(); }
  }
  private chosen() { const out: { c: number; r: number }[] = []; for (let r = Math.min(this.at.r, this.end.r); r <= Math.max(this.at.r, this.end.r); r++) for (let c = Math.min(this.at.c, this.end.c); c <= Math.max(this.at.c, this.end.c); c++) out.push({ c, r }); return out; }
  private wipe() { this.many(this.chosen().map((p) => ({ ...p, v: "" }))); }
  private style2(k: "b" | "f") {
    if (!this.data.canWrite) return;
    const cells = this.chosen().map((p) => this.data.items.get(`${colName(p.c)}${p.r + 1}`)).filter(Boolean) as Cell[];
    if (!cells.length) return;
    const F = ["0", "0,0", "0,0.00", "$0,0.00", "0%", "0.0%"], cur = cells[0].f ?? auto(cells[0].v) ?? "";
    this.data.run(cells.map((c) => ({ id: c.id, set: k === "b" ? { b: !cells[0].b } : { f: F[(F.indexOf(cur) + 1) % F.length] } })));
  }
  private key(e: KeyboardEvent) {
    this.setAttribute("used", "");
    const mod = e.metaKey || e.ctrlKey, k = e.key;
    if (mod && k.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? this.data.redo() : this.data.undo(); return; }
    if (mod && k.toLowerCase() === "b") { e.preventDefault(); return this.style2("b"); }
    if (mod && k.toLowerCase() === "a") { e.preventDefault(); this.at = { c: 0, r: 0 }; this.end = { c: this.cols - 1, r: this.rows - 1 }; return this.draw(); }
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], PageDown: [0, 12], PageUp: [0, -12] } as Record<string, number[]>)[k];
    if (d) { e.preventDefault(); if (mod) return this.jump(d[0], d[1], e.shiftKey); return this.move(d[0], d[1], e.shiftKey); }
    if (mod || e.altKey) return;
    if (k === "Tab") { e.preventDefault(); return this.move(e.shiftKey ? -1 : 1, 0); }
    if (k === "Enter" || k === "F2") { e.preventDefault(); return this.edit(); }
    if (k === "Home") return this.move(-999, 0);
    if (k === "Delete" || k === "Backspace") { e.preventDefault(); return this.wipe(); }
    if (k.length === 1 && this.data.canWrite) { e.preventDefault(); this.edit(k); }
  }
  private jump(dc: number, dr: number, ext: boolean) { const p = ext ? this.end : this.at; let { c, r } = p; const full = (x: number, y: number) => this.val(x, y) !== null; const inb = (x: number, y: number) => x >= 0 && y >= 0 && x < this.cols && y < this.rows; const on = inb(c + dc, r + dr) && full(c + dc, r + dr) && full(c, r); do { c += dc; r += dr; } while (inb(c + dc, r + dr) && (on ? full(c + dc, r + dr) : !full(c, r))); this.move(clamp(c, 0, this.cols - 1) - p.c, clamp(r, 0, this.rows - 1) - p.r, ext); }
  private copy(e: ClipboardEvent) {
    e.preventDefault();
    const cells = this.chosen(), c0 = cells[0].c, r0 = cells[0].r, rows = new Map<number, string[]>(), raw = new Map<number, string[]>();
    for (const { c, r } of cells) { (rows.get(r) ?? (rows.set(r, []), rows.get(r)!)).push(this.show(this.val(c, r), this.data.items.get(`${colName(c)}${r + 1}`))); (raw.get(r) ?? (raw.set(r, []), raw.get(r)!)).push(this.data.items.get(`${colName(c)}${r + 1}`)?.v ?? ""); }
    const text = [...rows.values()].map((r) => r.join("\t")).join("\n");
    e.clipboardData?.setData("text/plain", text);
    this.cut = { c: c0, r: r0, w: rows.get(r0)!.length, h: rows.size, text };
    (this.cut as any).raw = [...raw.values()];
  }
  private paste(e: ClipboardEvent) {
    e.preventDefault();
    const text = e.clipboardData?.getData("text/plain").replace(/\r/g, "").replace(/\n$/, "") ?? "", from = Math.min(this.at.c, this.end.c), top = Math.min(this.at.r, this.end.r);
    const own = this.cut && this.cut.text === text ? this.cut : null, table = own ? ((own as any).raw as string[][]) : text.split("\n").map((l) => l.split("\t"));
    // One copied cell fills the whole selection.
    const fill = table.length === 1 && table[0].length === 1 ? this.chosen() : null;
    const put = (c: number, r: number, v: string, sc: number, sr: number) => ({ c, r, v: own && v.startsWith("=") ? `=${shift(v.slice(1), c - sc, r - sr)}` : v });
    this.many(fill ? fill.map((p) => put(p.c, p.r, table[0][0], own?.c ?? 0, own?.r ?? 0)) : table.flatMap((row, y) => row.map((v, x) => put(from + x, top + y, v, (own?.c ?? 0) + x, (own?.r ?? 0) + y))));
    if (!fill) { this.at = { c: from, r: top }; this.end = { c: from + table[0].length - 1, r: top + table.length - 1 }; this.draw(); }
  }
  private csv() { let last = 0, wide = 0; for (const id of this.data.items.keys()) { const p = ref(id); if (p) { last = Math.max(last, p.r); wide = Math.max(wide, p.c); } } const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s); af.download(`${document.title || "sheet"}.csv`, Array.from({ length: last + 1 }, (_, r) => Array.from({ length: wide + 1 }, (_, c) => { const v = this.val(c, r); return q(v === null ? "" : v instanceof Err ? v.code : String(v)); }).join(",")).join("\n"), "text/csv"); }
  private tell() { this.room?.set({ c: this.at.c, r: this.at.r }); }
  private meet() { this.room = af.room("sheet"); this.room.onPeers((p: any[]) => { this.others = p.filter((x) => !x.me && x.state?.c !== undefined); this.draw(); }); }
  static functions = FUNCTIONS;
}
const tick = () => { const t = document.createElement("template"); t.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Yes"><path d="M3 8.500l3.500 3.500L13 4.500"/></svg>'; return t.content.firstChild as Node; };
const round2 = (x: number) => Math.round(x * 100) / 100;
/** What a typed cell means: a number, a percentage, money, yes or no, or just words. */
function literal(raw: string): Val { const t = raw.trim(); if (/^(true|false)$/i.test(t)) return t.toLowerCase() === "true"; const m = t.match(/^([-−(]?)\s*([$€£]?)\s*(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s*(%?)\)?$/); if (m && (m[3] || m[4])) { const n = Number(`${(m[3] ?? "0").replace(/,/g, "")}${m[4] ?? ""}`) / (m[5] ? 100 : 1); return m[1] ? -n : n; } return raw.startsWith("'") ? raw.slice(1) : raw; }
const auto = (raw?: string) => { if (!raw || raw.startsWith("=")) return undefined; const t = raw.trim(), d = t.match(/\.(\d+)/)?.[1].length ?? 0; if (/%$/.test(t)) return `0${d ? `.${"0".repeat(d)}` : ""}%`; const c = t.match(/^[-−(]?\s*([$€£])/)?.[1]; if (c) return `${c}0,0${d ? `.${"0".repeat(d)}` : ""}`; return /^\d{4}$/.test(t) ? "0" : undefined; };
define("af-sheet", Sheet);
