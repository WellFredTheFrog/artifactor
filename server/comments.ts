import { atLeast, need, tell, versionFor } from "./access.ts";
import type { User } from "./auth.ts";
import { people } from "./ops.ts";
import { J, one, batch, q } from "./platform.ts";
import { limit, newId, notFound, Oops } from "./util.ts";

export interface Thread { id: string; n: number; version: number; anchor: any; resolved: number | null; made: number; author: any; comments: { id: string; body: string; via: string | null; made: number; author: any }[] }

export async function listThreads(pageId: string): Promise<Thread[]> {
  const threads = await q("select * from threads where page_id = ? order by made", [pageId]);
  const comments = threads.length ? await q("select c.* from comments c join threads t on t.id = c.thread_id where t.page_id = ? order by c.made", [pageId]) : [];
  const who = await people([...threads, ...comments].map((r) => r.author_id));
  const by = (id: string) => who[id] ?? { id, name: "Someone", guest: true, color: "#7a5f60" };
  return threads.map((t, i) => ({ id: t.id, n: i + 1, version: t.version, anchor: t.anchor ? JSON.parse(t.anchor) : null, resolved: t.resolved, made: t.made, author: by(t.author_id), comments: comments.filter((c) => c.thread_id === t.id).map((c) => ({ id: c.id, body: c.body, via: c.via, made: c.made, author: by(c.author_id) })) }));
}
const text = (s: unknown) => { const b = String(s ?? "").trim(); if (!b) throw new Oops(400, "empty", "Write something first."); if (b.length > 5000) throw new Oops(413, "too_big", "A comment can be up to 5,000 characters."); return b; };

export async function startThread(user: User, ref: string, input: { body: string; anchor?: unknown; via?: string }, unlock?: string) {
  const { page, role } = await need(ref, user, "commenter", unlock);
  limit(`comment:${user.id}`, 20, 40);
  const anchor = input.anchor ? J(input.anchor) : null;
  if (anchor && anchor.length > 4000) throw new Oops(413, "too_big", "That anchor is too long.");
  const id = newId(12), now = Date.now();
  await batch([
    ["insert into threads (id, page_id, version, anchor, author_id, made) values (?,?,?,?,?,?)", [id, page.id, versionFor(page, role), anchor, user.id, now]],
    ["insert into comments (id, thread_id, author_id, via, body, made) values (?,?,?,?,?,?)", [newId(12), id, user.id, input.via ?? null, text(input.body), now]],
  ]);
  await tell(page.id, "comments");
  return id;
}
async function threadFor(user: User, id: string, unlock?: (pageId: string) => string | undefined) {
  const t = await one("select * from threads where id = ?", [id]);
  if (!t) throw notFound("That comment");
  return { t, ...(await need(t.page_id, user, "commenter", unlock?.(t.page_id))) };
}
export async function reply(user: User, id: string, body: string, via?: string, unlock?: (p: string) => string | undefined) {
  const { page } = await threadFor(user, id, unlock);
  limit(`comment:${user.id}`, 20, 40);
  await batch([["insert into comments (id, thread_id, author_id, via, body, made) values (?,?,?,?,?,?)", [newId(12), id, user.id, via ?? null, text(body), Date.now()]], ["update threads set resolved = null where id = ?", [id]]]);
  await tell(page.id, "comments");
}
export async function resolve(user: User, id: string, done: boolean, unlock?: (p: string) => string | undefined) {
  const { t, page, role } = await threadFor(user, id, unlock);
  if (t.author_id !== user.id && !atLeast(role, "editor")) throw new Oops(403, "not_allowed", "Only editors and the person who started a thread can resolve it.");
  await q("update threads set resolved = ? where id = ?", [done ? Date.now() : null, id]);
  await tell(page.id, "comments");
}
export async function removeThread(user: User, id: string, unlock?: (p: string) => string | undefined) {
  const { t, page, role } = await threadFor(user, id, unlock);
  if (t.author_id !== user.id && !atLeast(role, "owner")) throw new Oops(403, "not_allowed", "Only the owner and the person who wrote it can delete it.");
  await batch([["delete from comments where thread_id = ?", [id]], ["delete from threads where id = ?", [id]]]);
  await tell(page.id, "comments");
}
