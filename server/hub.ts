import { LIMITS } from "./config.ts";
import type { Manifest } from "./page.ts";
import type { Role } from "./access.ts";
import { newId, Oops } from "./util.ts";

/**
 * One page's live side: its small database, who is here now, and messages between them.
 * It needs only synchronous SQLite and a list of sockets, so the same class runs inside a
 * Cloudflare Durable Object (which sleeps while sockets stay open) and inside one Node process.
 */
export interface Sock { send(text: string): void; close(code: number, reason?: string): void; state: Attached | null }
export interface HubIo { sql(query: string, ...params: unknown[]): Record<string, any>[]; atomically<T>(fn: () => T): T; sockets(): Sock[] }

export interface Person { id: string; name: string; guest: boolean; color: string }
/** `until` is when a link they came in by stops working. */
export interface Who { id: string; role: Role; person?: Person; until?: number }
/** All a socket needs to be remembered through a sleep. */
export interface Attached { id: string; who: Who; rooms: Record<string, unknown>; subs: Record<string, Query> }

export type DbRules = NonNullable<Manifest["db"]>;
export interface Query { collection: string; where?: [string, string, unknown][]; orderBy?: [string, "asc" | "desc"][]; limit?: number }
export interface Write { op: "add" | "set" | "update" | "remove"; collection: string; id?: string; data?: Record<string, unknown>; rev?: number }
export interface Doc { id: string; data: any; by: string | null; rev: number; at: number; made: number }
type Reply<T> = { ok: true; value: T } | { ok: false; status: number; code: string; message: string; extra?: Record<string, unknown> };

const RANK = { none: 0, viewer: 1, commenter: 2, contributor: 3, editor: 4, owner: 5 } as Record<string, number>;
const NAME = /^\w[\w\-./:@~+]{0,199}$/;
const CMP: Record<string, string> = { "==": "is", "!=": "is not", "<": "<", "<=": "<=", ">": ">", ">=": ">=" };
/** data/users/<id>/… belongs to that person alone, whatever the rules say. */
const privateTo = (collection: string) => collection.match(/^data\/users\/([^/]+)/)?.[1];

export class PageHub {
  private rules: DbRules | null = null;
  private budget = new Map<string, { n: number; at: number }>();
  constructor(private io: HubIo) {
    io.sql("create table if not exists docs (collection text not null, id text not null, data text not null, by_user text, rev integer not null, made integer not null, changed integer not null, primary key (collection, id)) without rowid");
    io.sql("create table if not exists meta (k text primary key, v text not null)");
  }

  // ---- Called by the service --------------------------------------------------------------------

  /** The rules of the version people are served. Kept here so a woken hub knows them. */
  configure(rules: DbRules) {
    const v = JSON.stringify(rules);
    this.rules = rules;
    if (this.io.sql("select v from meta where k = 'rules'")[0]?.v !== v) this.io.sql("insert into meta values ('rules', ?) on conflict (k) do update set v = excluded.v", v);
  }
  query(who: Who, input: Query): Reply<Doc[]> { return reply(() => this.read(who, input)); }
  write(who: Who, writes: Write[]): Reply<(Doc | null)[]> { return reply(() => this.apply(who, writes)); }
  collections() {
    return this.io.sql("select collection, count(*) n, sum(length(data)) bytes from docs where collection not like 'data/users/%' group by 1 order by 1") as { collection: string; n: number; bytes: number }[];
  }
  /** Something about the page changed. "access" also ends every connection, so each one is checked again. */
  notify(ev: string, data: Record<string, unknown> = {}) {
    for (const s of this.io.sockets()) {
      push(s, { ev, ...data });
      if (ev === "access") s.close(4010, "access changed");
    }
  }
  here(): Person[] {
    const seen = new Map<string, Person>();
    for (const s of this.io.sockets()) if (s.state?.who.person) seen.set(s.state.who.id, s.state.who.person);
    return [...seen.values()];
  }
  wipe() {
    this.io.sql("delete from docs");
    for (const s of this.io.sockets()) s.close(4004, "deleted");
  }

  // ---- Sockets ----------------------------------------------------------------------------------

