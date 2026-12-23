import { api, lines, type Opened, type Person } from "./api.ts";

/**
 * Runs a page in its frame and speaks for it. The frame sits on another origin and holds no
 * credentials: it asks for things by message, and this decides, using the viewer's own access.
 */
export type Anchor = { path: string; text?: string; quote?: string; x: number; y: number };
export interface HostEvents { version(m: any): void; comments(): void; access(): void; here(p: Person[]): void; problem(say: string): void; loaded(title: string): void; picked(p: { anchor: Anchor | null; at?: { x: number; y: number }; html?: string }): void; pin(id: string): void; lost(id: string): void; text(e: { start: number; end: number; html: string }): void; key(k: string): void; online(on: boolean): void }

const SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-pointer-lock allow-presentation";
const ALLOW = "fullscreen *; clipboard-write *; autoplay *; camera *; microphone *; geolocation *; accelerometer *; gyroscope *; web-share *";

/** What can be asked twice without changing anything. */
const AGAIN = /^(db\.(query|sub|unsub)|room\.(join|leave))$/;

export class PageHost {
  private frame: HTMLIFrameElement | null = null;
  private coming: HTMLIFrameElement | null = null;
  private ws: WebSocket | null = null;
  private tries = 0;
  private queue: string[] = [];
  private seq = 0;
  private waiting = new Map<number, { win: Window | null; i: number; again?: string }>();
  private running = new Map<string, AbortController>();
  private snap = new Map<number, (k: any) => void>();
  private dead = false;
  private keep: any = null;
  private theme = "auto";
  private origin = "";
  info!: Opened;

  constructor(private box: HTMLElement, private on: Partial<HostEvents>) { addEventListener("message", this.hear); }
  destroy() { this.dead = true; removeEventListener("message", this.hear); this.ws?.close(); this.running.forEach((c) => c.abort()); this.box.replaceChildren(); }

  /** Shows a page. When one is already showing, the new one loads behind it and takes over with its state. */
  show(info: Opened, o: { swap?: boolean } = {}) {
    const first = !this.info || this.info.page.id !== info.page.id;
    this.info = info;
    this.origin = new URL(info.url).origin;
    if (first) { this.ws?.close(); this.ws = null; this.connect(); }
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", SANDBOX);
    f.allow = ALLOW;
    f.title = info.page.title;
    f.src = info.url + (location.hash || "");
    this.coming?.remove();
    if (this.frame && o.swap) { f.className = "behind"; this.coming = f; this.box.append(f); }
    else { this.coming = null; this.box.replaceChildren(f); this.frame = f; }
  }
  private async takeOver() {
    const f = this.coming;
    if (!f) return;
    this.coming = null;
    f.className = "";
    const old = this.frame;
    this.frame = f;
    requestAnimationFrame(() => old?.remove());
    this.waiting.forEach((w, k) => w.win === old?.contentWindow && this.waiting.delete(k));
  }
  private snapshot(): Promise<any> { const w = this.frame?.contentWindow; if (!w) return Promise.resolve(null); const n = ++this.seq; return new Promise((done) => { this.snap.set(n, done); this.post(w, { ev: "snapshot", n }); setTimeout(() => { if (this.snap.delete(n)) done(null); }, 400); }); }
  private post(w: Window | null | undefined, m: any) { w?.postMessage({ af: 1, ...m }, this.origin); }
  /** Something for the page on show: a theme, a tweak, pins, a pick. */
  tell(m: any) { this.post(this.frame?.contentWindow, m); }
  setTheme(t: string) { this.theme = t; this.tell({ ev: "theme", theme: t }); }
  setMe(me: any) { this.info.me = me; this.tell({ ev: "me", me }); }
  focus() { this.frame?.contentWindow?.focus(); }

  private hear = async (e: MessageEvent) => {
    const m = e.data;
    if (!m?.af || e.origin !== this.origin) return;
    const next = this.coming && e.source === this.coming.contentWindow, cur = this.frame && e.source === this.frame.contentWindow;
    if (!next && !cur) return;
    const win = e.source as Window;
    if (m.i) return this.op(win, m.i, m.op, m.x ?? {});
    if (m.op === "cancel") return this.running.get(`${m.x?.i}`)?.abort();
    switch (m.ev) {
      case "hello": { const keep = next ? await this.snapshot() : this.keep; this.keep = null; return this.post(win, { ev: "hello", me: this.info.me, theme: this.theme, keep }); }
      case "ready": if (m.title) this.on.loaded?.(m.title); return;
      case "settled": if (next) this.takeOver(); return;
      // A page whose scripts hang still gets its turn.
      case "loaded": if (next) { const f = this.coming; setTimeout(() => this.coming === f && this.takeOver(), 1500); } return;
      case "snapshot": { const f = this.snap.get(m.n); this.snap.delete(m.n); return f?.(m.keep); }
      case "hash": if (cur) history.replaceState(null, "", location.pathname + location.search + m.hash); return;
      case "link": { const u = new URL(m.href); if (/^(https?|mailto|tel):$/.test(u.protocol)) open(u.href, "_blank", "noopener,noreferrer"); return; }
      case "problem": return this.on.problem?.(String(m.say));
      case "picked": return this.on.picked?.(m);
      case "pin.open": return this.on.pin?.(m.id);
      case "pin.lost": return this.on.lost?.(m.id);
      case "text": return this.on.text?.(m);
      case "key": return this.on.key?.(m.key);
    }
  };

