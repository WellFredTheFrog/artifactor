import { af, clamp, css, define, h, parsed } from "./_base.ts";
import { colName, Err, evaluate, FUNCTIONS, ref, shift, type Val } from "./_formula.ts";
import { shared, type Item } from "./_shared.ts";

/** <af-sheet>: a small spreadsheet people fill in together. Starts from an ordinary table in the page. */
interface Cell extends Item { v?: string; f?: string; b?: boolean; k?: "in" | "head" | "total" }
class Sheet extends HTMLElement {
  private data!: ReturnType<typeof shared<Cell>>;
  private rows = 30; private cols = 8;
  private at = { c: 0, r: 0 }; private end = { c: 0, r: 0 };
  private memo = new Map<string, Val>(); private open = new Set<string>();
  private grid!: HTMLTableElement; private line!: HTMLInputElement; private box!: HTMLInputElement; private name!: HTMLElement; private sum!: HTMLElement;
  private editing = false; private room: any; private others: any[] = [];
  private widths: number[] = []; private cut: { c: number; r: number; w: number; h: number; text: string } | null = null;

  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" });
    css(this as any, `
:host{display:flex;flex-direction:column;position:relative;font-family:var(--font-body);font-size:15px;color:var(--ink);border:1px solid var(--line);border-radius:min(var(--radius),12px);overflow:hidden;background:var(--bg);height:min(72vh,680px);min-height:280px}:host([fill]){position:fixed;inset:0;height:auto;border:0;border-radius:0}
.top{display:flex;align-items:center;gap:0;border-bottom:1px solid var(--line);background:var(--surface);flex:none}.name{flex:none;width:72px;text-align:center;font-weight:600;font-variant-numeric:tabular-nums}.top input{flex:1;min-width:0;height:42px;border:0;border-left:1px solid var(--line);padding:0 12px;background:var(--bg);color:inherit;font:15px var(--font-mono);outline:none}.top input:focus{box-shadow:inset 0 0 0 2px var(--accent)}
.top button{all:unset;box-sizing:border-box;height:42px;min-width:42px;padding:0 12px;border-left:1px solid var(--line);text-align:center;font-weight:650;font-size:14px;cursor:pointer;white-space:nowrap}.top button:hover{background:color-mix(in oklab,var(--ink) 7%,transparent)}.top button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.sc{flex:1;overflow:auto;position:relative;outline:none;overscroll-behavior:contain}table{border-collapse:separate;border-spacing:0;table-layout:fixed;width:max-content}
th{position:sticky;background:var(--surface);color:var(--muted);font-weight:550;font-size:13px;user-select:none;z-index:2}thead th{top:0;height:28px;border-bottom:1px solid var(--line)}tbody th{left:0;width:44px;min-width:44px;border-right:1px solid var(--line)}thead th:first-child{left:0;z-index:3;width:44px}th.on{color:var(--ink);background:color-mix(in oklab,var(--accent) 16%,var(--surface))}thead th i{position:absolute;right:-4px;top:0;width:8px;height:100%;cursor:col-resize;z-index:1}
td{height:32px;padding:0 9px;border-bottom:1px solid color-mix(in oklab,var(--line) 60%,transparent);border-right:1px solid color-mix(in oklab,var(--line) 60%,transparent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:cell;position:relative;user-select:none}
td.n{text-align:right;font-variant-numeric:tabular-nums}td.b{font-weight:650}td.head{font-weight:650;background:color-mix(in oklab,var(--ink) 5%,var(--bg))}td.in{background:color-mix(in oklab,var(--accent) 9%,var(--bg))}td.total{font-weight:650;border-top:2px solid var(--ink)}td.neg{color:var(--bad)}td.err{color:var(--bad);font-size:13px}
td.sel{background:color-mix(in oklab,var(--accent) 17%,var(--bg))}td.cur{box-shadow:inset 0 0 0 2px var(--accent)}td .who{position:absolute;right:0;top:0;padding:0 5px;font:600 11px/15px system-ui;color:#fff;background:var(--k);max-width:100%;overflow:hidden;text-overflow:ellipsis}td[data-who]{box-shadow:inset 0 0 0 2px var(--k)}
.edit{position:absolute;z-index:4;box-sizing:border-box;border:2px solid var(--accent);padding:0 7px;background:var(--bg);color:var(--ink);font:15px var(--font-body);outline:none;display:none;box-shadow:0 3px 12px rgba(0,0,0,.18)}
.foot{flex:none;display:flex;justify-content:space-between;gap:16px;padding:7px 12px;border-top:1px solid var(--line);background:var(--surface);color:var(--muted);font-size:13px;font-variant-numeric:tabular-nums;min-height:19px}.hint{color:var(--muted)}`);
    parsed(() => this.start());
  }
  private start() {
    const seed = this.seed();
    this.name = h("div", { class: "name" }, "A1");
    this.line = h("input", { "aria-label": "Cell contents", spellcheck: "false", autocomplete: "off" });
    this.box = h("input", { class: "edit", "aria-label": "Edit cell", spellcheck: "false", autocomplete: "off" });
    this.sum = h("span");
    this.grid = h("table", { role: "grid", "aria-label": this.getAttribute("label") ?? "Sheet" });
    const sc = h("div", { class: "sc", tabIndex: 0 }, this.grid, this.box);
    this.shadowRoot!.append(h("div", { class: "top" }, this.name, this.line, h("button", { title: "Bold (Ctrl+B)", onclick: () => this.style2("b") }, "B"), h("button", { title: "Number format", onclick: () => this.style2("f") }, "0.00"), h("button", { title: "Save as CSV", onclick: () => this.csv() }, "CSV")), sc, h("div", { class: "foot" }, h("span", { class: "hint" }), this.sum));
    this.build();
    this.data = shared<Cell>(this.getAttribute("collection") ?? "sheet", () => seed, () => { this.grow(); this.draw(); });
    for (const c of seed) this.data.items.set(c.id, c);
    this.grow(); this.draw();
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
    if (t) [...t.rows].forEach((row, r) => { let c = 0; for (const td of row.cells) { const k = td.dataset.k ?? (td.tagName === "TH" && row.parentElement?.tagName === "THEAD" ? "head" : row.parentElement?.tagName === "TFOOT" ? "total" : td.classList.contains("input") ? "in" : undefined); put(c, r, (td.dataset.f ?? td.textContent ?? "").trim(), { ...(k ? { k: k as any } : {}), ...(td.dataset.format ? { f: td.dataset.format } : {}), ...(td.tagName === "TH" ? { b: true } : {}) }); if (td.dataset.width) this.widths[c] = Number(td.dataset.width); c += td.colSpan; } });
    else if (js) try { const d = JSON.parse(js); for (const [id, v] of Object.entries(d.cells ?? d)) out.push({ id, ...(typeof v === "object" && v ? (v as object) : { v: String(v) }) } as Cell); (d.widths ?? []).forEach((w: number, i: number) => (this.widths[i] = w)); } catch (e) { console.error(`This sheet's starting cells aren't valid JSON: ${(e as Error).message}`); }
    this.replaceChildren();
    return out;
  }
  private grow() {
    let r = 0, c = 0;
    for (const id of this.data.items.keys()) { const p = ref(id); if (p) { r = Math.max(r, p.r); c = Math.max(c, p.c); } }
    const rows = Math.min(1000, Math.max(Number(this.getAttribute("rows")) || 0, r + 6, 16)), cols = Math.min(60, Math.max(Number(this.getAttribute("cols")) || 0, c + 2, Math.ceil((this.clientWidth - 234) / 116) + 1, 4));
    if (rows > this.rows || cols > this.cols || !this.grid.rows.length) { this.rows = Math.max(rows, this.rows); this.cols = Math.max(cols, this.cols); this.build(); }
  }
  private build() {
    if (!this.grid) return;
    if (!this.data) { this.rows = 16; this.cols = 8; }
    const w = (c: number) => this.widths[c] ?? (c === 0 ? 190 : 116);
    this.grid.replaceChildren(h("colgroup", {}, h("col", { style: "width:44px" }), ...Array.from({ length: this.cols }, (_, c) => h("col", { style: `width:${w(c)}px` }))),
      h("thead", {}, h("tr", {}, h("th"), ...Array.from({ length: this.cols }, (_, c) => { const g = h("i"); g.addEventListener("pointerdown", (e) => { e.stopPropagation(); const x = e.clientX, was = w(c); g.setPointerCapture(e.pointerId); g.onpointermove = (m) => { this.widths[c] = Math.max(48, was + m.clientX - x); (this.grid.querySelectorAll("col")[c + 1] as HTMLElement).style.width = `${this.widths[c]}px`; }; g.onpointerup = () => (g.onpointermove = null); }); return h("th", { scope: "col" }, colName(c), g); }))),
      h("tbody", {}, ...Array.from({ length: this.rows }, (_, r) => h("tr", {}, h("th", { scope: "row" }, String(r + 1)), ...Array.from({ length: this.cols }, () => h("td", { role: "gridcell" }))))));
  }
  private td(c: number, r: number) { return this.grid.tBodies[0]?.rows[r]?.cells[c + 1] as HTMLTableCellElement | undefined; }

  /** Values are worked out when asked for, once per change; a loop shows up as #CIRC!. */
  private val = (c: number, r: number): Val => {
    const id = `${colName(c)}${r + 1}`;
    if (this.memo.has(id)) return this.memo.get(id)!;
    const raw = this.data.items.get(id)?.v;
    if (raw === undefined || raw === null || raw === "") return null;
    if (!raw.startsWith("=")) { const v = literal(raw); this.memo.set(id, v); return v; }
    if (this.open.has(id)) return new Err("#CIRC!");
    this.open.add(id);
    const v = evaluate(raw.slice(1), this.val);
    this.open.delete(id);
    this.memo.set(id, v);
    return v;
  };
  private show(v: Val, cell?: Cell): string {
    if (v === null) return "";
    if (v instanceof Err) return v.code;
    if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
    if (typeof v === "string") return v;
    const f = cell?.f ?? auto(cell?.v);
    if (!f) return Number(v.toFixed(Math.abs(v) >= 1000 ? 2 : 4)).toLocaleString("en", { maximumFractionDigits: 4 });
    const d = (f.split(".")[1] ?? "").replace(/[^0]/g, "").length, pre = f.match(/^[^0#,.%]*/)![0], n = f.includes("%") ? v * 100 : v;
    return `${n < 0 ? "−" : ""}${pre}${Math.abs(n).toLocaleString("en", { minimumFractionDigits: d, maximumFractionDigits: d })}${f.includes("%") ? "%" : ""}`;
  }
  private draw() {
    this.memo.clear();
    const [c0, c1] = [Math.min(this.at.c, this.end.c), Math.max(this.at.c, this.end.c)], [r0, r1] = [Math.min(this.at.r, this.end.r), Math.max(this.at.r, this.end.r)], many = c0 !== c1 || r0 !== r1;
    const picked: number[] = [];
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const td = this.td(c, r);
      if (!td) continue;
      const cell = this.data.items.get(`${colName(c)}${r + 1}`), v = this.val(c, r), sel = c >= c0 && c <= c1 && r >= r0 && r <= r1;
      if (sel && typeof v === "number") picked.push(v);
      const who = this.others.find((p) => p.state.c === c && p.state.r === r);
      const cls = [typeof v === "number" || (cell?.k === "head" && typeof this.val(c, r + 1) === "number") ? "n" : "", v instanceof Err ? "err" : "", typeof v === "number" && v < 0 ? "neg" : "", cell?.b ? "b" : "", cell?.k ?? "", sel && many ? "sel" : "", c === this.at.c && r === this.at.r ? "cur" : ""].filter(Boolean).join(" ");
      if (td.className !== cls) td.className = cls;
      const t = this.show(v, cell);
      if (td.dataset.t !== t) { td.textContent = t; td.dataset.t = t; if (t.length > 14) td.title = t; else td.removeAttribute("title"); }
      if (who) { td.dataset.who = who.id; td.style.setProperty("--k", who.user?.color); if (!td.querySelector(".who")) td.append(h("span", { class: "who" }, who.user?.name ?? "Someone")); } else if (td.dataset.who) { delete td.dataset.who; td.querySelector(".who")?.remove(); }
    }
    this.grid.querySelectorAll("thead th").forEach((t, i) => t.classList.toggle("on", i > 0 && i - 1 >= c0 && i - 1 <= c1));
    this.grid.querySelectorAll("tbody th").forEach((t, i) => t.classList.toggle("on", i >= r0 && i <= r1));
    const id = `${colName(this.at.c)}${this.at.r + 1}`;
    this.name.textContent = many ? `${colName(c0)}${r0 + 1}:${colName(c1)}${r1 + 1}` : id;
    if (this.shadowRoot!.activeElement !== this.line) this.line.value = this.data.items.get(id)?.v ?? "";
    this.sum.textContent = picked.length > 1 ? `Sum ${this.show(picked.reduce((a, b) => a + b, 0))}   Average ${this.show(round2(picked.reduce((a, b) => a + b, 0) / picked.length))}   Count ${picked.length}` : "";
  }
  private down(e: PointerEvent) {
    const p = this.where(e);
    if (!p || e.button) return;
    // While a formula is being typed, clicking a cell drops its name in.
    if (this.editing && /[=(,+\-*/^&<>:]$/.test(this.box.value)) { e.preventDefault(); this.box.value += `${colName(p.c)}${p.r + 1}`; return; }
    if (this.editing) this.close(true);
    if (e.shiftKey) this.end = p; else this.at = this.end = p;
    this.draw(); this.tell();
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
    this.box.focus();
  }
  private close(save: boolean) { if (!this.editing) return; this.editing = false; this.box.style.display = "none"; if (save) this.put(this.at, this.box.value); }
  private put(p: { c: number; r: number }, v: string) { this.many([{ ...p, v }]); }
  private many(list: { c: number; r: number; v: string; f?: string; b?: boolean; k?: Cell["k"] }[]) {
    if (!this.data.canWrite) return;
    const ops = list.flatMap(({ c, r, v, ...x }): { id: string; set?: Partial<Cell> | null; add?: Cell }[] => { const id = `${colName(c)}${r + 1}`, cur = this.data.items.get(id); v = v.trim(); if ((cur?.v ?? "") === v && !Object.keys(x).length) return []; if (!cur) return v ? [{ id, add: { id, v, ...x } as Cell }] : []; if (!v && !cur.k && !cur.f && !cur.b) return [{ id, set: null }]; return [{ id, set: { v, ...x } }]; });
    if (ops.length) { this.data.run(ops); this.grow(); this.draw(); }
  }
  private range() { const out: { c: number; r: number }[] = []; for (let r = Math.min(this.at.r, this.end.r); r <= Math.max(this.at.r, this.end.r); r++) for (let c = Math.min(this.at.c, this.end.c); c <= Math.max(this.at.c, this.end.c); c++) out.push({ c, r }); return out; }
  private wipe() { this.many(this.range().map((p) => ({ ...p, v: "" }))); }
  private style2(k: "b" | "f") {
    if (!this.data.canWrite) return;
    const cells = this.range().map((p) => this.data.items.get(`${colName(p.c)}${p.r + 1}`)).filter(Boolean) as Cell[];
    if (!cells.length) return;
    const F = ["0", "0,0", "0,0.00", "$0,0.00", "0%", "0.0%"], cur = cells[0].f ?? auto(cells[0].v) ?? "";
    this.data.run(cells.map((c) => ({ id: c.id, set: k === "b" ? { b: !cells[0].b } : { f: F[(F.indexOf(cur) + 1) % F.length] } })));
  }
  private key(e: KeyboardEvent) {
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
    const cells = this.range(), c0 = cells[0].c, r0 = cells[0].r, rows = new Map<number, string[]>(), raw = new Map<number, string[]>();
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
    const fill = table.length === 1 && table[0].length === 1 ? this.range() : null;
    const put = (c: number, r: number, v: string, sc: number, sr: number) => ({ c, r, v: own && v.startsWith("=") ? `=${shift(v.slice(1), c - sc, r - sr)}` : v });
    this.many(fill ? fill.map((p) => put(p.c, p.r, table[0][0], own?.c ?? 0, own?.r ?? 0)) : table.flatMap((row, y) => row.map((v, x) => put(from + x, top + y, v, (own?.c ?? 0) + x, (own?.r ?? 0) + y))));
    if (!fill) { this.at = { c: from, r: top }; this.end = { c: from + table[0].length - 1, r: top + table.length - 1 }; this.draw(); }
  }
  private csv() { let last = 0, wide = 0; for (const id of this.data.items.keys()) { const p = ref(id); if (p) { last = Math.max(last, p.r); wide = Math.max(wide, p.c); } } const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s); af.download(`${document.title || "sheet"}.csv`, Array.from({ length: last + 1 }, (_, r) => Array.from({ length: wide + 1 }, (_, c) => { const v = this.val(c, r); return q(v === null ? "" : v instanceof Err ? v.code : String(v)); }).join(",")).join("\n"), "text/csv"); }
  private tell() { this.room?.set({ c: this.at.c, r: this.at.r }); }
  private meet() { this.room = af.room("sheet"); this.room.onPeers((p: any[]) => { this.others = p.filter((x) => !x.me && x.state?.c !== undefined); this.draw(); }); }
  static functions = FUNCTIONS;
}
const round2 = (x: number) => Math.round(x * 100) / 100;
/** What a typed cell means: a number, a percentage, money, yes or no, or just words. */
function literal(raw: string): Val { const t = raw.trim(); if (/^(true|false)$/i.test(t)) return t.toLowerCase() === "true"; const m = t.match(/^([-−(]?)\s*([$€£]?)\s*(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s*(%?)\)?$/); if (m && (m[3] || m[4])) { const n = Number(`${(m[3] ?? "0").replace(/,/g, "")}${m[4] ?? ""}`) / (m[5] ? 100 : 1); return m[1] ? -n : n; } return raw.startsWith("'") ? raw.slice(1) : raw; }
const auto = (raw?: string) => { if (!raw || raw.startsWith("=")) return undefined; const t = raw.trim(), d = t.match(/\.(\d+)/)?.[1].length ?? 0; if (/%$/.test(t)) return `0${d ? `.${"0".repeat(d)}` : ""}%`; const c = t.match(/^[-−(]?\s*([$€£])/)?.[1]; if (c) return `${c}0,0${d ? `.${"0".repeat(d)}` : ""}`; return /^\d{4}$/.test(t) ? "0" : undefined; };
define("af-sheet", Sheet);