  open(sock: Sock, who: Who) { sock.state = { id: newId(10), who, rooms: {}, subs: {} }; }
  /** A connection opened through a link that has since run out is ended, not served. */
  private over(sock: Sock) { const u = sock.state?.who.until; if (!u || u > Date.now()) return false; sock.close(4010, "access changed"); return true; }
  close(sock: Sock) {
    const st = sock.state;
    if (!st) return;
    sock.state = null;
    for (const room of Object.keys(st.rooms)) this.peers(room);
  }
  message(sock: Sock, text: string) {
    const st = sock.state;
    if (!st || text.length > 1_200_000) return;
    if (this.over(sock)) return;
    let m: any;
    try { m = JSON.parse(text); } catch { return; }
    const r = reply(() => this.handle(sock, st, m.op, m.x ?? {}));
    push(sock, r.ok ? { i: m.i, ok: 1, r: r.value ?? null } : { i: m.i, ok: 0, code: r.code, message: r.message, extra: r.extra });
  }

  private handle(sock: Sock, st: Attached, op: string, x: any): unknown {
    switch (op) {
      case "db.query": return this.read(st.who, x);
      case "db.write": return this.apply(st.who, x.writes);
      case "db.sub": {
        const docs = this.read(st.who, x.query);
        if (Object.keys(st.subs).length >= 60) throw new Oops(429, "too_many", "This page has too many live queries open.");
        sock.state = { ...st, subs: { ...st.subs, [x.sub]: x.query } };
        return docs;
      }
      case "db.unsub": { const { [x.sub]: _, ...subs } = st.subs; sock.state = { ...st, subs }; return; }
      case "room.join": {
        const room = String(x.room);
        if (!/^[\w~\-:.]{1,80}$/.test(room)) throw new Oops(400, "bad_name", "A room name is up to 80 letters, numbers and dashes.");
        if (Object.keys(st.rooms).length >= 16) throw new Oops(429, "too_many", "This page has joined too many rooms.");
        sock.state = { ...st, rooms: { ...st.rooms, [room]: st.rooms[room] ?? null } };
        this.peers(room);
        return { self: st.id, peers: this.list(room) };
      }
      case "room.state": {
        if (!(x.room in st.rooms)) throw new Oops(400, "not_joined", "Join the room first.");
        this.spend(`r:${st.id}`, 3600, 240);
        if (JSON.stringify(x.state ?? null).length > 4096) throw new Oops(413, "too_big", "What you show about yourself in a room can be up to 4 KB.");
        sock.state = { ...st, rooms: { ...st.rooms, [x.room]: x.state ?? null } };
        return this.peers(x.room);
      }
      case "room.send": {
        if (!(x.room in st.rooms)) throw new Oops(400, "not_joined", "Join the room first.");
        this.spend(`r:${st.id}`, 3600, 240);
        if (JSON.stringify(x.data ?? null).length > 6000) throw new Oops(413, "too_big", "Room messages can be up to 6 KB. Keep anything larger in the database.");
        for (const s of this.io.sockets()) if (s.state && x.room in s.state.rooms) push(s, { ev: "room.event", room: x.room, topic: String(x.topic), data: x.data, from: { id: st.id, user: st.who.person }, self: s.state.id === st.id });
        return;
      }
      case "room.leave": {
        const { [x.room]: _, ...rooms } = st.rooms;
        sock.state = { ...st, rooms };
        return this.peers(x.room);
      }
      default: throw new Oops(400, "unknown_op", `Unknown operation "${op}".`);
    }
  }

  private list(room: string) {
    return this.io.sockets().flatMap((s) => (s.state && room in s.state.rooms ? [{ id: s.state.id, user: s.state.who.person, state: s.state.rooms[room] }] : []));
  }
  private pending = new Set<string>();
  /** Presence always goes out as the whole picture, at most every 50 ms per room, so nothing can drift. */
  private peers(room: string) {
    if (this.pending.has(room)) return;
    this.pending.add(room);
    setTimeout(() => {
      this.pending.delete(room);
      const peers = this.list(room);
      for (const s of this.io.sockets()) if (s.state && room in s.state.rooms) push(s, { ev: "room.peers", room, peers });
    }, 50);
  }
  private spend(key: string, perMinute: number, burst: number) {
    const now = Date.now(), b = this.budget.get(key) ?? { n: burst, at: now };
    b.n = Math.min(burst, b.n + ((now - b.at) / 60000) * perMinute);
    b.at = now;
    if (b.n < 1) throw new Oops(429, "rate_limited", "Too many changes at once. Wait a moment.");
    b.n--;
    this.budget.set(key, b);
    if (this.budget.size > 5000) this.budget.clear();
  }

  // ---- Database ---------------------------------------------------------------------------------

  private rule(collection: string) {
    this.rules ??= JSON.parse(this.io.sql("select v from meta where k = 'rules'")[0]?.v ?? "{}");
    const r = this.rules![collection] ?? this.rules!["*"] ?? {};
    return { read: r.read ?? "viewer", write: r.write ?? "contributor", perPerson: r.perPerson ?? false };
  }

