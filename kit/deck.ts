import { af, calm, css, define, h, parsed } from "./_base.ts";

/**
 * <af-deck>: slides on a fixed 1920×1080 stage that scales to any window. Keyboard, touch, overview,
 * presenter view, everyone following along, print, and the hooks proofs and PowerPoint export use.
 */
const W = 1920, H = 1080;
class Deck extends HTMLElement {
  slides: HTMLElement[] = [];
  private at = 0;
  private step = 0;
  private stage!: HTMLElement;
  private bar!: HTMLElement;
  private shadow!: ShadowRoot;
  private room: any = null;
  private leading = false;
  private following = true;
  private second: Window | null = null;
  private began = 0;
  /** For the proof's picture: every slide on one screen. */
  private snug = false;

  connectedCallback() {
    if (this.shadowRoot) return;
    this.shadow = this.attachShadow({ mode: "open" });
    css(this as any, `
:host{position:fixed;inset:0;display:block;overflow:hidden;background:var(--bg);color:var(--ink);font-family:var(--font-body);outline:none;touch-action:pan-y;--deck-line:1.25}
.stage{position:absolute;left:50%;top:50%;width:${W}px;height:${H}px;transform-origin:0 0}
::slotted(section){position:absolute;inset:0;box-sizing:border-box;width:${W}px;height:${H}px;overflow:hidden;display:flex;flex-direction:column;padding:104px 120px;background:var(--bg);color:var(--ink);font-size:36px;line-height:1.4;visibility:hidden;opacity:0;transition:opacity .28s,visibility 0s .28s}
::slotted(section[data-on]){visibility:visible;opacity:1;transition:opacity .28s}
::slotted(section[data-tone=dark]){background:var(--ink)!important;color:var(--bg)!important}::slotted(section[data-tone=accent]){background:var(--accent)!important;color:var(--on-accent)!important}
:host([still]) ::slotted(section){transition:none!important}
.bar{position:absolute;right:16px;bottom:14px;display:flex;align-items:center;gap:2px;padding:4px;border-radius:999px;background:color-mix(in oklab,var(--ink) 88%,transparent);color:var(--bg);font:600 14px/1 system-ui,sans-serif;opacity:0;transition:opacity .2s;z-index:5}
:host(:hover) .bar,.bar:focus-within,:host([touch]) .bar{opacity:1}.bar[hidden]{display:none}
.bar button{all:unset;display:grid;place-items:center;min-width:36px;height:36px;border-radius:18px;cursor:pointer}.bar button:hover{background:color-mix(in oklab,var(--bg) 20%,transparent)}.bar button:focus-visible{outline:2px solid var(--bg);outline-offset:-2px}.bar button[aria-pressed=true]{background:var(--bg);color:var(--ink)}
.bar .n{padding:0 8px;font-variant-numeric:tabular-nums;white-space:nowrap}.bar svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.track{position:absolute;left:0;bottom:0;height:3px;background:var(--accent);transition:width .25s;z-index:4}
.say{position:absolute;left:50%;top:18px;transform:translateX(-50%);padding:9px 16px;border-radius:999px;background:var(--ink);color:var(--bg);font:600 14px/1.2 system-ui,sans-serif;z-index:6;cursor:pointer;border:0}
.say[hidden]{display:none}
:host([overview]){overflow:auto;background:color-mix(in oklab,var(--ink) 12%,var(--bg))}:host([overview]) .bar,:host([overview]) .track{display:none}
@media print{:host{position:static;overflow:visible;height:auto}.bar,.track,.say{display:none!important}.stage{position:static;transform:none!important;height:auto}::slotted(section){position:relative!important;inset:auto!important;visibility:visible!important;opacity:1!important;break-after:page;break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}}`);
    const ico = (d: string) => { const t = document.createElement("template"); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; return t.content.firstChild!; };
    const btn = (label: string, d: string, fn: () => void, id = "") => h("button", { "aria-label": label, title: label, onclick: fn, id }, ico(d));
    this.stage = h("div", { class: "stage" }, h("slot"));
    this.bar = h("div", { class: "bar", role: "toolbar", "aria-label": "Slides" }, btn("Previous", "M15 5l-7 7 7 7", () => this.go(-1)), h("span", { class: "n" }), btn("Next", "M9 5l7 7-7 7", () => this.go(1)), btn("All slides (O)", "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", () => this.overview()), btn("Presenter view (P)", "M4 5h16v10H4zM12 15v4M8 19h8", () => this.present()), btn("Present to everyone here (L)", "M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.6 4.6a10.5 10.5 0 0 0 0 14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8", () => this.lead(), "lead"), btn("Full screen (F)", "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", () => this.full()));
    this.shadow.append(this.stage, h("div", { class: "track" }), this.bar, h("button", { class: "say", hidden: true }));
    document.head.append(h("style", {}, `html:has(af-deck),html:has(af-deck) body{margin:0;height:100%;overflow:hidden}af-deck>section>aside.notes{display:none!important}af-deck [data-step]{transition:opacity .3s,transform .3s}af-deck [data-step].af-wait{opacity:0;transform:translateY(12px)}af-deck h1,af-deck h2{font-family:var(--font-display);line-height:1.04;letter-spacing:-.02em;margin:0;text-wrap:balance}af-deck h1{font-size:132px}af-deck h2{font-size:84px}af-deck p{margin:0;text-wrap:pretty}
@media print{@page{size:${W}px ${H}px;margin:0}html:has(af-deck),html:has(af-deck) body{height:auto;overflow:visible}af-deck [data-step]{opacity:1!important;transform:none!important}}@media(prefers-reduced-motion:reduce){af-deck [data-step]{transition:none}}`));
    if (calm.matches) this.setAttribute("still", "");
    parsed(() => this.start());
  }
  private start() {
    this.slides = [...this.children].filter((c): c is HTMLElement => c.tagName === "SECTION");
    this.slides.forEach((x, i) => { x.setAttribute("aria-roledescription", "slide"); x.setAttribute("aria-label", `${i + 1} of ${this.slides.length}`); });
    if (af?.mode === "proof") this.bar.hidden = true;
    this.tabIndex = 0;
    this.setAttribute("role", "region");
    this.setAttribute("aria-label", this.getAttribute("aria-label") ?? (document.title || "Slides"));
    new ResizeObserver(() => this.fit()).observe(this);
    this.fit();
    this.show(Math.max(0, (parseInt(location.hash.slice(1)) || 1) - 1), 0, false);
    if (this.upright()) { const n = this.at; this.stacked = true; this.setAttribute("overview", ""); this.lay(); if (n) this.scrollTop = this.slides[n].getBoundingClientRect().top - 60; }
    addEventListener("hashchange", () => { const n = parseInt(location.hash.slice(1)) - 1; if (n >= 0 && n !== this.at) this.show(n, 0); });
    addEventListener("keydown", (e) => this.key(e));
    addEventListener("beforeprint", () => this.removeAttribute("overview"));
    this.addEventListener("click", (e) => {
      if (this.hasAttribute("overview")) { const t = (e.target as Element).closest("af-deck>section"); if (t) { this.stacked = false; this.removeAttribute("overview"); this.lay(); this.show(this.slides.indexOf(t as HTMLElement), 0); } return; }
      if ((e.composedPath() as Element[]).some((x) => x.matches?.("a,button,input,select,textarea,label,summary,video,audio,af-chart,[data-live],[contenteditable]")) || getSelection()?.toString()) return;
      this.go(e.clientX < this.clientWidth * 0.25 ? -1 : 1);
    });
    let x0 = 0, y0 = 0;
    this.addEventListener("touchstart", (e) => { this.setAttribute("touch", ""); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    this.addEventListener("touchend", (e) => { const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) this.go(dx < 0 ? 1 : -1); });
    af?.keep?.(() => [this.at, this.step], ([a, b]: number[]) => this.show(a, b));
    this.join();
  }
  /** One person leads; everyone else's slides follow until they turn a page themselves. */
  private join() {
    if (!af || af.mode === "proof" || af.mode === "file") { this.shadow.getElementById("lead")!.hidden = true; return; }
    this.room = af.room("deck");
    const say = this.shadow.querySelector<HTMLButtonElement>(".say")!;
    say.onclick = () => { this.following = true; say.hidden = true; const l = this.room.peers.find((p: any) => p.state?.lead && !p.me); if (l) this.show(l.state.at, l.state.step); };
    this.room.onPeers((ps: any[]) => {
      const l = ps.find((p) => p.state?.lead && !p.me);
      if (this.leading) return;
      if (!l) { say.hidden = true; this.following = true; return; }
      if (this.following) this.show(l.state.at, l.state.step, false); else { say.textContent = `Follow ${l.user?.name ?? "the presenter"}`; say.hidden = false; }
    });
  }
  private lead() { if (!this.room) return; if (!af.me.can.write) return; this.leading = !this.leading; this.shadow.getElementById("lead")!.setAttribute("aria-pressed", String(this.leading)); this.room.set({ lead: this.leading, at: this.at, step: this.step }); }

  /** Upright phones get the slides as a column to scroll; tap one to open it. */
  private upright() { return this.clientWidth < 600 && this.clientHeight > this.clientWidth * 1.2; }
  private stacked = false;
  private fit(): void { if (this.stacked && !this.upright()) { this.stacked = false; this.removeAttribute("overview"); this.lay(); return; } if (this.hasAttribute("overview")) return this.lay(); const k = Math.min(this.clientWidth / W, this.clientHeight / H); this.stage.style.transform = `scale(${k}) translate(-50%,-50%)`; }
  private steps(i = this.at) { return [...this.slides[i].querySelectorAll<HTMLElement>("[data-step]")].sort((a, b) => (Number(a.dataset.step) || 0) - (Number(b.dataset.step) || 0)); }
  go(d: number) {
    const n = this.steps().length;
    if (!this.leading && this.room?.peers.some((p: any) => p.state?.lead && !p.me)) { this.following = false; }
    if (d > 0 && this.step < n) return this.show(this.at, this.step + 1);
    if (d < 0 && this.step > 0) return this.show(this.at, this.step - 1);
    const to = this.at + d;
    if (to < 0 || to >= this.slides.length) return;
    this.show(to, d < 0 ? this.steps(to).length : 0);
  }
  show(i: number, step = 0, tell = true) {
    if (!this.slides.length) return;
    this.at = Math.min(this.slides.length - 1, Math.max(0, i || 0));
    this.step = step;
    this.slides.forEach((s, k) => { s.toggleAttribute("data-on", k === this.at); s.inert = k !== this.at; });
    this.steps().forEach((e, k) => e.classList.toggle("af-wait", k >= this.step));
    this.shadow.querySelector(".n")!.textContent = `${this.at + 1} / ${this.slides.length}`;
    this.shadow.querySelector<HTMLElement>(".track")!.style.width = `${((this.at + 1) / this.slides.length) * 100}%`;
    if (location.hash.slice(1) !== String(this.at + 1) && af?.mode !== "proof") history.replaceState(null, "", `#${this.at + 1}`);
    if (this.leading && tell) this.room.set({ lead: true, at: this.at, step: this.step });
    this.dispatchEvent(new CustomEvent("slide", { detail: { index: this.at, step: this.step }, bubbles: true }));
    this.draw2();
  }
  private key(e: KeyboardEvent) {
    if ((e.target as Element)?.closest?.("input,textarea,select,[contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(k)) { if (k === "Enter" && this.hasAttribute("overview")) return; if ((k === " " || k === "Enter") && (e.target as Element)?.closest?.("button,a")) return; e.preventDefault(); this.go(1); }
    else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(k)) { e.preventDefault(); this.go(-1); }
    else if (k === "Home") this.show(0); else if (k === "End") this.show(this.slides.length - 1);
    else if (k === "o" || k === "O" || (k === "Escape" && this.hasAttribute("overview"))) this.overview();
    else if (k === "p" || k === "P") this.present(); else if (k === "f" || k === "F") this.full(); else if (k === "l" || k === "L") this.lead();
  }
  private full() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); }
  overview() { this.toggleAttribute("overview"); this.stacked = this.hasAttribute("overview") && this.upright(); this.lay(); if (this.hasAttribute("overview")) this.slides[this.at]?.scrollIntoView({ block: "center" }); }
  private lay(): void {
    const on = this.hasAttribute("overview");
    if (!on) { this.slides.forEach((s) => s.removeAttribute("style-af")); this.slides.forEach((s) => { for (const p of ["transform", "transform-origin", "visibility", "opacity", "cursor", "pointer-events"]) s.style.removeProperty(p); s.inert = s !== this.slides[this.at]; }); this.stage.style.height = `${H}px`; this.stage.style.cssText = ""; return this.fit(); }
    const w = this.clientWidth, gap = this.stacked ? 8 : 18, wide = (k: number) => (w - gap * (k + 1)) / k;
    let n = Math.max(1, Math.round(w / 340));
    if (this.snug) for (n = 1; n < 8 && Math.ceil(this.slides.length / n) * ((wide(n) * H) / W + gap) + gap > this.clientHeight; ) n++;
    const cw = wide(n), k = cw / W, ch = H * k;
    this.stage.style.cssText = `left:0;top:0;transform:none;width:${w}px;height:${Math.ceil(this.slides.length / n) * (ch + gap) + gap}px`;
    this.slides.forEach((s, i) => { s.inert = false; s.style.transformOrigin = "0 0"; s.style.transform = `translate(${gap + (i % n) * (cw + gap)}px,${gap + Math.floor(i / n) * (ch + gap)}px) scale(${k})`; s.style.visibility = "visible"; s.style.opacity = "1"; s.style.cursor = "pointer"; s.querySelectorAll(".af-wait").forEach((e) => e.classList.remove("af-wait")); });
  }

