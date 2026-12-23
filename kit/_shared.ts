import { af } from "./_base.ts";

/**
 * A shared collection that starts from the page's own content. The starting content is shown straight
 * away but only stored once somebody changes something, so opening a page never writes to it.
 */
export interface Item { id: string; [k: string]: any }
export function shared<T extends Item>(name: string, seed: () => T[], draw: (items: Map<string, T>, mine: boolean) => void) {
  const col = af.db(name), items = new Map<string, T>();
  let stored = false, started = false, chain: Promise<unknown> = Promise.resolve();
  const undo: (() => Promise<void>)[] = [], redo: (() => Promise<void>)[] = [];
  const strip = (x: any) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== "id" && !k.startsWith("_")));
  const start = seed();
  col.live((rows) => {
    const real = rows.filter((r) => r.id !== "_started");
    stored = started || rows.length > 0;
    items.clear();
    for (const r of stored ? real : start) items.set(r.id, r as T);
    draw(items, false);
  }, { limit: 2000 });
  type Op = { id: string; set?: Partial<T> | null; add?: T };
  const push = (ops: Op[]) => {
    for (const o of ops) { if (o.add) items.set(o.id, o.add); else if (o.set === null) items.delete(o.id); else { const c = items.get(o.id); if (c) items.set(o.id, { ...c, ...o.set }); } }
    draw(items, true);
    const first = !stored && !started;
    started = true;
    const all = first ? [...items.values()] : null;
    chain = chain.then(() => af.batch((db) => {
      if (all) { db(name).set("_started", { at: Date.now() }); for (const x of all) db(name).set(x.id, strip(x)); }
      else for (const o of ops) { if (o.add) db(name).set(o.id, strip(o.add)); else if (o.set === null) db(name).remove(o.id); else db(name).update(o.id, o.set); }
    })).catch((e) => complain(e.message));
    return chain as Promise<void>;
  };
  const inverse = (ops: Op[]): Op[] => ops.map((o) => { const c = items.get(o.id); if (o.add) return { id: o.id, set: null }; if (o.set === null) return { id: o.id, add: { ...c } as T }; return { id: o.id, set: Object.fromEntries(Object.keys(o.set!).map((k) => [k, c?.[k] ?? null])) as Partial<T> }; });
  const run = (ops: Op[], keep = true) => { const back = inverse(ops); if (keep) { undo.push(() => step(back, redo)); if (undo.length > 200) undo.shift(); redo.length = 0; } return push(ops); };
  const step = (ops: Op[], onto: typeof undo) => { const back = inverse(ops); onto.push(() => step(back, onto === undo ? redo : undo)); return push(ops); };
  return { items, run, undo: () => undo.pop()?.(), redo: () => redo.pop()?.(), get canUndo() { return undo.length > 0; }, get canWrite() { return af.me.can.write; } };
}
/** One line at the bottom of the screen when something couldn't be saved. */
let bar: HTMLElement | undefined;
export function complain(message: string) {
  bar?.remove();
  bar = document.createElement("div");
  bar.setAttribute("role", "alert");
  bar.textContent = message;
  bar.style.cssText = "position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:9999;padding:11px 18px;border-radius:8px;background:var(--bad);color:var(--bg);font:600 14px/1.4 system-ui,sans-serif;max-width:min(520px,calc(100vw - 32px))";
  document.body.append(bar);
  const b = bar;
  setTimeout(() => b.remove(), 6000);
}
const OK = new Set("P BR B STRONG I EM U S CODE A SPAN H1 H2 H3 UL OL LI BLOCKQUOTE PRE HR TABLE THEAD TBODY TR TH TD IMG FIGURE FIGCAPTION MARK SUB SUP DIV INPUT LABEL".split(" "));
/** Text typed by other people is only ever shown after everything but plain formatting has been removed. */
export function clean(html: string): string {
  const d = new DOMParser().parseFromString(`<body>${html}`, "text/html");
  for (const e of [...d.body.querySelectorAll("*")]) {
    if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|MATH|TEMPLATE|FORM|LINK|META)$/i.test(e.tagName)) { e.remove(); continue; }
    if (!OK.has(e.tagName)) { e.replaceWith(...e.childNodes); continue; }
    for (const a of [...e.attributes]) {
      const keep = (a.name === "href" && /^(https?:|mailto:|#|\/)/i.test(a.value)) || (a.name === "src" && /^(https:|data:image\/|\/_blob\/|_blob\/)/i.test(a.value)) || /^(alt|colspan|rowspan|start)$/.test(a.name) || (a.name === "class" && /^[\w -]*$/.test(a.value)) || (e.tagName === "INPUT" && (a.name === "checked" || (a.name === "type" && a.value === "checkbox")));
      if (!keep) e.removeAttribute(a.name);
    }
    if (e.tagName === "INPUT" && e.getAttribute("type") !== "checkbox") e.remove();
  }
  return d.body.innerHTML;
}
