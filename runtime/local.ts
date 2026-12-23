/** The page database, in memory. Used by exported files (kept in localStorage) and by proofs (thrown away). */
export interface Doc { id: string; data: any; by: string | null; rev: number; at: number; made: number }
export interface Query { collection: string; where?: [string, string, any][]; orderBy?: [string, "asc" | "desc"][]; limit?: number }
export interface Write { op: "add" | "set" | "update" | "remove"; collection: string; id?: string; data?: any; rev?: number }

export const newId = (n = 12) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b & 31]).join("");
const clone = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const at = (d: Doc, f: string) => (f === "id" ? d.id : f === "by" ? d.by : f === "at" ? d.at : f === "made" ? d.made : f.split(".").reduce((o, k) => o?.[k], d.data));
const eq = (a: any, b: any) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const cmp = (a: any, b: any) => (a == null ? (b == null ? 0 : 1) : b == null ? -1 : a < b ? -1 : a > b ? 1 : 0);
const OPS: Record<string, (a: any, b: any) => boolean> = {
  "==": eq, "!=": (a, b) => !eq(a, b), "<": (a, b) => a != null && a < b, "<=": (a, b) => a != null && a <= b, ">": (a, b) => a != null && a > b, ">=": (a, b) => a != null && a >= b,
  in: (a, b) => b.some((x: any) => eq(a, x)), contains: (a, b) => Array.isArray(a) && a.some((x) => eq(x, b)),
};
export function select(docs: Doc[], q: Query): Doc[] {
  let out = docs.filter((d) => (q.where ?? []).every(([f, op, v]) => OPS[op]?.(at(d, f), v)));
  const order = q.orderBy ?? [];
  out.sort((a, b) => { for (const [f, dir] of order) { const x = at(a, f), y = at(b, f); if (x == null || y == null) { if (x != y) return x == null ? 1 : -1; continue; } const c = cmp(x, y); if (c) return dir === "desc" ? -c : c; } return a.made - b.made || cmp(a.id, b.id); });
  return out.slice(0, q.limit ?? 500);
}
export function patch(base: any, change: any) {
  const out = clone(base ?? {});
  for (const [key, v] of Object.entries(change ?? {}) as [string, any][]) {
    if (v === undefined) continue;
    const parts = key.split(".");
    let o = out;
    for (const s of parts.slice(0, -1)) o = o[s] && typeof o[s] === "object" ? o[s] : (o[s] = {});
    const k = parts.at(-1)!;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      if ("$inc" in v) { o[k] = (Number(o[k]) || 0) + Number(v.$inc); continue; }
      if ("$push" in v) { o[k] = [...(Array.isArray(o[k]) ? o[k] : []), v.$push]; continue; }
      if ("$pull" in v) { o[k] = (Array.isArray(o[k]) ? o[k] : []).filter((x: any) => !eq(x, v.$pull)); continue; }
      if ("$unset" in v) { delete o[k]; continue; }
    }
    o[k] = clone(v);
  }
  return out;
}
/** One write against a list of records, the way the server does it. Returns the new list. */
export function applyWrite(docs: Doc[], w: Write, by: string | null): { docs: Doc[]; doc: Doc | null } {
  const i = docs.findIndex((d) => d.id === w.id), cur = docs[i];
  if (w.op === "remove") return { docs: docs.filter((d) => d.id !== w.id), doc: null };
  if (w.op === "update" && !cur) throw Object.assign(new Error("That record no longer exists."), { code: "missing" });
  const now = Date.now();
  const doc: Doc = { id: w.id ?? newId(), data: patch(w.op === "update" ? cur.data : {}, w.data), by: by ?? cur?.by ?? null, rev: (cur?.rev ?? 0) + 1, at: now, made: cur?.made ?? now };
  return { docs: cur ? docs.map((d, j) => (j === i ? doc : d)) : [...docs, doc], doc };
}

type Kept = { rev: number; data: Record<string, Doc[]> };
/**
 * Where a saved copy keeps its records. It uses both of the browser's stores and trusts the newer one: just after a
 * reload, Chromium sometimes shows a file:// page an old localStorage, and saving on top of that would lose records.
 */
class Shelf {
  private rev = 0;
  private db: Promise<IDBDatabase | null>;
  constructor(private key: string) {
    this.db = new Promise((ok) => {
      setTimeout(() => ok(null), 1500);
      try { const o = indexedDB.open("artifactor", 1); o.onupgradeneeded = () => o.result.createObjectStore("saved"); o.onsuccess = () => ok(o.result); o.onerror = () => ok(null); } catch { ok(null); }
    });
  }
  async load(): Promise<Kept["data"] | null> {
    let a: Kept | null = null;
    try { a = JSON.parse(localStorage.getItem(this.key) ?? "null"); } catch {}
    const db = await this.db, b = db && (await new Promise<Kept | null>((ok) => { const g = db.transaction("saved").objectStore("saved").get(this.key); g.onsuccess = () => ok(g.result ?? null); g.onerror = () => ok(null); }));
    const best = (b?.rev ?? 0) > (a?.rev ?? 0) ? b : a;
    this.rev = best?.rev ?? 0;
    return best?.data ?? null;
  }
  async save(data: Kept["data"]) {
    const k: Kept = { rev: ++this.rev, data }, db = await this.db;
    try { localStorage.setItem(this.key, JSON.stringify(k)); } catch {}
    if (db) await new Promise<void>((ok) => { const t = db.transaction("saved", "readwrite"); t.objectStore("saved").put(k, this.key); t.commit?.(); t.oncomplete = t.onerror = t.onabort = () => ok(); });
  }
}

export class LocalDb {
  private store = new Map<string, Doc[]>();
  private loading = new Map<string, Promise<void>>();
  private shelf: Shelf | null;
  private opened: Promise<void> | null;
  constructor(private me: () => string, private load?: (collection: string) => Promise<Doc[]>, saveKey?: string) {
    this.shelf = saveKey ? new Shelf(saveKey) : null;
    // What was changed here before replaces what the file came with.
    this.opened = this.shelf && this.shelf.load().then((d) => { for (const [k, v] of Object.entries(d ?? {})) this.store.set(k, v); });
  }
  seed(all: Record<string, Doc[]>) { for (const [k, v] of Object.entries(all)) if (!this.store.has(k)) this.store.set(k, v); }
  private async ready(c: string): Promise<void> {
    await this.opened;
    if (this.store.has(c)) return;
    if (!this.loading.has(c)) this.loading.set(c, (this.load?.(c) ?? Promise.resolve([])).then((d) => { if (!this.store.has(c)) this.store.set(c, d); }, () => { this.store.set(c, []); }));
    return this.loading.get(c)!;
  }
  async query(q: Query) { await this.ready(q.collection); return clone(select(this.store.get(q.collection)!, q)); }
  async write(writes: Write[]) {
    for (const w of writes) await this.ready(w.collection);
    const next = new Map(this.store), out: (Doc | null)[] = [];
    for (const w of writes) { const r = applyWrite(next.get(w.collection)!, w, this.me()); next.set(w.collection, r.docs); out.push(clone(r.doc)); }
    this.store = next;
    await this.shelf?.save(Object.fromEntries(next));
    return out;
  }
}