  private async op(win: Window, i: number, op: string, x: any) {
    const answer = (m: any) => this.post(win, { i, ...m });
    if (/^(db|room)\./.test(op)) {
      const k = ++this.seq, m = JSON.stringify({ i: k, op, x });
      this.waiting.set(k, { win, i, again: AGAIN.test(op) ? m : undefined });
      return this.send(m);
    }
    const id = this.info.page.id;
    try {
      if (op === "download") { const a = document.createElement("a"); a.href = URL.createObjectURL(x.data); a.download = String(x.name).slice(0, 200); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20_000); return answer({ ok: 1, r: null }); }
      if (op === "files.upload") {
        const r = await fetch(`/api/pages/${id}/uploads?name=${encodeURIComponent(x.name)}`, { method: "POST", headers: { "content-type": x.type || "application/octet-stream" }, body: x.data }), j = await r.json();
        return answer(r.ok ? { ok: 1, r: j } : { ok: 0, code: j.error.code, message: j.error.message });
      }
      if (op === "ai.ask") {
        const stop = new AbortController();
        this.running.set(`${i}`, stop);
        try { await lines(`/pages/${id}/op`, { op, x }, (m) => answer(m), stop.signal); } finally { this.running.delete(`${i}`); }
        return;
      }
      answer(await api(`/pages/${id}/op`, { op, x }));
    } catch (e: any) { if (e.name !== "AbortError") answer({ ok: 0, code: e.code ?? "error", message: e.message }); }
  }

  // ---- The live connection ------------------------------------------------------------------------------
  private connect() {
    if (this.dead) return;
    const id = this.info.page.id, ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/api/pages/${id}/live`);
    this.ws = ws;
    ws.onopen = () => { const again = this.tries > 0; this.tries = 0; this.on.online?.(true); if (again) { this.queue = this.queue.filter((m) => !/"op":"room\.(state|send)"/.test(m)); this.tell({ ev: "online" }); } for (const m of this.queue.splice(0)) ws.send(m); ws.send(JSON.stringify({ op: "room.join", x: { room: "~viewers" } })); };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.i) { const w = this.waiting.get(m.i); this.waiting.delete(m.i); if (w) this.post(w.win, { ...m, i: w.i }); return; }
      if (m.ev === "room.peers" && m.room === "~viewers") { const seen = new Map<string, Person>(); for (const p of m.peers) if (p.user && p.user.id !== this.info.me.id) seen.set(p.user.id, p.user); return this.on.here?.([...seen.values()]); }
      if (m.ev === "version") return this.on.version?.(m);
      if (m.ev === "comments") { this.tell(m); return this.on.comments?.(); }
      if (m.ev === "access") return this.on.access?.();
      this.post(this.frame?.contentWindow, m);
      if (this.coming) this.post(this.coming.contentWindow, m);
    };
    ws.onclose = (e) => {
      if (this.dead || this.ws !== ws || e.code === 4004) return;
      this.tries++;
      // The server ends connections when sharing changes, so each one is checked again. That's not an outage.
      const recheck = e.code === 4010;
      if (!recheck) this.on.online?.(false);
      // Reading twice is harmless, so those are asked again. A write may or may not have landed: the page is told so.
      for (const [k, w] of this.waiting) {
        if (w.again) { if (!this.queue.includes(w.again)) this.queue.push(w.again); continue; }
        this.waiting.delete(k);
        this.post(w.win, { i: w.i, ok: 0, code: "offline", message: "The connection dropped before this was confirmed." });
      }
      // Spread out, so a restart doesn't bring everyone back in the same second.
      setTimeout(() => this.ws === ws && this.connect(), recheck ? Math.random() * 250 : Math.min(15_000, 300 * 2 ** this.tries) * (0.6 + Math.random() * 0.8));
    };
  }
  private send(m: string) { if (this.ws?.readyState === 1) this.ws.send(m); else if (this.queue.length < 500) this.queue.push(m); }
}
