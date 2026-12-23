import { diff3Merge } from "node-diff3";
import { APP_URL, LIMITS } from "./config.ts";
import { need, tell, versionFor, type Page } from "./access.ts";
import type { User } from "./auth.ts";
import { getBlob, hold, putBlob } from "./blobs.ts";
import { batch, hub, J, one, q } from "./platform.ts";
import { readPage, type Manifest } from "./page.ts";
import { cleanPath, isText, newId, notFound, Oops, serial, typeOf } from "./util.ts";

export interface FileEntry { hash: string; size: number; type: string }
export type Files = Record<string, FileEntry>;
export interface Version { page_id: string; n: number; author_id: string | null; via: string; note: string; files: Files; manifest: Manifest; proof: any; made: number }

export const pageUrl = (p: { id: string; slug?: string | null }) => `${APP_URL}/a/${p.slug ?? p.id}`;
export const KINDS = ["page", "dashboard", "deck", "doc", "sheet", "board", "design", "app", "game", "explainer", "poster", "site"] as const;
/** What people and agents call these kinds. Asking for "slides" should just work. */
const ALSO: Record<string, (typeof KINDS)[number]> = {
  slides: "deck", slide: "deck", slideshow: "deck", presentation: "deck", pitch: "deck", "pitch-deck": "deck", keynote: "deck",
  document: "doc", report: "doc", memo: "doc", proposal: "doc", article: "doc", essay: "doc", letter: "doc", spec: "doc", brief: "doc", postmortem: "doc", notes: "doc", guide: "doc", policy: "doc",
  spreadsheet: "sheet", table: "sheet", budget: "sheet", whiteboard: "board", diagram: "board", flowchart: "board", retro: "board", mindmap: "board",
  canvas: "design", mockup: "design", mockups: "design", wireframe: "design", wireframes: "design", prototype: "design", screens: "design", ui: "design", storyboard: "design", compare: "design",
  tool: "app", application: "app", form: "app", calculator: "app", poll: "app", tracker: "app", quiz: "app", survey: "app", rsvp: "app",
  report_dashboard: "dashboard", metrics: "dashboard", analytics: "dashboard", website: "site", homepage: "site", landing: "page", "landing-page": "page", webpage: "page", invitation: "page", invite: "page", menu: "page",
  chart: "page", graph: "page", plan: "page", roadmap: "page", timeline: "page", schedule: "page", notice: "page", summary: "page", programme: "page", infographic: "page", flyer: "poster", card: "poster", cover: "poster", banner: "poster", tutorial: "explainer", lesson: "explainer", interactive: "explainer", simulation: "explainer", visualization: "explainer", visualisation: "explainer", arcade: "game", puzzle: "game",
};
export const asKind = (s: unknown): (typeof KINDS)[number] | undefined => {
  const k = String(s ?? "").trim().toLowerCase().replace(/\s+/g, "-"), one = (w: string) => ((KINDS as readonly string[]).includes(w) ? (w as (typeof KINDS)[number]) : Object.hasOwn(ALSO, w) ? ALSO[w] : undefined);
  if (one(k)) return one(k);
  // "One-page report", "support dashboard", "launch page": the last word that means something says what it is.
  if (/^(one|single|1)-?page/.test(k)) return "page";
  return k.split(/[^a-z]+/).reverse().map(one).find(Boolean);
};

const parsed = (v: any): Version => ({ ...v, files: JSON.parse(v.files), manifest: JSON.parse(v.manifest), proof: v.proof ? JSON.parse(v.proof) : null });
export async function getVersion(id: string, n: number): Promise<Version> {
  const v = await one("select * from versions where page_id = ? and n = ?", [id, n]);
  if (!v) throw notFound(`Version ${n}`);
  return parsed(v);
}
export async function readText(files: Files, path: string): Promise<string> {
  const f = files[path];
  if (!f) throw notFound(`The file "${path}"`);
  if (!isText(f.type)) throw new Oops(400, "not_text", `"${path}" is ${f.type}, not text.`);
  return (await getBlob(f.hash))!.toString("utf8");
}
const fresh = async (id: string) => (await one<Page>("select * from pages where id = ?", [id]))!;

/** Gives the page's hub the rules of the version people are served, then tells open windows. */
export async function goLive(p: Page, data: Record<string, unknown> = {}) {
  const v = await getVersion(p.id, versionFor(p, "viewer"));
  await hub(p.id).configure(v.manifest.db ?? {});
  await tell(p.id, "version", { live: p.live, pinned: p.pinned, ...data });
}

