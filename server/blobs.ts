import { batch, platform, q } from "./platform.ts";
import { sha256 } from "./util.ts";

/** Content-addressed bytes: the same file is stored once, however many versions use it. A small cache sits in front. */
const cache = new Map<string, Uint8Array>();
let held = 0;
const MAX = 32 * 1024 * 1024;

export async function putBlob(data: Uint8Array | string): Promise<{ hash: string; size: number }> {
  const buf = Buffer.from(data as any);
  const hash = sha256(buf);
  if (!cache.has(hash) && !(await platform().blobs.has(hash))) await platform().blobs.put(hash, buf);
  remember(hash, buf);
  return { hash, size: buf.length };
}
export async function getBlob(hash: string): Promise<Buffer | null> {
  const buf = cache.get(hash) ?? (await platform().blobs.get(hash));
  if (!buf) return null;
  remember(hash, buf);
  return Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
}
function remember(hash: string, buf: Uint8Array) {
  if (buf.length > 1024 * 1024 || cache.has(hash)) return;
  cache.set(hash, buf);
  held += buf.length;
  for (const [k, v] of cache) {
    if (held <= MAX) break;
    cache.delete(k);
    held -= v.length;
  }
}

/** Who uses which bytes. When the last user goes, so do the bytes: deleting a page really deletes it. */
export async function hold(owner: string, hashes: string[]) {
  const all = [...new Set(hashes)];
  for (let i = 0; i < all.length; i += 40) await batch(all.slice(i, i + 40).map((h): [string, unknown[]] => ["insert or ignore into refs (hash, owner) values (?, ?)", [h, owner]]));
}
export async function release(owner: string) {
  const mine = (await q<{ hash: string }>("delete from refs where owner = ? returning hash", [owner])).map((r) => r.hash);
  for (let i = 0; i < mine.length; i += 40) {
    const some = mine.slice(i, i + 40), used = new Set((await q<{ hash: string }>(`select distinct hash from refs where hash in (${some.map(() => "?").join(",")})`, some)).map((r) => r.hash));
    for (const h of some) if (!used.has(h)) { cache.delete(h); await platform().blobs.remove(h); }
  }
}
