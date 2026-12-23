import { useEffect, useState } from "react";
import { api, lines, Problem, type Proof } from "./api.ts";
import type { Anchor } from "./host.ts";

/** A conversation in the studio. It lives outside the screens, so moving from "new" to the page keeps it running. */
export interface Line { who: "you" | "it"; text?: string; did?: string; version?: number; images?: number; at: number; bad?: boolean }
export interface Picked { anchor: Anchor; html: string }
export interface Ask { prompt: string; images?: { type: string; data: string }[]; brand?: string; kind?: string; picked?: Picked | null }

export class Session {
  log: Line[] = []; busy = false; saying = ""; thinking = ""; doing = ""; drafting = false; page?: string; proof: Proof | null = null; prefill = "";
  /** The page as written so far, so a frame that opens late can catch up. */
  draft = ""; draftNo = 0;
  private stopper?: AbortController;
  private heard = new Set<() => void>();
  onVersion?: (page: string, n: number) => void;
  constructor(page?: string) { this.page = page; if (page) api<{ log: Line[] }>(`/studio/${page}`).then((r) => { if (!this.log.length) { this.log = r.log; this.tell(); } }, () => {}); }
  hear(f: () => void) { this.heard.add(f); return () => void this.heard.delete(f); }
  tell() { this.heard.forEach((f) => f()); }
  set(p: Partial<Session>) { Object.assign(this, p); this.tell(); }
  stop() { this.stopper?.abort(); }
  private flush() { if (this.saying.trim()) this.log.push({ who: "it", text: this.saying.trim(), at: Date.now() }); this.saying = ""; }
  async send(a: Ask) {
    if (this.busy) return;
    this.log.push({ who: "you", text: a.prompt, images: a.images?.length, at: Date.now() });
    this.set({ busy: true, thinking: "", doing: "", prefill: "" });
    this.stopper = new AbortController();
    let fresh = "";
    try {
      await lines("/studio", { ...a, page: this.page }, (m) => {
        switch (m.t) {
          case "say": this.saying += m.text; break;
          case "think": this.thinking = (this.thinking + m.text).slice(-600); break;
          case "doing": this.flush(); this.doing = m.name; this.thinking = ""; break;
          case "draft": if (m.phase === "start") { this.draft = ""; this.draftNo++; this.drafting = true; } else if (m.phase === "chunk") this.draft += m.text; break;
          case "version": this.flush(); this.log.push({ who: "it", did: "", version: m.n, at: Date.now() }); if (!this.page) { this.page = m.page; fresh = m.page; open.set(m.page, this); } this.drafting = false; this.onVersion?.(m.page, m.n); break;
          case "proof": this.proof = m.proof; this.doing = ""; break;
          case "error": this.flush(); this.log.push({ who: "it", text: m.message, bad: true, at: Date.now() }); break;
          case "done": this.flush(); break;
        }
        this.tell();
      }, this.stopper.signal);
    } catch (e) {
      this.flush();
      if ((e as Error).name !== "AbortError") this.log.push({ who: "it", text: e instanceof Problem ? e.message : "The connection dropped. Anything already published is safe.", bad: true, at: Date.now() });
      else this.log.push({ who: "it", text: "Stopped.", at: Date.now() });
    }
    this.set({ busy: false, doing: "", thinking: "", drafting: false });
    return fresh;
  }
}
const open = new Map<string, Session>();
let blank: Session | null = null;
export const sessionFor = (page: string) => { let s = open.get(page); if (!s) open.set(page, (s = new Session(page))); return s; };
/** The conversation for a page that doesn't exist yet. */
export const newSession = (again = false) => { if (!blank || blank.page || again) blank = new Session(); return blank; };
export function useSession(s: Session | null) { const [, n] = useState(0); useEffect(() => s?.hear(() => n((x) => x + 1)), [s]); return s; }

/** Shrinks a picture to what a model can use, and returns it ready to send. */
export async function readImage(f: File): Promise<{ type: string; data: string; url: string } | null> {
  if (!/^image\/(png|jpeg|gif|webp)$/.test(f.type)) return null;
  const bmp = await createImageBitmap(f).catch(() => null);
  if (!bmp) return null;
  const k = Math.min(1, 1568 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", 0.88);
  return { type: "image/jpeg", data: url.split(",")[1], url };
}