export interface PublishInput {
  id?: string; title?: string; about?: string; kind?: string; folder?: string | null;
  /** Path to content. null removes a file. */
  files?: Record<string, string | Uint8Array | null>;
  /** Exact replacements, applied to the live version. */
  edits?: { path?: string; find: string; replace: string; all?: boolean }[];
  /** The version this work started from. With it, newer changes by others are merged instead of lost. */
  base?: number;
  replaceAll?: boolean;
  note?: string; brand?: string | null; direction?: string; via: string;
  /** Lasts until then unless someone claims it. */
}
export interface PublishResult { page: Page; version: Version; created: boolean; merged?: string; unchanged?: boolean; /** Its brand changed. */ redressed?: boolean }

export async function publish(user: User, input: PublishInput): Promise<PublishResult> {
  if (input.id) {
    const { page } = await need(input.id, user, "editor");
    if (page.deleted) throw new Oops(410, "deleted", "That page is in the trash. Restore it first.");
    return serial(`pub:${page.id}`, async () => {
      // With more than one server, two versions can race for the same number. The loser starts over from the new one.
      for (let tries = 0; ; tries++) try { return await republish(user, page.id, input); } catch (e) { if (tries > 3 || !/unique|constraint/i.test(String((e as Error).message))) throw e; }
    });
  }
  if (user.guest) {
    const { n } = (await one<{ n: number }>("select count(*) n from pages where owner_id = ? and deleted is null", [user.id]))!;
    if (n >= LIMITS.guestPages) throw new Oops(402, "guest_limit", `A guest workspace holds ${LIMITS.guestPages} pages. Sign in with an email to keep going; everything here comes with you.`);
  }
  const files = await store({}, input.files ?? {});
  const info = await inspect(files);
  const id = newId(), now = Date.now();
  await hold(id, Object.values(files).map((f) => f.hash));
  const title = (input.title?.trim() || info.title || "Untitled").slice(0, 200);
  const brand = input.brand === null ? null : await resolveBrand(user, input.brand);
  await batch([
    [`insert into pages (id, owner_id, title, kind, about, brand_id, direction, folder, made, changed, ends) values (?,?,?,?,?,?,?,?,?,?,${ENDS})`, [id, user.id, title, kindOf(input.kind, info.kits), (input.about ?? info.description ?? "").slice(0, 600), brand, input.direction ?? info.look ?? null, input.folder?.slice(0, 60) ?? null, now, now, user.id]],
    ["insert into versions (page_id, n, author_id, via, note, files, manifest, made) values (?,1,?,?,?,?,?,?)", [id, user.id, input.via, (input.note ?? "First version").slice(0, 300), J(files), J(info.manifest), now]],
  ]);
  if (info.manifest.db) await hub(id).configure(info.manifest.db);
  return { page: await fresh(id), version: await getVersion(id, 1), created: true };
}

