import { af, define, h, later, parsed } from "./_base.ts";
import { clean, shared, type Item } from "./_shared.ts";
import { glyph } from "./_surface.ts";

/**
 * <af-doc>: a document people write together, right in the page. Its content is ordinary HTML, one
 * record per block, so two people in different paragraphs never get in each other's way.
 */
interface Block extends Item { html: string; pos: number }
const TOOLS = [["bold", "Bold", "M7 5h6a3.500 3.500 0 0 1 0 7H7zM7 12h7a3.500 3.500 0 0 1 0 7H7z"], ["italic", "Italic", "M14 5h-4M14 19h-4M13 5l-3 14"], ["link", "Link", "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"], ["h2", "Heading", "M6 5v14M18 5v14M6 12h12"], ["ul", "List", "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"], ["quote", "Quote", "M5 5v14M10 8h9M10 13h9M10 18h5"]] as const;

class Doc extends HTMLElement {
  private data!: ReturnType<typeof shared<Block>>;
  private dirty = false;
  private bar!: HTMLElement;
  private marks!: HTMLElement;
  private room: any;
  private state!: HTMLElement;
  connectedCallback() {
    if (this.data) return;
    document.head.append(h("style", {}, `:where(af-doc){display:block;max-width:66ch;margin-inline:auto;padding:clamp(28px,6vw,88px) 20px 30vh;font:18px/1.6 var(--font-body);color:var(--ink);outline:none;overflow-wrap:break-word;caret-color:var(--accent)}
:where(af-doc)>:where(h1,h2,h3){font-family:var(--font-display);line-height:1.12;letter-spacing:-.015em;text-wrap:balance}:where(af-doc)>:where(h1){font-size:2.500rem;margin:0 0 .5em}:where(af-doc)>:where(h2){font-size:1.600rem;margin:1.700em 0 .5em}:where(af-doc)>:where(h3){font-size:1.200rem;margin:1.500em 0 .4em}:where(af-doc)>:where(p,ul,ol,blockquote,pre,table,figure){margin:0 0 1em}
:where(af-doc) :where(li){margin:.3em 0}:where(af-doc) :where(blockquote){padding-left:1.1em;border-left:2px solid var(--line);color:var(--muted)}:where(af-doc) :where(pre){padding:14px 16px;background:var(--surface);border-radius:min(var(--radius),8px);overflow:auto;font:15px/1.5 var(--font-mono)}:where(af-doc) :where(code){font-family:var(--font-mono);font-size:.92em}:where(af-doc) :where(table){border-collapse:collapse;width:100%;display:block;overflow-x:auto}:where(af-doc) :where(th,td){text-align:left;padding:8px 14px 8px 0;border-bottom:1px solid var(--line);vertical-align:top}:where(af-doc) :where(img){max-width:100%;border-radius:min(var(--radius),8px)}:where(af-doc) :where(hr){border:0;border-top:1px solid var(--line);margin:2em 0}
:where(af-doc) :where(ul):has(>li>input[type=checkbox]){list-style:none;padding-left:0}:where(af-doc) :where(li>input[type=checkbox]){width:24px;height:24px;margin:0 10px 0 0;vertical-align:-6px;accent-color:var(--accent)}
af-doc[empty]::before{content:attr(placeholder);position:absolute;color:var(--muted);pointer-events:none}
.af-dbar{position:absolute;z-index:50;display:none;gap:2px;padding:4px;border-radius:9px;background:var(--ink);color:var(--bg);box-shadow:0 6px 20px rgba(0,0,0,.25)}.af-dbar button{all:unset;display:grid;place-items:center;width:38px;height:38px;border-radius:6px;cursor:pointer}.af-dbar button:hover{background:color-mix(in oklab,var(--bg) 20%,transparent)}.af-dbar button:focus-visible{outline:2px solid var(--accent)}
.af-dwho{position:absolute;padding:1px 7px;border-radius:4px;background:var(--k);color:#fff;font:600 12px/1.5 system-ui,sans-serif;pointer-events:none;transform:translateX(-100%);white-space:nowrap}.af-dstate{position:fixed;right:16px;bottom:12px;font:13px/1.4 system-ui,sans-serif;color:var(--muted);background:color-mix(in oklab,var(--bg) 86%,transparent);padding:3px 9px;border-radius:6px}
@media print{.af-dbar,.af-dwho,.af-dstate{display:none!important}}`));
    parsed(() => this.start());
  }
  private start() {
    const seed: Block[] = [...this.children].filter((c) => !/^(SCRIPT|STYLE|TEMPLATE)$/.test(c.tagName)).map((c, i) => ({ id: `b${i}`, html: clean(c.outerHTML), pos: i + 1 }));
    this.replaceChildren();
    this.bar = h("div", { class: "af-dbar", role: "toolbar", "aria-label": "Format" }, ...TOOLS.map(([id, label, d]) => h("button", { title: label, "aria-label": label, onpointerdown: (e: Event) => { e.preventDefault(); this.format(id); } }, glyph(d))));
    this.marks = h("div");
    this.state = h("div", { class: "af-dstate", role: "status" });
    document.body.append(this.bar, this.marks, this.state);
    this.setAttribute("placeholder", this.getAttribute("placeholder") ?? "Write something…");
    this.data = shared<Block>(this.getAttribute("collection") ?? "doc", () => seed, (_, mine) => { if (!mine) this.draw(); });
    for (const b of seed) this.data.items.set(b.id, b);
    this.draw();
    const allow = () => { const on = this.data.canWrite; if (on) { this.setAttribute("contenteditable", "true"); this.setAttribute("role", "textbox"); this.setAttribute("aria-multiline", "true"); } else this.removeAttribute("contenteditable"); this.spellcheck = on; };
    af.ready.then(() => { allow(); this.meet(); });
    af._.hear("me", allow);
    const save = later(() => this.save(), 350);
    this.addEventListener("input", (e) => { this.shortcut(e as InputEvent); this.dirty = true; this.state.textContent = "Saving…"; this.toggleAttribute("empty", !this.textContent?.trim() && !this.querySelector("img,hr,li")); save(); });
    this.addEventListener("blur", () => { if (this.dirty) save.now(); });
    addEventListener("pagehide", () => { if (this.dirty) save.now(); });
    this.addEventListener("change", (e) => { const b = e.target as HTMLInputElement; if (b.type === "checkbox") { b.toggleAttribute("checked", b.checked); this.dirty = true; save(); } });
    this.addEventListener("paste", (e) => { e.preventDefault(); const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/")); if (f) return void af.files.upload(f).then((u: any) => document.execCommand("insertHTML", false, `<img src="${u.url}" alt="">`)); const html = e.clipboardData?.getData("text/html"); html ? document.execCommand("insertHTML", false, clean(html)) : document.execCommand("insertText", false, e.clipboardData?.getData("text/plain") ?? ""); });
    this.addEventListener("keydown", (e) => { const m = e.metaKey || e.ctrlKey; if (m && e.key.toLowerCase() === "k") { e.preventDefault(); e.stopPropagation(); this.format("link"); } if (e.key === "Enter" && !e.shiftKey && /^H[1-6]$/.test(this.block()?.tagName ?? "")) setTimeout(() => { const b = this.block(); if (b && /^H[1-6]$/.test(b.tagName) && !b.textContent) document.execCommand("formatBlock", false, "p"); }); });
    this.addEventListener("click", (e) => { const a = (e.target as Element).closest("a"); if (a && this.isContentEditable && !(e.metaKey || e.ctrlKey)) e.preventDefault(); });
    document.addEventListener("selectionchange", () => this.float());
    try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch {}
  }
  private block(): HTMLElement | null { let n: Node | null = getSelection()?.anchorNode ?? null; while (n && n.parentNode !== this) n = n.parentNode; return n as HTMLElement | null; }
  private bare(e: Element) { const c = e.cloneNode(true) as HTMLElement; c.removeAttribute("data-b"); c.querySelectorAll("input[aria-label]").forEach((i) => i.removeAttribute("aria-label")); return clean(c.outerHTML); }

  private name() { for (const i of this.querySelectorAll<HTMLInputElement>("li>input[type=checkbox]")) i.setAttribute("aria-label", i.parentElement!.textContent?.trim() || "To do"); }
  private draw() {
    queueMicrotask(() => this.name());
    const want = [...this.data.items.values()].sort((a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1)), here = this.contains(document.activeElement) || document.activeElement === this ? this.block() : null;
    if (this.dirty) return; // Finish saving first; the answer brings everyone's changes together.
    const have = new Map([...this.children].map((c) => [(c as HTMLElement).dataset.b, c as HTMLElement]));
    let prev: Element | null = null;
    for (const b of want) {
      let el = have.get(b.id);
      const same = el && this.bare(el) === b.html;
      if (!same) {
        const t = document.createElement("template");
        t.innerHTML = clean(b.html);
        const fresh = (t.content.firstElementChild ?? h("p")) as HTMLElement;
        fresh.dataset.b = b.id;
        if (el) { const at = el === here ? caret(el) : null; el.replaceWith(fresh); if (at !== null) place(fresh, at); }
        el = fresh;
      }
      have.delete(b.id);
      const next: Element | null = prev ? prev.nextElementSibling : this.firstElementChild;
      if (next !== el) this.insertBefore(el!, next);
      prev = el!;
    }
    for (const el of have.values()) el.remove();
    this.toggleAttribute("empty", !this.textContent?.trim() && !this.querySelector("img,hr,li"));
    this.mark();
  }
  private save() {
    this.dirty = false;
    const ops: { id: string; set?: Partial<Block> | null; add?: Block }[] = [], seen = new Set<string>();
    // Loose text and line breaks at the top level become paragraphs.
    for (const n of [...this.childNodes]) if (n.nodeType === 3 && n.nodeValue!.trim()) { const p = h("p"); n.replaceWith(p); p.append(n); place(p, p.textContent!.length); }
    const kids = [...this.children] as HTMLElement[];
    kids.forEach((el, i) => {
      let id = el.dataset.b;
      if (!id || seen.has(id)) { id = af._.newId(10); el.dataset.b = id; }
      seen.add(id);
      const html = this.bare(el), cur = this.data.items.get(id);
      if (!cur) { const before = kids[i - 1] ? (ops.find((o) => o.id === kids[i - 1].dataset.b)?.add?.pos ?? this.data.items.get(kids[i - 1].dataset.b!)?.pos ?? i) : 0, after = kids.slice(i + 1).map((k) => this.data.items.get(k.dataset.b ?? "")?.pos).find((p) => p !== undefined && p > before) ?? before + 2; ops.push({ id, add: { id, html, pos: (before + after) / 2 } }); }
      else if (cur.html !== html) ops.push({ id, set: { html } });
    });
    for (const id of this.data.items.keys()) if (!seen.has(id)) ops.push({ id, set: null });
    if (!ops.length) { this.state.textContent = ""; return; }
    this.data.run(ops).then(() => { if (!this.dirty) { this.state.textContent = "Saved"; setTimeout(() => { if (this.state.textContent === "Saved") this.state.textContent = ""; }, 1600); } });
  }
  private shortcut(e: InputEvent) {
    if (e.data !== " " && e.data !== "-") return;
    const b = this.block();
    if (!b || !/^(P|DIV)$/.test(b.tagName)) return;
    const t = b.textContent ?? "", m = t.match(/^(#{1,3}|[-*]|1\.|>|\[ ?\])\s$/);
    if (t === "---") { b.replaceWith(h("hr"), Object.assign(h("p"), { innerHTML: "<br>" })); return; }
    if (!m) return;
    b.textContent = "";
    const k = m[1];
    if (k[0] === "#") document.execCommand("formatBlock", false, `h${k.length}`);
    else if (k === ">") document.execCommand("formatBlock", false, "blockquote");
    else if (k[0] === "[") { const li = h("li", {}, h("input", { type: "checkbox" }), "\u200b"); b.replaceWith(h("ul", {}, li)); place(li, 1); }
    else document.execCommand(k === "1." ? "insertOrderedList" : "insertUnorderedList");
  }
  private format(id: string) {
    const b = this.block();
    if (id === "bold" || id === "italic") document.execCommand(id);
    else if (id === "link") { const a = getSelection()?.anchorNode?.parentElement?.closest("a"); const v = prompt("Link to", a?.getAttribute("href") ?? "https://"); if (v === null) return; v && v !== "https://" ? document.execCommand("createLink", false, /^[a-z]+:|^[/#]/i.test(v) ? v : `https://${v}`) : document.execCommand("unlink"); }
    else if (id === "h2") document.execCommand("formatBlock", false, b?.tagName === "H2" ? "h3" : b?.tagName === "H3" ? "p" : "h2");
    else if (id === "ul") document.execCommand("insertUnorderedList");
    else if (id === "quote") document.execCommand("formatBlock", false, b?.tagName === "BLOCKQUOTE" ? "p" : "blockquote");
    this.dispatchEvent(new InputEvent("input", { bubbles: true }));
  }
  private float() {
    const sel = getSelection(), ok = sel && !sel.isCollapsed && this.isContentEditable && this.contains(sel.anchorNode);
    this.bar.style.display = ok ? "flex" : "none";
    const b = this.contains(sel?.anchorNode ?? null) ? this.block()?.dataset?.b : undefined;
    this.room?.set({ b: b ?? null });
    if (!ok) return;
    const r = sel.getRangeAt(0).getBoundingClientRect(), w = this.bar.offsetWidth;
    this.bar.style.left = `${Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8) + scrollX}px`;
    this.bar.style.top = `${(r.top > 60 ? r.top - 54 : r.bottom + 10) + scrollY}px`;
  }
  private meet() { this.room = af.room("doc"); this.room.onPeers(() => this.mark()); }
  private mark() {
    this.marks.replaceChildren(...((this.room?.peers ?? []) as any[]).filter((p) => !p.me && p.state?.b).flatMap((p) => { const el = this.querySelector(`[data-b="${CSS.escape(p.state.b)}"]`); if (!el) return []; const r = el.getBoundingClientRect(), m = h("div", { class: "af-dwho" }, p.user?.name ?? "Someone"); m.style.cssText = `--k:${p.user?.color};left:${Math.max(90, r.left + scrollX - 12)}px;top:${r.top + scrollY + 2}px`; return [m]; }));
  }
}
function caret(el: Element): number | null { const s = getSelection(); if (!s?.rangeCount || !el.contains(s.anchorNode)) return null; const r = document.createRange(); r.selectNodeContents(el); r.setEnd(s.anchorNode!, s.anchorOffset); return r.toString().length; }
function place(el: Element, at: number) { const w = document.createTreeWalker(el, 4); let n: Node | null; while ((n = w.nextNode())) { const l = n.nodeValue!.length; if (at <= l) { getSelection()?.collapse(n, at); return; } at -= l; } getSelection()?.selectAllChildren(el); getSelection()?.collapseToEnd(); }
define("af-doc", Doc);