  /** The speaker's own window: this slide, the next one, notes and a clock. */
  private present() {
    if (this.second && !this.second.closed) return this.second.focus();
    const w = (this.second = window.open("", "", "width=1100,height=720"));
    if (!w) return;
    this.began = Date.now();
    w.document.title = `Presenter: ${document.title}`;
    w.document.head.innerHTML = `<style>body{margin:0;display:grid;grid-template:auto 1fr/1.6fr 1fr;gap:20px;height:100vh;box-sizing:border-box;padding:20px;background:#17181c;color:#f1f2f5;font:20px/1.5 system-ui}header{grid-column:1/-1;display:flex;justify-content:space-between;font-variant-numeric:tabular-nums}.v{position:relative;aspect-ratio:16/9;overflow:hidden;border-radius:6px;background:#000}.v>div{position:absolute;inset:0;width:${W}px;height:${H}px;transform-origin:0 0}#notes{overflow:auto;font-size:24px;white-space:pre-line}h2{font-size:15px;margin:0 0 8px;color:#a3a8b4}</style>`;
    for (const x of document.querySelectorAll("style,link[rel=stylesheet]")) w.document.head.append(w.document.importNode(x, true));
    w.document.body.innerHTML = `<header><b id="n"></b><span id="t"></span></header><div><h2>Now</h2><div class="v" id="a"></div></div><div style="display:flex;flex-direction:column;min-height:0"><h2>Next</h2><div class="v" id="b"></div><h2 style="margin-top:20px">Notes</h2><div id="notes"></div></div>`;
    w.addEventListener("keydown", (e) => this.key(e));
    const tick = setInterval(() => { if (w.closed) return clearInterval(tick); const s = Math.floor((Date.now() - this.began) / 1000); w.document.getElementById("t")!.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 500);
    this.draw2();
  }
  private draw2() {
    const w = this.second;
    if (!w || w.closed) return;
    w.document.getElementById("n")!.textContent = `${this.at + 1} / ${this.slides.length}`;
    w.document.getElementById("notes")!.textContent = this.slides[this.at].querySelector(".notes")?.textContent?.trim() || "No notes for this slide.";
    for (const [id, i] of [["a", this.at], ["b", this.at + 1]] as const) { const box = w.document.getElementById(id)!; box.replaceChildren(); const src = this.slides[i]; if (!src) continue; const c = w.document.importNode(src, true) as HTMLElement; c.style.cssText += `;box-sizing:border-box;width:${W}px;height:${H}px;display:flex;flex-direction:column;padding:104px 120px;font-size:36px;line-height:1.4;overflow:hidden;background:var(--bg);color:var(--ink)`; const d = w.document.createElement("div"); d.append(c); box.append(d); d.style.transform = `scale(${box.clientWidth / W})`; }
  }

  // ---- For proofs and exports ----------------------------------------------------------------------
  /** Checks every slide for content past its edges, then leaves the overview showing for the picture. */
  proof() {
    this.setAttribute("still", "");
    const over: { n: number; by: number; what: string }[] = [], was = this.at;
    this.stage.style.transform = "none";
    this.slides.forEach((s, i) => {
      this.show(i, 99, false);
      const base = s.getBoundingClientRect();
      let worst = { by: 0, what: "" };
      for (const e of s.querySelectorAll<HTMLElement>("*")) {
        if (e.closest(".notes,[data-bleed],[aria-hidden=true]")) continue;
        const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim());
        if (!own && !/^(IMG|SVG|CANVAS|VIDEO|TABLE|AF-CHART)$/i.test(e.tagName)) continue;
        const rg = document.createRange(); rg.selectNodeContents(e);
        const r = own ? rg.getBoundingClientRect() : e.getBoundingClientRect();
        if (!r.width) continue;
        // Measured to the letters, not to the taller line box around them.
        const air = own ? Math.max(0, (rg.getClientRects()[0].height - parseFloat(getComputedStyle(e).fontSize) * 0.86) / 2) : 0;
        const by = Math.max(r.right - base.right, r.bottom - air - base.bottom, base.left - r.left, base.top - r.top - air);
        if (by > Math.max(4, worst.by)) worst = { by: Math.round(by), what: `${e.tagName.toLowerCase()} "${(e.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40)}"` };
      }
      if (worst.by) over.push({ n: i + 1, ...worst });
    });
    this.show(was, 99, false);
    this.snug = true;
    this.toggleAttribute("overview", true);
    this.lay();
    return { slides: this.slides.length, over };
  }
  /** Hides a slide's words and returns them with their positions, so they can go back on top as real text. */
  capture(i: number) {
    this.setAttribute("still", "");
    this.bar.hidden = true;
    this.shadow.querySelector<HTMLElement>(".track")!.style.display = "none";
    document.querySelectorAll("[data-af-hid]").forEach((e) => { (e as HTMLElement).style.removeProperty("color"); (e as HTMLElement).style.removeProperty("-webkit-text-fill-color"); e.removeAttribute("data-af-hid"); });
    this.show(i, 99, false);
    const s = this.slides[i], base = s.getBoundingClientRect(), k = W / base.width, texts: any[] = [];
    const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const hex = (c: string) => { cv.fillStyle = "#000"; cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join(""); };
    const inline = (e: Element) => /^(inline|contents)/.test(getComputedStyle(e).display) && !/inline-(block|flex|grid)/.test(getComputedStyle(e).display);
    const visit = (e: HTMLElement) => {
      if (e.matches(".notes,svg,canvas,af-chart,video,script,style")) return;
      const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim());
      if (!own || ![...e.children].every(inline)) { for (const c of e.children) visit(c as HTMLElement); if (!own) return; }
      const cs = getComputedStyle(e), rg = document.createRange();
      rg.selectNodeContents(e);
      const r = rg.getBoundingClientRect(), box = e.getBoundingClientRect(), size = parseFloat(cs.fontSize);
      if (!r.width || cs.visibility === "hidden") return;
      const runs: any[] = [];
      const add = (n: Node, st: CSSStyleDeclaration) => { if (n.nodeType === 3) { let t = n.nodeValue!.replace(/\s+/g, " "); if (st.textTransform === "uppercase") t = t.toUpperCase(); if (t) runs.push({ text: t, bold: Number(st.fontWeight) >= 600, italic: st.fontStyle === "italic", color: hex(st.color) }); } else if (n.nodeName === "BR") { if (runs.length) runs.at(-1).br = true; } else if (n instanceof HTMLElement) n.childNodes.forEach((c) => add(c, getComputedStyle(n))); };
      e.childNodes.forEach((n) => add(n, cs));
      if (runs.length) { runs[0].text = runs[0].text.trimStart(); runs.at(-1).text = runs.at(-1).text.trimEnd(); }
      const lh = parseFloat(cs.lineHeight) || size * 1.2, lines = Math.max(1, Math.round((r.height * k) / lh)), align = cs.textAlign === "center" ? "center" : /right|end/.test(cs.textAlign) ? "right" : "left";
      texts.push({ x: (Math.max(box.left, align === "left" ? r.left : box.left) - base.left) * k, y: (r.top - base.top) * k, w: (lines > 1 || align !== "left" ? box.width : r.width) * k, h: r.height * k, size, leading: lh / size, lines, align, tracking: parseFloat(cs.letterSpacing) || 0, font: cs.fontFamily.split(",")[0].replace(/["']/g, "").trim(), runs });
      e.dataset.afHid = "";
      e.style.setProperty("color", "transparent", "important");
      e.style.setProperty("-webkit-text-fill-color", "transparent", "important");
    };
    for (const c of s.children) visit(c as HTMLElement);
    return { texts, notes: s.querySelector(".notes")?.textContent?.trim() ?? "" };
  }
}
define("af-deck", Deck);
