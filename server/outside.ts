import { lookup, type LookupAddress, type LookupOptions } from "node:dns";
import { createServer, request, type Server } from "node:http";
import { connect, isIP, type AddressInfo } from "node:net";
import { Agent, fetch as send } from "undici";

/**
 * The way out of a server for anything strangers can set off: pages being proofed, API routes, brand
 * imports. Checking a name first and connecting afterwards isn't enough, since the answer can change in
 * between and a redirect is never checked. So the address is checked at the moment of connecting.
 */
export const inside = (ip: string) => /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|192\.0\.0\.|198\.1[89]\.|22[4-9]\.|2[3-5]\d\.)/.test(ip) || /^(::1?$|::ffff:|f[cd]|fe[89ab]|ff|64:ff9b)/i.test(ip);
const bare = (h: string) => h.replace(/^\[|\]$/g, "").toLowerCase();
/** Names on the host's own network that its owner lets pages reach, such as an intranet API. */
const allowed = new Set((process.env.INSIDE_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean));
const never = (h: string) => !allowed.has(h) && (isIP(h) ? inside(h) : !h.includes(".") || /\.(localhost|local|internal|lan|home|arpa|corp)$/.test(h));

/** Stands in for the system's name lookup, and fails when any of the answers is on our side of the network. */
export function outsideLookup(host: string, o: LookupOptions, done: (e: Error | null, address: string | LookupAddress[], family?: number) => void) {
  if (never(bare(host))) return done(new Error(`${host} isn't on the public internet`), "");
  lookup(host, { ...o, all: true }, (e, list) => {
    if (e || !list.length || (!allowed.has(bare(host)) && list.some((a) => inside(a.address)))) return done(e ?? new Error(`${host} isn't on the public internet`), "");
    o.all ? done(null, list) : done(null, list[0].address, list[0].family);
  });
}
const agent = new Agent({ connect: { lookup: outsideLookup as any, timeout: 10_000 } });
export const outside = (url: string | URL, init: RequestInit = {}) => (never(bare(new URL(url).hostname)) ? Promise.reject(new Error("private address")) : (send(url, { ...(init as any), dispatcher: agent }) as unknown as Promise<Response>));

const seen = new Map<string, { ok: boolean; at: number }>();
/** The polite check, made up front so that people get a clear answer. */
export async function publicHost(name: string): Promise<boolean> {
  const h = bare(name);
  if (never(h)) return false;
  if (isIP(h)) return true;
  const known = seen.get(h);
  if (known && Date.now() - known.at < 60_000) return known.ok;
  const ok = await new Promise<boolean>((r) => outsideLookup(h, {}, (e) => r(!e)));
  if (seen.size > 2000) seen.clear();
  seen.set(h, { ok, at: Date.now() });
  return ok;
}

/** A small forward proxy on loopback that the proofing browser is started with, so it has no other way out. */
export async function gate(): Promise<{ url: string; close(): void }> {
  const server: Server = createServer((req, res) => {
    const no = () => { if (!res.headersSent) res.writeHead(403); res.end(); };
    let u: URL;
    try { u = new URL(req.url ?? ""); } catch { return no(); }
    if (u.protocol !== "http:" || never(bare(u.hostname))) return no();
    const { "proxy-connection": _a, "proxy-authorization": _b, ...headers } = req.headers;
    const out = request(u, { method: req.method, headers, lookup: outsideLookup as any, timeout: 20_000 }, (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); r.on("error", () => res.destroy()); });
    out.on("error", no).on("timeout", () => out.destroy());
    req.pipe(out);
  });
  server.on("connect", (req, sock, head) => {
    const m = (req.url ?? "").match(/^(.+):(\d+)$/), no = () => sock.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    sock.on("error", () => {});
    if (!m || never(bare(m[1]))) return no();
    const out = connect({ host: bare(m[1]), port: Number(m[2]), lookup: outsideLookup as any });
    let up = false;
    out.once("connect", () => { up = true; sock.write("HTTP/1.1 200 Connection Established\r\n\r\n"); if (head.length) out.write(head); out.pipe(sock).pipe(out); });
    out.on("error", () => (up ? sock.destroy() : no()));
    sock.on("close", () => out.destroy());
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  server.unref();
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => { server.closeAllConnections(); server.close(); } };
}
