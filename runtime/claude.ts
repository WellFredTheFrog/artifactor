import type { Artifactor } from "./runtime.ts";

/**
 * Lets pages written for Claude's artifacts run here unchanged: the same `window.claude` calls,
 * answered by this service. Only present on pages that use it.
 */
export function installClaude(af: Artifactor) {
  const { call, watchDocs, writeDocs, newId } = af._;
  const OPS: Record<string, string> = { "==": "==", "!=": "!=", "<": "<", "<=": "<=", ">": ">", ">=": ">=", in: "in", "array-contains": "contains" };

  // Paths alternate collection and document: an even number of parts names a document.
  const split = (path: string) => path.replace(/^\/|\/$/g, "").split("/").filter(Boolean);
  const snap = (id: string, d: any, meta: any) => ({ id, exists: !!d, data: () => (d ? structuredClone(d.data) : undefined), get: (f: string) => f.split(".").reduce((o: any, k) => o?.[k], d?.data), metadata: meta });
  const strip = (v: any) => JSON.parse(JSON.stringify(v ?? {}));

  function doc(path: string): any {
    const p = split(path);
    if (p.length % 2) throw new Error(`"${path}" is a collection. A document path has an even number of parts.`);
    const collection = p.slice(0, -1).join("/"), id = p.at(-1)!;
    const q = { collection, where: [["id", "==", id]] as any, limit: 1 };
    return {
      id, path: p.join("/"),
      collection: (name: string) => col(`${path}/${name}`),
      async get() { const [d] = await call("db.query", q); return snap(id, d, { fromCache: false, hasPendingWrites: false }); },
      async set(data: any, o?: { merge?: boolean }) {
        if (o?.merge) { const cur = await call("db.query", q); if (cur[0]) return void (await writeDocs([{ op: "update", collection, id, data: strip(data) }])); }
        await writeDocs([{ op: "set", collection, id, data: strip(data) }]);
      },
      async update(data: any) { await writeDocs([{ op: "update", collection, id, data: strip(data) }]); },
      async delete() { await writeDocs([{ op: "remove", collection, id }]); },
      /** Takes the document only if nobody has it. */
      async acquire(data: any) { try { await writeDocs([{ op: "set", collection, id, data: strip(data), rev: 0 }]); return true; } catch (e: any) { if (e.code === "stale") return false; throw e; } },
      onSnapshot(next: any, error?: any) { const n = typeof next === "function" ? next : next.next; return watchDocs(q, (d, pending) => n(snap(id, d[0], { fromCache: false, hasPendingWrites: pending })), error ?? next.error); },
    };
  }
  function query(collection: string, q: any): any {
    const add = (x: any) => query(collection, { ...q, ...x });
    const after = q.after as ((d: any) => boolean)[];
    const real = { collection, where: q.where, orderBy: q.orderBy, limit: after.length ? 2000 : q.limit };
    const trim = (d: any[]) => (after.length ? d.filter((x) => after.every((f) => f(x))).slice(0, q.limit ?? 2000) : d);
    const wrap = (list: any[], pending: boolean, old: Map<string, any>) => {
      const docs = trim(list).map((d) => ({ d, s: snap(d.id, d, { fromCache: false, hasPendingWrites: pending }) }));
      const changes = [...docs.flatMap(({ d, s }, i) => { const o = old.get(d.id); return !o ? [{ type: "added", doc: s, oldIndex: -1, newIndex: i }] : JSON.stringify(o.data) !== JSON.stringify(d.data) ? [{ type: "modified", doc: s, oldIndex: o.i, newIndex: i }] : []; }),
        ...[...old].filter(([id]) => !docs.some((x) => x.d.id === id)).map(([id, o]) => ({ type: "removed", doc: snap(id, o, {}), oldIndex: o.i, newIndex: -1 }))];
      old.clear();
      docs.forEach(({ d }, i) => old.set(d.id, { ...d, i }));
      const out = docs.map((x) => x.s);
      return { docs: out, size: out.length, empty: !out.length, forEach: (f: any) => out.forEach(f), docChanges: () => changes, metadata: { fromCache: false, hasPendingWrites: pending } };
    };
    return {
      where(f: string, op: string, v: any) {
        if (op === "not-in") return add({ after: [...after, (d: any) => !v.some((x: any) => JSON.stringify(x) === JSON.stringify(d.data[f] ?? null))] });
        if (op === "array-contains-any") return add({ after: [...after, (d: any) => (d.data[f] ?? []).some((x: any) => v.includes(x))] });
        if (!OPS[op]) throw new Error(`Unknown operator "${op}".`);
        return add({ where: [...q.where, [f, OPS[op], v]] });
      },
      orderBy: (f: string, dir = "asc") => add({ orderBy: [...q.orderBy, [f, dir]] }),
      limit: (n: number) => add({ limit: n }),
      async get() { return wrap(await call("db.query", real), false, new Map()); },
      onSnapshot(next: any, error?: any) { const old = new Map(), n = typeof next === "function" ? next : next.next; return watchDocs(real, (d, pending) => n(wrap(d, pending, old)), error ?? next.error); },
    };
  }
  function col(path: string): any {
    const p = split(path);
    if (p.length % 2 === 0) throw new Error(`"${path}" is a document. A collection path has an odd number of parts.`);
    const name = p.join("/");
    return { id: p.at(-1), path: name, doc: (id?: string) => doc(`${name}/${id ?? newId()}`), async add(data: any) { const id = newId(); await writeDocs([{ op: "add", collection: name, id, data: strip(data) }]); return doc(`${name}/${id}`); }, ...query(name, { where: [], orderBy: [], after: [] }) };
  }

  const peer = (p: any) => ({ id: p.id, peer: p.id, by: p.user?.id ?? null, isMe: p.user?.id === af.me.id, sameTab: p.me, kind: "user", guest: !!p.user?.guest, name: p.user?.name, color: p.user?.color, state: p.state, presence: p.state });
  function room(name: string): any {
    const r = af.room(name);
    let last: any[] = [];
    return {
      name, emit: (t: string, d: any) => r.send(t, d), send: (t: string, d: any) => r.send(t, d),
      on: (t: string, fn: any) => r.on(t, (d, from) => fn(d, peer(from))),
      presence: (s: any) => r.set(s), get peers() { return r.peers.map(peer); }, get connected() { return !!r.self; },
      onPeers: (fn: any) => r.onPeers((ps) => {
        const now = ps.map(peer), was = new Map(last.map((p) => [p.id, p]));
        const x = { peers: now, joined: now.filter((p) => !was.has(p.id)), left: last.filter((p) => !now.some((n) => n.id === p.id)), updated: now.filter((p) => was.has(p.id) && JSON.stringify(was.get(p.id).state) !== JSON.stringify(p.state)) };
        last = now; fn(x);
      }),
      onConnection: (fn: any) => { r.joined.then(() => fn(true)); return af._.hear("online", () => fn(true)); },
      join: (n: string) => { const x = room(`~${n}`); return Object.assign(x, { leave: () => af.room(`~${n}`).leave() }); },
    };
  }

  const sample = async (input: any, o: any = {}) => {
    const messages = typeof input === "string" ? input : Array.isArray(input) ? input : (input.messages ?? input.prompt);
    const r = await call("ai.ask", { prompt: messages, system: o.system ?? input.system, schema: o.schema }, { onText: o.onText ?? o.onDelta, signal: o.signal });
    return { text: r.text, truncated: !!r.truncated, value: r.value };
  };
  const uploads = { upload: async (f: any, o: any = {}) => af.files.upload(f, o.name ?? f.name), list: af.files.list, delete: af.files.remove, remove: af.files.remove, url: (id: string) => `/_blob/${id}` };
  const self = { get canEdit() { return af.me.can.edit; }, publish: (x: any, note?: string) => af.publish(typeof x === "string" ? x : x.html ?? x.content, note), get version() { return Number(document.querySelector<HTMLScriptElement>("script[data-v]")?.dataset.v ?? 1); } };
  const table: Record<string, () => object> = {
    db: () => ({ doc, collection: col, serverTimestamp: () => Date.now(), increment: (n: number) => ({ $inc: n }), arrayUnion: (v: any) => ({ $push: v }), arrayRemove: (v: any) => ({ $pull: v }), deleteField: () => ({ $unset: true }) }),
    room: () => room("lobby"),
    user: () => ({
      get id() { return af.me.id; }, get name() { return af.me.name; }, get email() { return null; }, get avatarUrl() { return null; }, get isGuest() { return af.me.guest; }, get isOwner() { return af.me.can.own; }, get canEdit() { return af.me.can.edit; },
      can: (what: string) => (af.me.can as any)[what] ?? (what === "comment" || what === "write" ? af.me.can.write : af.me.can.edit),
      me: async () => { await af.ready; return { id: af.me.id, name: af.me.name, avatarUrl: null, email: null, isOwner: af.me.can.own, canEdit: af.me.can.edit }; },
      profiles: async (ids: string[]) => Object.fromEntries(Object.entries(await af.people(ids).catch(() => ({}))).map(([k, v]: any) => [k, { ...v, avatarUrl: null, email: null }])), search: async () => [],
    }),
    sample: () => Object.assign(sample, { json: async (i: any, o: any) => (await sample(i, { ...o, schema: o?.schema ?? { type: "object", additionalProperties: true } })).value, limits: async () => ({ remaining: null }) }),
    assets: () => uploads, files: () => uploads,
    downloads: () => ({ save: (name: string, data: any, type?: string) => af.download(name, data, type), download: (name: string, data: any, type?: string) => af.download(name, data, type) }),
    artifact: () => self, self: () => self,
    comments: () => ({ list: () => call("comments.list"), onChange: (fn: any) => af._.hear("comments", fn) }),
  };
  const claude = {
    use(name: string) { const t = table[name]; if (!t) return Promise.reject(new Error(`"${name}" isn't available on this service.`)); const v = t(); return typeof v === "function" ? Object.assign(Promise.resolve(v), {}) : readyThen(v); },
    complete: async (p: any) => (await sample(p)).text,
    hot: { data: {} as any, dispose(fn: (d: any) => void) { af.keep(() => { const d = {}; fn(d); return d; }, (d) => Object.assign(claude.hot.data, d)); }, accept() {}, get: () => claude.hot.data },
  };
  // Waits until we know who's looking, but can also be used straight away.
  const readyThen = (v: object) => { const p = af.ready.then(() => v); for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(v))) if (!(k in Promise.prototype)) Object.defineProperty(p, k, { ...d, configurable: true }); return p; };
  Object.defineProperty(window, "claude", { value: claude, configurable: true });
}
