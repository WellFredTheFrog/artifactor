import { depth, distance, family, readable } from "../server/color.ts";
import type { Artifactor } from "../runtime/runtime.ts";

/** What every kit shares: default tokens at zero specificity, so a page or a brand always wins. */
export const af = (window as any).artifactor as Artifactor;
const LIGHT = "--bg:#fff;--surface:#f5f6f8;--ink:#15171c;--muted:#5c616c;--line:#dfe1e6;--accent:#1f6fd6;--on-accent:#fff;--accent-ink:#1f6fd6;--accent-2:#f0692a;--good:#0a7a43;--warn:#8f5b00;--bad:#c2282d;--c1:var(--af-c1,#1f6fd6);--c2:var(--af-c2,#f47230);--c3:var(--af-c3,#00a886);--c4:var(--af-c4,#f2a600);--c5:var(--af-c5,#e56a9f);--c6:var(--af-c6,#008a17);--c7:var(--af-c7,#6a4ce2);--c8:var(--af-c8,#ec4647);--band:var(--af-band,#15171c);--on-band:var(--af-on-band,#fff)";
const DARK = "--bg:#14161b;--surface:#1e2128;--ink:#f1f2f5;--muted:#a3a8b4;--line:#323741;--accent:#5aa2f2;--on-accent:#0c1420;--accent-ink:#7db6f6;--accent-2:#f28a56;--good:#4fc98a;--warn:#e5ab42;--bad:#ff8486;--c1:var(--af-c1,#4b9bf0);--c2:var(--af-c2,#ee7a3f);--c3:var(--af-c3,#16b494);--c4:var(--af-c4,#d99a16);--c5:var(--af-c5,#e4609a);--c6:var(--af-c6,#2cb043);--c7:var(--af-c7,#9887ef);--c8:var(--af-c8,#eb6263);--band:var(--af-band,#23262e);--on-band:var(--af-on-band,#f1f2f5)";
/**
 * Tones: put data-tone on any element and everything inside it, charts and drawings included, is
 * restyled for that ground. The values at the root are kept under --r-* so a tone can swap them.
 */