async function republish(user: User, id: string, input: PublishInput): Promise<PublishResult> {
  const p = await fresh(id);
  const live = await getVersion(id, p.live);
  let files: Files = input.replaceAll ? {} : { ...live.files };
  let merged: string | undefined;

  if (input.files) {
    const incoming = { ...input.files };
    if (input.base && input.base < p.live) {
      const base = await getVersion(id, input.base);
      const names: string[] = [];
      for (const [path, mine] of Object.entries(incoming)) {
        const b = base.files[path], l = live.files[path];
        if (typeof mine !== "string" || !b || !l || b.hash === l.hash || !isText(l.type)) continue;
        incoming[path] = merge3(mine, await readText(base.files, path), await readText(live.files, path), path, p.live);
        names.push(path);
      }
      if (names.length) merged = `Someone published while you were working. Your changes to ${names.join(", ")} were merged with theirs.`;
    }
    files = await store(files, incoming);
  }
  if (input.edits?.length) {
    const texts = new Map<string, string>();
    for (const [i, e] of input.edits.entries()) {
      const path = cleanPath(e.path ?? "index.html");
      const cur = texts.get(path) ?? (await readText(files, path));
      const count = e.find ? cur.split(e.find).length - 1 : 0;
      const where = `Edit ${i + 1} (${path})`;
      if (!count) throw new Oops(409, "edit_missed", `${where}: that text isn't in the live version. Nothing was changed. ${nearest(cur, e.find)}`);
      if (count > 1 && !e.all) throw new Oops(409, "edit_ambiguous", `${where}: that text appears ${count} times. Include more of the surrounding text, or set all: true. Nothing was changed.`);
      texts.set(path, e.all ? cur.split(e.find).join(e.replace) : cur.replace(e.find, () => e.replace));
    }
    files = await store(files, Object.fromEntries(texts));
  }
  const info = await inspect(files);
  const brand = input.brand === undefined ? p.brand_id : input.brand === null ? null : await resolveBrand(user, input.brand);
  if (p.visibility !== "private" && info.asksSecrets) throw new Oops(422, "asks_secrets", "This version has a password or card number field, and the page is shared by link. Remove the field, or make the page private first.");
  const same = J(sorted(files)) === J(sorted(live.files));
  const title = (input.title?.trim() || (info.title && info.title !== (await titleOf(live)) ? info.title : p.title)).slice(0, 200);
  const now = Date.now();
  const update: [string, unknown[]] = ["update pages set title = ?, about = coalesce(?, about), kind = coalesce(?, kind), brand_id = ?, folder = coalesce(?, folder), changed = ? where id = ?",
    [title, input.about?.slice(0, 600) ?? null, input.kind ? kindOf(input.kind, info.kits) : null, brand, input.folder ?? null, now, id]];
  if (same) {
    await batch([update]);
    if (brand !== p.brand_id || title !== p.title) await tell(id, "version", { live: p.live, pinned: p.pinned });
    return { page: await fresh(id), version: live, created: false, unchanged: brand === p.brand_id, redressed: brand !== p.brand_id };
  }
  const n = await nextVersion(id);
  await hold(id, Object.values(files).map((f) => f.hash));
  await batch([
    ["insert into versions (page_id, n, author_id, via, note, files, manifest, made) values (?,?,?,?,?,?,?,?)", [id, n, user.id, input.via, (input.note ?? "").slice(0, 300), J(files), J(info.manifest), now]],
    update,
    ["update pages set live = ? where id = ?", [n, id]],
  ]);
  const page = await fresh(id);
  await goLive(page, { by: user.id, note: input.note ?? "" });
  return { page, version: await getVersion(id, n), created: false, merged, redressed: brand !== p.brand_id };
}
const nextVersion = async (id: string) => ((await one<{ n: number }>("select max(n) n from versions where page_id = ?", [id]))!.n ?? 0) + 1;

export async function restore(user: User, ref: string, n: number) {
  const { page } = await need(ref, user, "editor");
  const v = await getVersion(page.id, n);
  const next = await nextVersion(page.id), now = Date.now();
  await batch([
    ["insert into versions (page_id, n, author_id, via, note, files, manifest, proof, made) values (?,?,?,'app',?,?,?,?,?)", [page.id, next, user.id, `Back to version ${n}`, J(v.files), J(v.manifest), v.proof ? J(v.proof) : null, now]],
    ["update pages set live = ?, changed = ? where id = ?", [next, now, page.id]],
  ]);
  await goLive(await fresh(page.id), { by: user.id });
  return next;
}

/** A copy is the caller's own: same files and uploads, none of the data, comments or sharing. */
/** Until someone claims an unnamed publisher's work, everything they add ends with it. */
const ENDS = "(select max(ends) from pages where owner_id = ?)";

export async function fork(user: User, ref: string, unlock?: string) {
  const { page, role } = await need(ref, user, "viewer", unlock);
  const v = await getVersion(page.id, versionFor(page, role));
  const id = newId(), now = Date.now();
  const ups = await q("select * from uploads where page_id = ?", [page.id]);
  await hold(id, [...Object.values(v.files).map((f) => f.hash), ...ups.map((x) => x.hash), ...Object.values((v.proof?.shots ?? {}) as Record<string, string>), ...(page.thumb ? [page.thumb] : [])]);
  await batch([
    [`insert into pages (id, owner_id, title, kind, about, brand_id, thumb, forked_from, made, changed, ends) values (?,?,?,?,?,?,?,?,?,?,${ENDS})`, [id, user.id, `${page.title} (copy)`.slice(0, 200), page.kind, page.about, page.owner_id === user.id ? page.brand_id : null, page.thumb, page.id, now, now, user.id]],
    ["insert into versions (page_id, n, author_id, via, note, files, manifest, proof, made) values (?,1,?,'app',?,?,?,?,?)", [id, user.id, `Copied from ${page.title}`.slice(0, 300), J(v.files), J(v.manifest), v.proof ? J(v.proof) : null, now]],
    // Uploads are found by the end of their id, so links in the copied files keep working.
    ...ups.map((u): [string, unknown[]] => ["insert into uploads (id, page_id, hash, type, name, size, author_id, made) values (?,?,?,?,?,?,?,?)", [`${id}.${u.id.split(".").pop()}`, id, u.hash, u.type, u.name, u.size, user.id, now]]),
  ]);
  if (v.manifest.db) await hub(id).configure(v.manifest.db);
  return id;
}

