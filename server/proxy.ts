import type { Manifest } from "./page.ts";
import { one, platform } from "./platform.ts";
import { decrypt, limit, notFound, Oops } from "./util.ts";

/**
 * Lets a static page use an API that needs a key. The page names a route in its manifest; the key stays
 * here, encrypted, and is tied to one host when it is saved, so editing a page can't send it elsewhere.
 */
const cache = new Map<string, { until: number; status: number; type: string; body: ArrayBuffer }>();

export async function proxy(req: Request, pageId: string, m: Manifest, rest: string, search: string): Promise<Response> {
  const [name, ...tail] = rest.split("/");
  const route = m.api?.[name];
  if (!route) throw notFound(`The API route "${name}"`);
  if (!(route.methods ?? ["GET"]).includes(req.method as "GET")) throw new Oops(400, "bad_method", `"${name}" doesn't accept ${req.method}.`);
  limit(`api:${pageId}:${name}`, route.perMinute ?? 60, Math.max(20, route.perMinute ?? 60));

  const target = new URL(route.url);
  if (tail.length) target.pathname = target.pathname.replace(/\/$/, "") + "/" + tail.filter((s) => s && s !== "..").map(encodeURIComponent).join("/");
  // Secrets are filled in only where the page's own route names them, never in what a visitor sends.
  const named = [...target.searchParams];
  for (const [k, v] of new URLSearchParams(search)) if (!target.searchParams.has(k)) target.searchParams.set(k, v);
  const key = `${pageId} ${target}`;
  const hit = req.method === "GET" && route.cache ? cache.get(key) : undefined;
  if (hit && hit.until > Date.now()) return answer(hit.status, hit.type, hit.body);
  if (!(await platform().publicHost(target.hostname))) throw new Oops(403, "private_host", "That API isn't on the public internet.");

  const owner = (await one<{ owner_id: string }>("select owner_id from pages where id = ?", [pageId]))!.owner_id;
  const fill = async (value: string) => {
    let out = value;
    for (const [whole, secret] of value.matchAll(/\$\{([A-Z][A-Z0-9_]*)\}/g)) {
      const row = await one<{ value: string; host: string }>("select value, host from secrets where user_id = ? and name = ?", [owner, secret]);
      if (!row) throw new Oops(502, "no_secret", `The page's owner hasn't saved a secret called ${secret}.`);
      if (target.hostname !== row.host && !target.hostname.endsWith(`.${row.host}`)) throw new Oops(403, "wrong_host", `${secret} may only be sent to ${row.host}.`);
      out = out.replace(whole, decrypt(row.value));
    }
    return out;
  };
  const headers = new Headers({ accept: req.headers.get("accept") ?? "*/*" });
  if (req.headers.get("content-type")) headers.set("content-type", req.headers.get("content-type")!);
  for (const [k, v] of Object.entries(route.headers ?? {})) headers.set(k, await fill(v));
  for (const [k, v] of named) if (v.includes("${")) target.searchParams.set(k, await fill(v));

  const body = req.method === "GET" ? undefined : await req.arrayBuffer();
  if (body && body.byteLength > 5 * 1048576) throw new Oops(413, "too_big", "A proxied request can carry up to 5 MB.");
  const res = await platform().outside(target, { method: req.method, headers, body, redirect: "manual", signal: AbortSignal.timeout(30000) }).catch(() => { throw new Oops(502, "unreachable", `${target.hostname} didn't answer.`); });
  if (res.status >= 300 && res.status < 400) throw new Oops(502, "redirected", `${target.hostname} answered with a redirect, which isn't followed. Use the final address in the route.`);
  const data = await res.arrayBuffer();
  const type = res.headers.get("content-type") ?? "application/octet-stream";
  if (req.method === "GET" && route.cache && res.ok && data.byteLength < 2 * 1048576) {
    if (cache.size > 300) cache.delete(cache.keys().next().value!);
    cache.set(key, { until: Date.now() + route.cache * 1000, status: res.status, type, body: data });
  }
  return answer(res.status, type, data);
}
// Never as a document: a proxied answer must not run as part of the page.
const answer = (status: number, type: string, body: ArrayBuffer) => new Response(body, { status, headers: { "content-type": /html|xml|javascript/.test(type) ? "text/plain; charset=utf-8" : type, "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox" } });
