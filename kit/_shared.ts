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
    for (const o of ops) { if (o.add) items.set(o.id, o.add); else if (o.set === null) items.delete(o.id); else { const c = items.get(o.id); if (c) items.set(o.id, af._.patch(c, o.set) as T); } }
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
const OK = new Set("P BR B STRONG I EM U S CODE KBD A SPAN H1 H2 H3 H4 UL OL LI BLOCKQUOTE PRE HR TABLE CAPTION COLGROUP COL THEAD TBODY TFOOT TR TH TD IMG FIGURE FIGCAPTION MARK SUB SUP SMALL CITE Q TIME ABBR DIV SECTION HEADER FOOTER ASIDE DL DT DD DETAILS SUMMARY INPUT LABEL AF-CHART AF-ART AF-STAT AF-QR".split(" "));
const DRAW = new Set("svg g path rect circle ellipse line polyline polygon text tspan defs lineargradient radialgradient stop title desc marker clippath mask pattern symbol use".split(" "));
const STYLES = /^(--[\w-]+|color|background(-color)?|fill(-opacity)?|stroke(-\w+)*|opacity|font(-\w+)?|letter-spacing|line-height|text-(align|transform|wrap|anchor)|white-space|(min-|max-)?(width|height)|margin(-\w+)*|padding(-\w+)*|border(-\w+)*|display|flex(-\w+)*|gap|(row|column)-gap|grid(-\w+)*|align-\w+|justify-\w+|aspect-ratio|columns|vertical-align|paint-order|object-\w+)$/;
/** Styles that only change how something looks where it stands: nothing that loads, covers or moves off. */
const plain = (v: string) => v.split(";").map((d) => d.trim()).filter((d) => { const i = d.indexOf(":"); return i > 0 && STYLES.test(d.slice(0, i).trim().toLowerCase()) && !/url\(|image|expression|[<>\\]|fixed|absolute/i.test(d.slice(i + 1)); }).join(";");
/** Text typed by other people is only ever shown after everything but formatting and drawings has been removed. */
export function clean(html: string, gone?: Set<string>): string {
  const d = new DOMParser().parseFromString(`<body>${html}`, "text/html");
  for (const e of [...d.body.querySelectorAll("*")]) {
    if (!e.isConnected) continue;
    const svg = e.namespaceURI === "http://www.w3.org/2000/svg", mine = e.tagName.startsWith("AF-");
    if (svg ? !DRAW.has(e.tagName.toLowerCase()) : /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|MATH|TEMPLATE|FORM|LINK|META|BASE)$/i.test(e.tagName)) { gone?.add(`<${e.tagName.toLowerCase()}>`); e.remove(); continue; }
    if (!svg && !OK.has(e.tagName)) { gone?.add(`<${e.tagName.toLowerCase()}>`); e.replaceWith(...e.childNodes); continue; }
    // A shape may be used again, from this page only. Uses inside uses could multiply without end, so those go.
    if (svg && e.tagName.toLowerCase() === "use" && (e.closest("defs,symbol,pattern,mask,clipPath,marker") || e.parentElement?.closest("g[id],svg[id]"))) { gone?.add("<use> inside a shape that is itself reused"); e.remove(); continue; }
    for (const a of [...e.attributes]) {
      const n = a.name.toLowerCase(), v = a.value;
      let keep = /^(alt|title|colspan|rowspan|scope|start|span|open|datetime|lang|role|aria-[a-z]+)$/.test(n) || (n === "class" && /^[\w -]*$/.test(v)) || (n === "id" && /^[\w-]+$/.test(v) && !/^(artifactor)/.test(v)) || /^data-(tone|kind|label|hot|num|k)$/.test(n)
        || (n === "href" && !svg && /^(https?:|mailto:|tel:|#|\/|[\w-]+\.html)/i.test(v)) || (n === "src" && e.tagName === "IMG" && /^(https:|data:image\/|\/?_blob\/|(\.\/)?[\w-]+[\w./-]*\.(png|jpe?g|gif|webp|avif|svg)$)/i.test(v)) || (/^(width|height|loading)$/.test(n) && e.tagName === "IMG")
        || (e.tagName === "INPUT" && (n === "checked" || (n === "type" && v === "checkbox")))
        || (mine && /^(type|label|unit|format|good|note|value|was|spark|size|kind|seed|density|fade|soft|inline|height|min|max|trend|x-unit|x-format|highlight|curve|total|target|fill|columns|today|address)$/.test(n)) || (mine && n === "from" && /^#[\w-]+$/.test(v))
        || (svg && n === "href" && e.tagName.toLowerCase() === "use" && /^#[\w-]+$/.test(v))
        || (svg && !/^on|href|^xml|^style$/.test(n) && !/url\((?!["']?#)|javascript:/i.test(v));
      if (n === "style") { const p = plain(v); if (p) { e.setAttribute("style", p); keep = true; } }
      if (!keep) e.removeAttribute(a.name);
    }
    if (e.tagName === "INPUT" && e.getAttribute("type") !== "checkbox") e.remove();
  }
  return d.body.innerHTML;
}