const KEEP = ["bg", "surface", "ink", "muted", "line", "accent", "on-accent", "accent-ink", "accent-2", "band", "on-band", "good", "warn", "bad", "c1", "c2", "c3", "c4", "c5", "c6"];
const ground = (bg: string, ink: string, acc: string, on: string, two: string, soft = "74%") => `--bg:${bg};--ink:${ink};--surface:color-mix(in oklab,${ink} 9%,${bg});--muted:color-mix(in oklab,${ink} ${soft},${bg});--line:color-mix(in oklab,${ink} 24%,${bg});--accent:${acc};--accent-ink:${acc};--on-accent:${on};--accent-2:${two};--good:${ink};--bad:${ink};--warn:${ink};--c1:${acc};--c2:${two};--c3:color-mix(in oklab,${acc} 60%,${ink});--c4:color-mix(in oklab,${ink} 55%,${bg});--c5:color-mix(in oklab,${two} 60%,${ink});--c6:color-mix(in oklab,${ink} 80%,${bg});--band:color-mix(in oklab,${ink} 14%,${bg});--on-band:${ink};background-color:var(--bg);color:var(--ink)`;
const TONES = `:where(:root){${KEEP.map((k) => `--r-${k}:var(--${k})`).join(";")}}
:where([data-tone=dark]){${ground("var(--dark-bg)", "var(--dark-ink)", "var(--dark-accent)", "var(--dark-on)", "var(--dark-two)", "var(--dark-soft,74%)")}}
:where([data-tone=band],af-doc:not([paper],[plain])>:is(header,h1):first-child:not([data-tone])){${ground("var(--r-band)", "var(--r-on-band)", "var(--band-accent)", "var(--band-on)", "var(--band-two)", "var(--band-soft,74%)")}}
:where([data-tone=accent]){${ground("var(--r-accent)", "var(--r-on-accent)", "var(--r-on-accent)", "var(--r-accent)", "color-mix(in oklab,var(--r-on-accent) 62%,var(--r-accent))")};--muted:var(--ink)}
:where([data-tone=tint]){--bg:color-mix(in oklab,var(--r-accent) 11%,var(--r-bg));--surface:color-mix(in oklab,var(--r-bg) 72%,var(--bg));--line:color-mix(in oklab,var(--r-accent) 26%,var(--r-bg));background-color:var(--bg)}
:where([data-tone=surface]){--bg:var(--r-surface);--surface:var(--r-bg);background-color:var(--bg)}`;
if (!document.querySelector("style[data-af-kit]")) {
  const s = document.createElement("style");
  s.dataset.afKit = "";
  s.textContent = `@font-face{font-family:"Mona Sans Variable";src:url(/_kit/mona.woff2) format("woff2");font-weight:200 900;font-stretch:75% 125%;font-display:swap}:where(:root){${LIGHT};--font-display:"Mona Sans Variable",system-ui,sans-serif;--font-body:"Mona Sans Variable",system-ui,sans-serif;--font-mono:ui-monospace,monospace;--radius:10px;--radius-button:10px;--border:1px;--display-weight:700;--display-tracking:-.02em}@media(prefers-color-scheme:dark){:where(:root:not([data-theme=light])){${DARK}}}:where(:root[data-theme=dark]){${DARK}}\n${TONES}`;
  (document.head ?? document.documentElement).prepend(s);
  // Which of the page's own colours shows up on its dark and its big colour can only be known by looking.
  const pick = document.createElement("style");
  s.after(pick);
  const set = () => {
    // Data colours and the big colour that a page doesn't set are made to go with the ones it does.
    pick.textContent = "";
    const u = (c: RGB) => c.map((v) => v / 255) as RGB, w = (c: RGB) => c.map((v) => v * 255) as RGB, page = u(rgb("var(--bg)")), a1 = u(rgb("var(--accent)")), a2 = u(rgb("var(--accent-2)")), first = [readable(a1, page, 3)], next = readable(a2, page, 3);
    if (distance(first[0], next) > 0.12) first.push(next);
    const deepest = w(depth(a1, u(rgb("var(--ink)")), page)), own = `${family(first, page).map((c, i) => `--af-c${i + 1}:${hexOf(w(c))};`).join("")}--af-band:${hexOf(deepest)};--af-on-band:${ratio(deepest, [255, 255, 255]) > 4.5 ? "#fff" : "#0c0c0f"};`;
    // A page may paint its ground in a strong colour and keep dark ink for the cards on it. Controls then need a paper of their own.
    const pg = rgb("var(--bg)"), wd = rgb("var(--ink)"), sf = rgb("var(--surface)"), clear = (c: RGB) => ratio(c, wd) >= 5, lost = clear(pg) ? "" : `--af-paper:${clear(sf) ? hexOf(sf) : lum(wd) < 0.3 ? "#fff" : "#16171b"};--af-on-ink:${lum(wd) < 0.3 ? "#fff" : "#0c0c0f"};`;
    pick.textContent = `:root{${own}${lost}}`;
    const g = (k: string) => rgb(`var(--${k})`), bg = g("bg"), ink = g("ink"), band = g("band"), on = g("on-band"), acc = g("accent"), two = g("accent-2");
    const deep = lum(ink) < lum(bg) ? ink : lum(band) < 0.2 ? band : bg, pale = lum(ink) < lum(bg) ? bg : ink;
    const best = (ground: RGB, words: RGB, list: RGB[], min = 2.6) => list.find((c) => ratio(c, ground) >= min) ?? words;
    const text = (c: RGB) => (ratio(c, [255, 255, 255]) > ratio(c, [12, 12, 15]) ? "#fff" : "#0c0c0f");
    // Quiet words are the ground showing through, but never so much of it that they stop being readable.
    const soft = (ground: RGB, words: RGB) => { let p = 74; while (p < 100 && ratio(rgb(`color-mix(in oklab,${hexOf(words)} ${p}%,${hexOf(ground)})`), ground) < 4.7) p += 4; return `${Math.min(100, p)}%`; };
    const da = best(deep, pale, [acc, two, g("c1")]), ba = best(band, on, [acc, two, g("c1")]), rest = (a: RGB, l: RGB[]) => l.filter((c) => hexOf(c) !== hexOf(a));
    pick.textContent = `:root{${own}${lost}--dark-bg:${hexOf(deep)};--dark-ink:${hexOf(pale)};--dark-accent:${hexOf(da)};--dark-on:${text(da)};--dark-soft:${soft(deep, pale)};--dark-two:${hexOf(best(deep, pale, rest(da, [two, acc, g("c3")])))};--band-accent:${hexOf(ba)};--band-on:${text(ba)};--band-soft:${soft(band, on)};--band-two:${hexOf(best(band, on, rest(ba, [two, acc])))}}`;
  };
  const go = () => { if (document.body) set(); };
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", go) : queueMicrotask(go);
  addEventListener("load", go);
  af?.onTheme?.(go);
}
export type RGB = [number, number, number];
let eye: CanvasRenderingContext2D | undefined;
/** What any CSS colour, tokens included, comes to on this element. */
export function rgb(color: string, el: Element = document.body): RGB {
  const i = document.createElement("i");
  i.style.cssText = `display:none;color:${color}`;
  (el.shadowRoot ?? el).append(i);
  const c = getComputedStyle(i).color;
  i.remove();
  eye ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  eye.clearRect(0, 0, 1, 1); eye.fillStyle = "#000"; eye.fillStyle = c; eye.fillRect(0, 0, 1, 1);
  const d = eye.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}