async function store(files: Files, incoming: Record<string, string | Uint8Array | null>): Promise<Files> {
  const out = { ...files };
  let total = 0;
  for (const [raw, content] of Object.entries(incoming)) {
    const p = cleanPath(raw);
    if (content === null) { delete out[p]; continue; }
    const bytes = Buffer.from(content as any);
    total += bytes.length;
    if (bytes.length > LIMITS.fileBytes) throw new Oops(413, "too_big", `"${p}" is ${(bytes.length / 1048576).toFixed(1)} MB. A file can be up to ${LIMITS.fileBytes / 1048576} MB.`);
    if (total > LIMITS.publishBytes) throw new Oops(413, "too_big", `That's more than ${LIMITS.publishBytes / 1048576} MB in one go. Send it in several publishes to the same id.`);
    const { hash, size } = await putBlob(bytes);
    out[p] = { hash, size, type: typeOf(p) };
  }
  if (Object.keys(out).length > LIMITS.filesPerVersion) throw new Oops(413, "too_many", `A page can hold ${LIMITS.filesPerVersion} files.`);
  return out;
}
async function inspect(files: Files) {
  if (!files["index.html"]) throw new Oops(400, "no_index", 'A page needs an "index.html" file.');
  const html = await readText(files, "index.html");
  if (!html.trim()) throw new Oops(400, "empty", "index.html is empty.");
  return readPage(html);
}
const titleOf = async (v: Version) => readPage(await readText(v.files, "index.html")).title;
const sorted = (f: Files) => Object.entries(f).map(([k, v]) => [k, v.hash]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
const kindOf = (kind: string | undefined, kits: string[]) =>
  asKind(kind) ?? (["deck", "board", "sheet", "doc"].find((k) => kits.includes(k)) ?? (kits.includes("canvas") ? "design" : "page"));

async function resolveBrand(user: User, ref: string | undefined): Promise<string | null> {
  if (ref === undefined) return (await one<{ id: string }>("select id from brands where owner_id = ? and is_default = 1", [user.id]))?.id ?? null;
  if (/^(none|off)$/i.test(ref)) return null;
  const b = await one<{ id: string }>("select id from brands where owner_id = ? and (id = ? or lower(name) = lower(?)) limit 1", [user.id, ref, ref]);
  if (!b) throw notFound(`The brand "${ref}"`);
  return b.id;
}

function merge3(mine: string, base: string, theirs: string, path: string, live: number) {
  const parts = diff3Merge(mine.split("\n"), base.split("\n"), theirs.split("\n"), { excludeFalseConflicts: true });
  const conflicts = parts.filter((p) => p.conflict);
  if (!conflicts.length) return parts.flatMap((p) => p.ok!).join("\n");
  const show = conflicts.slice(0, 4).map((p) => `Theirs (live):\n${p.conflict!.b.slice(0, 12).join("\n")}\nYours:\n${p.conflict!.a.slice(0, 12).join("\n")}`).join("\n---\n");
  throw new Oops(409, "conflict", `Someone changed the same lines of ${path} while you were working. The live version is ${live}. Resolve these and publish again with base: ${live}. Nothing was changed.\n\n${show}`, { live });
}

/** When an edit misses, point at the closest line so the next try lands. */
function nearest(text: string, find: string) {
  const want = find.split("\n").map((l) => l.trim()).find((l) => l.length > 5);
  if (!want) return "";
  const grams = (s: string) => new Set(Array.from({ length: Math.max(0, s.length - 2) }, (_, i) => s.slice(i, i + 3)));
  const g = grams(want);
  let best = { score: 0, line: 0, text: "" };
  text.split("\n").forEach((l, i) => {
    if (l.length > 2000) return;
    const h = grams(l.trim());
    let hit = 0;
    for (const x of g) if (h.has(x)) hit++;
    const score = hit / Math.max(g.size, h.size, 1);
    if (score > best.score) best = { score, line: i + 1, text: l.trim() };
  });
  return best.score > 0.45 ? `The closest line is ${best.line}: ${best.text.slice(0, 300)}` : "Read the file again; it has changed.";
}
