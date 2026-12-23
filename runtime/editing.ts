/**
 * Comment pins, the comment picker and in-place text editing: everything the viewer draws on top of a
 * page. It lives in a closed shadow root, so page styles can't reach it and it can't reach theirs.
 */
interface Env { post: (m: any) => void; hear: (ev: string, fn: (m: any) => void) => () => void; mode: "view" | "edit" }
interface Pin { id: string; n: number; anchor: Anchor; active?: boolean; color?: string }
export interface Anchor { path: string; text?: string; quote?: string; x: number; y: number }

const cssPath = (el: Element): string => {
  const parts: string[] = [];
  for (let e: Element | null = el; e && e !== document.body && parts.length < 8; e = e.parentElement) {
    if (e.id && !/\d{3,}/.test(e.id)) { parts.unshift(`#${CSS.escape(e.id)}`); break; }
    const same = e.parentElement ? [...e.parentElement.children].filter((c) => c.tagName === e!.tagName) : [];
    parts.unshift(e.tagName.toLowerCase() + (same.length > 1 ? `:nth-of-type(${same.indexOf(e) + 1})` : ""));
  }
  return parts.join(" > ");
};
const words = (el: Element) => (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
/** Finds the element again after edits: by its path if the words still match, otherwise by its words. */
function locate(a: Anchor): Element | null {
  let el: Element | null = null;
  try { el = document.querySelector(a.path); } catch {}
  if (!a.text || (el && words(el).slice(0, 40) === a.text.slice(0, 40))) return el;
  const tag = a.path.match(/([a-z][\w-]*)[^> ]*$/)?.[1] ?? "*";
  return [...document.querySelectorAll(tag)].find((e) => words(e).slice(0, 40) === a.text!.slice(0, 40)) ?? el;
}

export function editing({ post, hear, mode }: Env) {
  const host = document.createElement("artifactor-layer");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:absolute;left:0;top:0;width:0;height:0;z-index:2147483600;pointer-events:none";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>
:host{all:initial}
.box{position:fixed;border:2px solid #c93a25;border-radius:4px;background:rgba(201,58,37,.08);transition:all .08s;display:none}
.tag{position:absolute;left:-2px;bottom:100%;padding:2px 7px;background:#c93a25;color:#fff;font:600 12px/1.5 system-ui;border-radius:4px 4px 0 0;white-space:nowrap}
button{all:unset;position:absolute;width:26px;height:26px;margin:-26px 0 0 -2px;border-radius:13px 13px 13px 2px;background:var(--c,#c93a25);color:#fff;font:650 12px/26px system-ui;text-align:center;cursor:pointer;pointer-events:auto;box-shadow:0 0 0 2px #fff,0 2px 6px rgba(0,0,0,.25);transition:transform .15s}
button:hover,button.on{transform:scale(1.18)}button.on{box-shadow:0 0 0 3px #2a0e12,0 0 0 5px #fff}</style><div class="box"><span class="tag"></span></div><div class="pins"></div>`;
  const box = root.querySelector<HTMLElement>(".box")!, tagEl = root.querySelector<HTMLElement>(".tag")!, layer = root.querySelector<HTMLElement>(".pins")!;
  const attach = () => document.body && document.body.append(host);
  document.body ? attach() : addEventListener("DOMContentLoaded", attach);

  // Pins.
  let pins: Pin[] = [];
  const draw = () => {
    layer.replaceChildren(...pins.flatMap((p) => {
      const el = locate(p.anchor);
      const r = el?.getBoundingClientRect();
      if (!r || !r.width) { post({ ev: "pin.lost", id: p.id }); return []; }
      const b = document.createElement("button");
      b.textContent = String(p.n);
      b.className = p.active ? "on" : "";
      if (p.color) b.style.setProperty("--c", p.color);
      b.style.left = `${r.left + scrollX + r.width * p.anchor.x}px`;
      b.style.top = `${r.top + scrollY + r.height * p.anchor.y}px`;
      b.onclick = (e) => { e.stopPropagation(); post({ ev: "pin.open", id: p.id }); };
      return [b];
    }));
  };
  hear("pins", (m) => { pins = m.pins; draw(); });
  hear("pin.show", (m) => { const p = pins.find((x) => x.id === m.id); (p && locate(p.anchor))?.scrollIntoView({ block: "center", behavior: "smooth" }); });
  let queued = 0;
  const later = () => { if (pins.length) { cancelAnimationFrame(queued); queued = requestAnimationFrame(draw); } };
  addEventListener("resize", later);
  addEventListener("load", later);
  document.addEventListener("scroll", later, { capture: true, passive: true });
  const seen = new ResizeObserver(later);
  addEventListener("DOMContentLoaded", () => seen.observe(document.body));

  // Picking something to talk about.
  let picking: string | null = null;
  const target = (e: MouseEvent) => { const el = document.elementFromPoint(e.clientX, e.clientY); return el && el !== host && el !== document.documentElement ? el : document.body; };
  const mark = (el: Element | null, label = "") => {
    box.style.display = el ? "block" : "none";
    if (!el) return;
    const r = el.getBoundingClientRect();
    Object.assign(box.style, { left: `${r.left - 2}px`, top: `${r.top - 2}px`, width: `${r.width}px`, height: `${r.height}px` });
    tagEl.textContent = label || el.tagName.toLowerCase();
  };
  const move = (e: MouseEvent) => picking && mark(target(e), picking);
  const swallow = (e: Event) => { if (picking) { e.preventDefault(); e.stopImmediatePropagation(); } };
  const pick = (e: MouseEvent) => {
    if (!picking) return;
    swallow(e);
    const el = target(e), r = el.getBoundingClientRect(), quote = getSelection()?.toString().trim().slice(0, 300);
    const anchor: Anchor = { path: cssPath(el), text: words(el), ...(quote ? { quote } : {}), x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
    post({ ev: "picked", anchor, at: { x: e.clientX, y: e.clientY }, html: el.outerHTML.replace(/ data-af-src="[^"]*"/g, "").slice(0, 1500) });
    stop();
  };
  const stop = () => { picking = null; mark(null); document.documentElement.style.cursor = ""; };
  hear("pick", (m) => { if (m.on === false) return stop(); picking = m.label ?? "Comment"; document.documentElement.style.cursor = "crosshair"; });
  addEventListener("mousemove", move, true);
  addEventListener("click", pick, true);
  for (const e of ["mousedown", "pointerdown", "mouseup", "pointerup"]) addEventListener(e, swallow, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && picking) { stop(); post({ ev: "picked", anchor: null }); } }, true);

  if (mode !== "edit") return;
  // Text editing: only elements whose words sit directly in the source, matched by where they are in it.
  const editable = (e: Event) => (e.target as Element)?.closest?.("[data-af-src]") as HTMLElement | null;
  let live: HTMLElement | null = null, before = "";
  addEventListener("mouseover", (e) => { if (!live && !picking) mark(editable(e), "Double-click to edit"); }, true);
  addEventListener("dblclick", (e) => {
    const el = editable(e);
    if (!el || picking || live) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    live = el; before = el.innerHTML;
    mark(null);
    el.contentEditable = "true";
    el.style.outline = "2px solid #c93a25";
    el.style.outlineOffset = "3px";
    el.focus();
    getSelection()?.selectAllChildren(el);
  }, true);
  const finish = (keepIt: boolean) => {
    if (!live) return;
    const el = live;
    live = null;
    el.removeAttribute("contenteditable");
    el.style.outline = el.style.outlineOffset = "";
    if (!el.getAttribute("style")) el.removeAttribute("style");
    if (!keepIt) { el.innerHTML = before; return; }
    if (el.innerHTML === before) return;
    const [start, end] = el.dataset.afSrc!.split("-").map(Number);
    const copy = el.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("[data-af-src]").forEach((x) => x.removeAttribute("data-af-src"));
    post({ ev: "text", start, end, html: copy.innerHTML });
  };
  addEventListener("keydown", (e) => {
    if (!live) return;
    e.stopImmediatePropagation();
    if (e.key === "Escape") finish(false);
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); finish(true); }
  }, true);
  addEventListener("focusout", (e) => { if (e.target === live) finish(true); }, true);
  addEventListener("paste", (e) => { if (!live) return; e.preventDefault(); document.execCommand("insertText", false, e.clipboardData?.getData("text/plain") ?? ""); }, true);
  addEventListener("click", (e) => { if (live && live.contains(e.target as Node)) e.preventDefault(); }, true);
}