export const lum = (c: RGB) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const ratio = (a: RGB, b: RGB) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const hexOf = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
export const css = (el: { shadowRoot: ShadowRoot | null }, text: string) => { const s = new CSSStyleSheet(); s.replaceSync(text); el.shadowRoot!.adoptedStyleSheets = [...el.shadowRoot!.adoptedStyleSheets, s]; };
export const define = (name: string, c: CustomElementConstructor) => { if (!customElements.get(name)) customElements.define(name, c); };
/** Runs once an element's children have been parsed: kits load in the head, before the body exists. */
export const parsed = (fn: () => void) => (document.readyState === "loading" ? addEventListener("DOMContentLoaded", fn, { once: true }) : queueMicrotask(fn));
export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Node | string | null | undefined | false)[]) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k in e && k !== "list" && typeof v !== "string") (e as any)[k] = v; else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? "" : String(v));
  e.append(...(kids.filter((x) => x !== null && x !== undefined && x !== false) as (Node | string)[]));
  return e;
};
export const s = (tag: string, props: Record<string, any> = {}, ...kids: (Node | string)[]) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null) e.setAttribute(k, String(v)); e.append(...kids); return e; };
export const later = <A extends any[]>(fn: (...a: A) => void, ms: number) => { let t: any; const g = (...a: A) => { clearTimeout(t); t = setTimeout(() => { t = 0; fn(...a); }, ms); }; g.now = (...a: A) => { clearTimeout(t); t = 0; fn(...a); }; g.waiting = () => !!t; return g; };
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
/** Takes typed quote marks off a quotation that is given its own. */
export function unquote(q: Element) {
  const w = document.createTreeWalker(q, 4), t: Text[] = []; for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue!.trim() && !n.parentElement!.closest("cite,footer,small")) t.push(n as Text);
  if (!t.length || !/^\s*["“«„]/.test(t[0].data) || !/["”»“]\s*$/.test(t.at(-1)!.data)) return;
  t[0].data = t[0].data.replace(/^\s*["“«„]\s?/, ""); const e = t.at(-1)!; e.data = e.data.replace(/\s?["”»“]\s*$/, "");
}
export const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Runs an arrival once the element is first seen. Never in proofs, print or for people who asked for calm; the finished state is always the real one. */
export function arrive(el: Element, fn: () => void) {
  if (calm.matches || af?.mode === "proof" || typeof IntersectionObserver === "undefined") return;
  const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); fn(); } }, { threshold: 0.15 });
  io.observe(el);
}

/**
 * How large headings can be set in the page's own display face: a wide face is set smaller and a
 * condensed one larger, so the same layout suits both. Kept in --display-scale.
 */
let sized = false;
export function measure() {
  if (sized) return;
  sized = true;
  const go = () => {
    const i = document.createElement("span");
    i.textContent = "The harbour opens at nine 0123";
    i.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font:var(--display-weight,700) 100px/1 var(--font-display);letter-spacing:var(--display-tracking,0)";
    document.body.append(i);
    const w = i.offsetWidth; i.remove();
    if (w) document.documentElement.style.setProperty("--display-scale", String(Math.round(clamp((1440 / w) ** 0.8, 0.66, 1.34) * 1000) / 1000));
  };
  const soon = () => { go(); document.fonts?.ready.then(go); document.fonts?.addEventListener?.("loadingdone", go); };
  document.body ? soon() : addEventListener("DOMContentLoaded", soon, { once: true });
}
/** Kit styles for the page's own elements, in a layer so any rule the page writes wins. */
export function dress(name: string, text: string) {
  if (document.querySelector(`style[data-af-dress="${name}"]`)) return;
  const s = document.createElement("style");
  s.dataset.afDress = name;
  s.textContent = `@layer af-kit{${text}}`;
  const at = document.querySelector("style[data-af-kit]");
  at ? at.after(s) : document.head.append(s);
}
measure();
