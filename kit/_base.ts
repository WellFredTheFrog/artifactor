import type { Artifactor } from "../runtime/runtime.ts";

/** What every kit shares: default tokens at zero specificity, so a page or a brand always wins. */
export const af = (window as any).artifactor as Artifactor;
const LIGHT = "--bg:#fff;--surface:#f6f6f7;--ink:#17181c;--muted:#5f636d;--line:#dcdee3;--accent:#257de0;--on-accent:#fff;--accent-2:#f47230;--good:#0a7a43;--warn:#8f5b00;--bad:#c2282d;--c1:#257de0;--c2:#f47230;--c3:#00b894;--c4:#f2a600;--c5:#ee7fac;--c6:#008a17;--c7:#6a4ce2;--c8:#ec4647";
const DARK = "--bg:#16181d;--surface:#20232a;--ink:#f1f2f5;--muted:#a3a8b4;--line:#363b45;--accent:#5aa2f2;--on-accent:#0c1420;--accent-2:#e76624;--good:#4fc98a;--warn:#e5ab42;--bad:#ff8486;--c1:#338ced;--c2:#e76624;--c3:#00a888;--c4:#d28e05;--c5:#e24d8b;--c6:#0aac23;--c7:#9887ef;--c8:#eb6263";
if (!document.querySelector("style[data-af-kit]")) {
  const s = document.createElement("style");
  s.dataset.afKit = "";
  s.textContent = `:where(:root){${LIGHT};--font-display:system-ui,sans-serif;--font-body:system-ui,sans-serif;--font-mono:ui-monospace,monospace;--radius:6px}@media(prefers-color-scheme:dark){:where(:root:not([data-theme=light])){${DARK}}}:where(:root[data-theme=dark]){${DARK}}`;
  (document.head ?? document.documentElement).prepend(s);
}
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
export const calm = matchMedia("(prefers-reduced-motion: reduce)");