  private read(who: Who, input: Query): Doc[] {
    if (!NAME.test(input.collection ?? "")) throw new Oops(400, "bad_name", "A collection name uses letters, numbers, - _ . and /.");
    const owner = privateTo(input.collection);
    if (owner && owner !== who.id) throw new Oops(403, "private", "Those records belong to someone else.");
    const rule = this.rule(input.collection);
    const params: unknown[] = [input.collection];
    let sql = "select * from docs where collection = ?";
    // "own" mirrors writing: each person sees what they added, and whoever runs the page sees it all. "author" is nobody else, ever.
    if (rule.read === "author" || (rule.read === "own" && RANK[who.role] < RANK.editor)) { sql += " and by_user = ?"; params.push(who.id); }
    else if (RANK[who.role] < RANK[rule.read]) throw new Oops(403, "not_allowed", `Only people with ${rule.read} access can read "${input.collection}".`);
    const col = (field: string) => {
      if (field === "id") return "id";
      if (field === "by") return "by_user";
      if (field === "at") return "changed";
      if (field === "made") return "made";
      params.push(jsonPath(field));
      return "json_extract(data, ?)";
    };
    for (const [field, op, value] of (input.where ?? []).slice(0, 10)) {
      if (op === "contains") { params.push(jsonPath(field), scalar(value)); sql += " and exists (select 1 from json_each(docs.data, ?) where value is ?)"; }
      else if (op === "in") { sql += ` and ${col(field)} in (select value from json_each(?))`; params.push(JSON.stringify(value)); }
      else if (CMP[op]) { sql += ` and ${col(field)} ${CMP[op]} ?`; params.push(scalar(value)); }
      else throw new Oops(400, "bad_query", `"${op}" isn't an operator. Use == != < <= > >= in contains.`);
    }
    const order = (input.orderBy ?? []).slice(0, 4).map(([f, dir]) => `${col(f)} ${dir === "desc" ? "desc" : "asc"} nulls last`);
    sql += ` order by ${[...order, "made", "id"].join(", ")} limit ${Math.min(Math.max(1, Number(input.limit) || 500), 2000)}`;
    return this.io.sql(sql, ...params).map(toDoc);
  }

  private apply(who: Who, writes: Write[]): (Doc | null)[] {
    if (!Array.isArray(writes) || !writes.length || writes.length > 500) throw new Oops(400, "bad_write", "Send between 1 and 500 writes at a time.");
    this.spend(`w:${who.id}`, 900, 300);
    const out = this.io.atomically(() => {
      const docs = writes.map((w) => this.applyOne(who, w));
      if (writes.some((w) => w.op !== "remove")) {
        const { total } = this.io.sql("select coalesce(sum(length(data)), 0) total from docs")[0];
        if (total > LIMITS.dataBytesPerPage) throw new Oops(413, "full", "This page's database is full. Remove some records, or keep large files as uploads.");
      }
      return docs;
    });
    for (const c of new Set(writes.map((w) => w.collection))) this.changed(c);
    return out;
  }

  private applyOne(who: Who, w: Write): Doc | null {
    if (!NAME.test(w.collection ?? "")) throw new Oops(400, "bad_name", "A collection name uses letters, numbers, - _ . and /.");
    const rule = this.rule(w.collection), owner = privateTo(w.collection);
    if (owner && owner !== who.id) throw new Oops(403, "private", "Those records belong to someone else.");
    const mineOnly = rule.write === "own" || rule.write === "author" || !!owner;
    const level = mineOnly ? "contributor" : rule.write;
    if (RANK[who.role] < RANK[level]) throw new Oops(403, "not_writer", `Only people with ${level} access can change "${w.collection}".`);
    const id = rule.perPerson && !w.id ? who.id : (w.id ?? newId(12));
    if (!/^[^\s/][^/]{0,199}$/.test(id)) throw new Oops(400, "bad_id", "A record id is up to 200 characters without a slash.");
    if (rule.perPerson && id !== who.id && RANK[who.role] < RANK.editor) throw new Oops(403, "one_each", `"${w.collection}" keeps one record per person, and that one isn't yours.`);
    const cur = this.io.sql("select * from docs where collection = ? and id = ?", w.collection, id)[0];
    if (cur && cur.by_user !== who.id) {
      if (rule.write === "author") throw new Oops(403, "not_yours", "Only the person who added that can change it.");
      if (rule.write === "own" && RANK[who.role] < RANK.editor) throw new Oops(403, "not_yours", "You can only change what you added.");
    }
    if (w.rev !== undefined && w.rev !== (cur?.rev ?? 0)) throw new Oops(409, "stale", "Someone changed that record first.", { doc: cur ? toDoc(cur) : null });
    if (w.op === "remove") { this.io.sql("delete from docs where collection = ? and id = ?", w.collection, id); return null; }
    if (!w.data || typeof w.data !== "object" || Array.isArray(w.data)) throw new Oops(400, "bad_data", "A record is an object.");
    if (w.op === "update" && !cur) throw new Oops(404, "missing", "That record no longer exists.");
    const data = JSON.stringify(patch(w.op === "update" ? JSON.parse(cur!.data) : {}, w.data));
    if (data.length > LIMITS.docBytes) throw new Oops(413, "too_big", `A record can be up to ${LIMITS.docBytes / 1024} KB. Upload files instead of storing them in records.`);
    const now = Date.now();
    return toDoc(this.io.sql(
      "insert into docs values (?, ?, ?, ?, 1, ?, ?) on conflict (collection, id) do update set data = excluded.data, rev = docs.rev + 1, changed = excluded.changed returning *",
      w.collection, id, data, who.id, now, now,
    )[0]);
  }

  private stale = new Set<string>();
  private changed(collection: string) {
    if (this.stale.has(collection)) return;
    this.stale.add(collection);
    setTimeout(() => {
      this.stale.delete(collection);
      const rule = this.rule(collection);
      const perReader = rule.read === "own" || rule.read === "author" || !!privateTo(collection);
      const shared = new Map<string, Doc[] | null>(); // people who see the same rows share one read
      for (const s of this.io.sockets()) if (!this.over(s)) for (const [sub, query] of Object.entries(s.state?.subs ?? {})) {
        if (query.collection !== collection) continue;
        const key = `${perReader ? s.state!.who.id : s.state!.who.role}|${JSON.stringify(query)}`;
        if (!shared.has(key)) try { shared.set(key, this.read(s.state!.who, query)); } catch { shared.set(key, null); }
        const docs = shared.get(key);
        if (docs) push(s, { ev: "db", sub, docs });
      }
    }, 15);
  }
}

const push = (s: Sock, m: unknown) => { try { s.send(JSON.stringify(m)); } catch {} };
function reply<T>(fn: () => T): Reply<T> {
  try { return { ok: true, value: fn() }; }
  catch (e) {
    if (e instanceof Oops) return { ok: false, status: e.status, code: e.code, message: e.message, extra: e.extra };
    console.error("hub:", e);
    return { ok: false, status: 500, code: "error", message: "Something went wrong." };
  }
}
export function unwrap<T>(r: Reply<T>): T {
  if (r.ok) return r.value;
  throw new Oops(r.status as 400, r.code, r.message, r.extra);
}
const toDoc = (r: any): Doc => ({ id: r.id, data: JSON.parse(r.data), by: r.by_user, rev: r.rev, at: r.changed, made: r.made });
const scalar = (v: unknown) => (typeof v === "boolean" ? Number(v) : v === undefined ? null : typeof v === "object" && v !== null ? JSON.stringify(v) : v);
const jsonPath = (field: string) => "$" + field.split(".").map((p) => (/^\d+$/.test(p) ? `[${p}]` : `."${p.replace(/"/g, "")}"`)).join("");

/** Patches fields, dotted paths included. {$inc: n}, {$push: v}, {$pull: v} and {$unset: true} apply atomically. */
function patch(base: any, change: Record<string, unknown>) {
  for (const [key, v] of Object.entries(change)) {
    const parts = key.split(".");
    if (v === undefined || parts.some((s) => s === "__proto__" || s === "constructor" || s === "prototype")) continue;
    let o = base;
    for (const s of parts.slice(0, -1)) o = o[s] && typeof o[s] === "object" ? o[s] : (o[s] = {});
    const k = parts.at(-1)!, cmd = v as any;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      if ("$inc" in cmd) { o[k] = (Number(o[k]) || 0) + Number(cmd.$inc); continue; }
      if ("$push" in cmd) { o[k] = [...(Array.isArray(o[k]) ? o[k] : []), cmd.$push]; continue; }
      if ("$pull" in cmd) { const x = JSON.stringify(cmd.$pull); o[k] = (Array.isArray(o[k]) ? o[k] : []).filter((y: unknown) => JSON.stringify(y) !== x); continue; }
      if ("$unset" in cmd) { delete o[k]; continue; }
    }
    o[k] = v;
  }
  return base;
}
