#!/usr/bin/env node
// Artifactor's command line. One file, nothing to install, Node 18 or newer. MIT licence.
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, watch, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir, hostname, tmpdir } from "node:os";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";

const HOME = "https://artifactor.example"; // The server this file came from fills in its own address.
const HELP = `Artifactor puts the pages you make at a URL, looks at them in a real browser, and tells you what's wrong.

  guide KIND "about it"     How to design this kind of page, and a brand or a direction to aim for.
                            Kinds: page, doc, dashboard, deck, app, game, explainer, poster, board, sheet, site
  publish FILE|FOLDER       Put a page up. The same file or folder again updates the same page.
                            --title T  --about T  --kind K  --brand NAME|none  --direction ID  --folder F
                            --note "what changed"  --id PAGE  --new  --no-proof  --watch
  edit PAGE                 Replace text in the live page: --find "old" --replace "new", or --edits edits.json
  look PAGE                 A screenshot. --width 390  --dark  --full  --selector "header"  --run "JS"
                            --click X  --type "FIELD=text"  --press KEY  --scroll X   (done in the order given)
  pull PAGE [FOLDER]        Download the source.
  list [WORDS]              Your pages.
  share PAGE                Who can open it. --link  --public  --private  --role contributor
                            --invite a@b.co:editor  --remove a@b.co  --password P  --until 2030-01-31  --pin 3
  feedback PAGE             Comments. --thread ID --reply "text" --resolve
  data PAGE [COLLECTION]    What the page stores. --write '[{"op":"add","data":{…}}]'
  history PAGE              Versions. --restore N  --copy
  export PAGE FORMAT        html, pdf, png, pptx, md, zip, json. -o FILE
  upload PAGE FILE          Add a picture, font or data file; prints the address to use in the page.
  brand [NAME]              --from-url https://…  --tokens tokens.css  --changes '{…}'  --default
  open PAGE                 Open it in your browser.
  login                     Sign in with your browser. --token T saves one from Settings instead. logout forgets it.
  call TOOL '{…}'           Any tool with exact input. "tools" lists them.

  Everywhere: --server URL   --json   A PAGE is its id, its URL, or a file or folder you published.
  Settings are read from ARTIFACTOR_URL and ARTIFACTOR_TOKEN, then ${short(confFile())}.
  You don't need an account to publish: the page lasts a day, and comes with a link that keeps it.`;

function short(p) { return p.startsWith(homedir()) ? `~${p.slice(homedir().length)}` : p; }
function confFile() { return join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "artifactor", "config.json"); }
const conf = (() => { try { return JSON.parse(readFileSync(confFile(), "utf8")); } catch { return {}; } })();
const save = () => { mkdirSync(dirname(confFile()), { recursive: true }); writeFileSync(confFile(), JSON.stringify(conf, null, 2), { mode: 0o600 }); };
class Stop extends Error {}
const stop = (m) => { throw new Stop(m); };

// ---- Reading the command ------------------------------------------------------------------------------

const FLAGS = new Set(["json", "new", "no-proof", "watch", "dark", "full", "link", "public", "private", "resolve", "copy", "default", "all", "help"]);
const MANY = new Set(["invite", "remove", "find", "replace"]);
const args = [], opt = {}, steps = [];
for (let a = process.argv.slice(2), i = 0; i < a.length; i++) {
  if (a[i] === "--") { args.push(...a.slice(i + 1)); break; }
  if (!/^-{1,2}[a-z]/.test(a[i])) { args.push(a[i]); continue; }
  let [k, v] = a[i].replace(/^-+/, "").split(/=(.*)/s);
  k = { o: "out", h: "help" }[k] ?? k;
  if (FLAGS.has(k)) { opt[k] = v !== "false"; continue; }
  v ??= a[++i];
  if (v === undefined) { console.error(`--${k} needs a value.`); process.exit(2); }
  if (["click", "hover", "press", "scroll", "wait"].includes(k)) steps.push({ [k]: k === "wait" || (k === "scroll" && /^-?\d+$/.test(v)) ? Number(v) : v });
  else if (k === "type") { const at = v.lastIndexOf("="); steps.push({ type: { into: v.slice(0, at), text: v.slice(at + 1) } }); }
  else if (MANY.has(k)) (opt[k] ??= []).push(v);
  else opt[k] = v;
}
const command = args.shift() ?? "help";
const server = (opt.server ?? process.env.ARTIFACTOR_URL ?? (HOME.endsWith(".example") ? conf.server : HOME) ?? stopNow("Say which server: --server https://… or set ARTIFACTOR_URL.")).replace(/\/$/, "");
function stopNow(m) { if (["help", "logout"].includes(command) || opt.help) return "https://artifactor.example"; console.error(m); process.exit(2); }
const mine = (conf.servers ??= {})[server] ?? {};
const keep = (x) => { conf.servers[server] = Object.assign(mine, x); conf.server = server; save(); };

// ---- Talking to the server ----------------------------------------------------------------------------

async function token() {
  if (process.env.ARTIFACTOR_TOKEN) return process.env.ARTIFACTOR_TOKEN;
  if (mine.refresh && mine.ends < Date.now() + 60_000) {
    const r = await fetch(`${server}/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: mine.refresh, client_id: mine.client }) });
    if (r.ok) keep(tokens(await r.json())); else if (r.status === 400) { delete mine.refresh; delete mine.token; keep({}); console.error("Your sign-in has ended. Run login again."); }
  }
  if (!mine.refresh && mine.ends && mine.ends < Date.now()) { delete mine.token; delete mine.ends; keep({}); }
  return mine.token;
}
const tokens = (t) => ({ token: t.access_token, refresh: t.refresh_token, ends: Date.now() + t.expires_in * 1000 });
async function call(tool, x) {
  const t = await token();
  const r = await fetch(`${server}/api/tools/${tool}`, { method: "POST", headers: { "content-type": "application/json", ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: JSON.stringify(x) }).catch((e) => stop(`Couldn't reach ${server}: ${e.cause?.code ?? e.message}.`));
  const a = await r.json().catch(() => stop(`${server} answered ${r.status}, and not as Artifactor does. Is the address right?`));
  if (!r.ok) stop(a.error?.message ?? `The server answered ${r.status}.`);
  return a;
}
/** Prints what the tool said. Pictures are saved, and their paths printed, so an agent can look at them. */
function show(a, name = "page") {
  const { images = [], ...rest } = a;
  const pictures = images.map((m, i) => {
    const f = opt.out && command === "look" ? resolve(opt.out) : join(tmpdir(), "artifactor", `${name}${images.length > 1 ? `-${i + 1}` : ""}.${m.type.split("/")[1].replace("jpeg", "jpg")}`);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, Buffer.from(m.base64, "base64"));
    return f;
  });
  if (opt.json) return console.log(JSON.stringify({ ...rest, pictures }, null, 2));
  console.log(rest.text);
  for (const p of pictures) console.log(`\nPicture: ${p}`);
}

// ---- Files --------------------------------------------------------------------------------------------

const TEXT = /\.(html?|css|m?js|json|svg|txt|md|csv|tsv|xml|webmanifest|vtt|glsl|ts|jsx|tsx)$/i;
const load = (f) => { const b = readFileSync(f); return TEXT.test(f) ? b.toString("utf8") : { base64: b.toString("base64") }; };
function gather(path) {
  const at = resolve(path), files = {};
  if (!existsSync(at)) stop(`There's no ${path} here.`);
  if (statSync(at).isDirectory()) {
    const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith(".") || e.name === "node_modules") continue; const f = join(d, e.name); if (e.isDirectory()) walk(f); else if (e.isFile()) files[relative(at, f).split(sep).join("/")] = load(f); } };
    walk(at);
    if (!files["index.html"]) stop(`${path} has no index.html.`);
    return files;
  }
  if (!/\.html?$/i.test(at)) stop("Publish an HTML file, or a folder with an index.html.");
  // One file: bring along whatever it uses from its own folder.
  const root = dirname(at);
  files["index.html"] = load(at);
  const follow = (text, from) => {
    for (const m of text.matchAll(/(?:\b(?:src|href|poster|data-src)\s*=\s*["']?|url\(\s*["']?|\bimport\s*(?:[\w${}\s,*]+from\s*)?["']|\bimport\(\s*["']|\bfetch\(\s*["'`])([^"'`)\s>?#]+)/g)) {
      if (/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(m[1])) continue;
      let f; try { f = resolve(dirname(from), decodeURIComponent(m[1])); } catch { continue; }
      const name = relative(root, f).split(sep).join("/");
      if (name.startsWith("..") || name.split("/").some((p) => p.startsWith(".")) || files[name] !== undefined || f === at || !existsSync(f) || !statSync(f).isFile()) continue;
      files[name] = load(f);
      if (typeof files[name] === "string" && /\.(css|m?js|html?|svg)$/i.test(f)) follow(files[name], f);
    }
  };
  follow(files["index.html"], at);
  return files;
}
const published = (path) => conf.pages?.[server]?.[resolve(path)];
/** A page can be named by its id, its address, or the file it came from. */
const page = (ref) => (ref ? published(ref) ?? ref : stop(`Which page? Give its id, its URL, or the file you published.`));
const json = (s, what) => { try { return JSON.parse(existsSync(s) ? readFileSync(s, "utf8") : s); } catch { return stop(`${what} isn't valid JSON.`); } };
const openUrl = (u) => { const [c, ...a] = process.platform === "darwin" ? ["open", u] : process.platform === "win32" ? ["cmd", "/c", "start", "", u.replace(/&/g, "^&")] : ["xdg-open", u]; try { spawn(c, a, { stdio: "ignore", detached: true }).on("error", () => {}).unref(); } catch {} };

// ---- Commands -----------------------------------------------------------------------------------------

const commands = {
  help: () => console.log(HELP),
  async guide() { show(await call("start", { kind: args[0] ?? "page", about: args.slice(1).join(" ") || opt.about || "A page", brand: opt.brand })); },
  async publish() {
    const path = args[0] ?? stop("Publish what? Give a file or a folder."), at = resolve(path);
    const once = async (proof) => {
      const files = gather(path), id = opt.id ? page(opt.id) : opt.new ? undefined : published(path);
      const others = Object.keys(files).filter((f) => f !== "index.html");
      const send = (id) => call("publish", { id, files, title: opt.title, about: opt.about, kind: opt.kind, brand: opt.brand, direction: opt.direction, folder: opt.folder, note: opt.note, proof, ...(statSync(at).isDirectory() && id ? { replace_all: true } : {}) });
      const a = await send(id).catch((e) => { if (id && !opt.id && /doesn't exist|Sign in to use/.test(e.message)) { console.error("The page this was published to is gone, so this is a new one."); return send(); } throw e; });
      if (a.token) { keep({ token: a.token, ends: a.ends }); delete mine.refresh; }
      ((conf.pages ??= {})[server] ??= {})[at] = a.id;
      opt.new = false;
      keep({});
      const { token: _, ...said } = a;
      if (others.length && !opt.json) said.text += `\n\nSent with it: ${others.slice(0, 12).join(", ")}${others.length > 12 ? ` and ${others.length - 12} more` : ""}.`;
      if (a.claim_url) said.text += `\n\nThis page lasts a day. To keep it, open:\n${a.claim_url}`;
      return said;
    };
    const a = await once(!opt["no-proof"]);
    show(a, `${a.id}-v${a.version}`);
    if (!opt.watch) return;
    console.error(`Watching ${path}. Each save goes to the page, without a check. Ctrl+C stops.`);
    let wait, busy = Promise.resolve();
    const seen = () => { clearTimeout(wait); wait = setTimeout(() => (busy = busy.then(() => once(false)).then((r) => console.error(`${new Date().toLocaleTimeString()}  version ${r.version}`), (e) => console.error(e.message))), 150); };
    watch(statSync(at).isDirectory() ? at : dirname(at), { recursive: process.platform !== "linux" || Number(process.versions.node.split(".")[0]) >= 20 }, (_, f) => { if (!String(f).split(sep).some((p) => p.startsWith(".") || p === "node_modules")) seen(); });
    await new Promise(() => {});
  },
  async edit() {
    const id = page(args[0]), find = opt.find ?? [];
    const edits = opt.edits ? json(opt.edits, "--edits") : find.map((f, i) => ({ find: f, replace: opt.replace?.[i] ?? stop("Every --find needs a --replace."), ...(opt.path ? { path: opt.path } : {}) }));
    if (!edits.length) stop('Say what to change: --find "old" --replace "new".');
    const a = await call("edit", { id, edits, note: opt.note, title: opt.title, brand: opt.brand, proof: !opt["no-proof"] });
    show(a, `${a.id}-v${a.version}`);
  },
  async look() {
    const id = page(args[0]);
    show(await call("look", { id, width: num(opt.width), height: num(opt.height), theme: opt.dark ? "dark" : opt.theme, full: opt.full, selector: opt.selector, run: opt.run, version: num(opt.version), brand: opt.brand, ...(steps.length ? { steps } : {}) }), `look-${Date.now().toString(36)}`);
  },
  async pull() {
    const id = page(args[0]), first = await call("read", { id, lines: 1 }), to = resolve(args[1] ?? first.id);
    const t = await call("export", { id, format: "zip" }), zip = Buffer.from(await (await fetch(t.url)).arrayBuffer());
    if (existsSync(to) && readdirSync(to).length && !opt.force) stop(`${short(to)} isn't empty. Name another folder, or add --force=yes to write into it.`);
    const n = await unzip(zip, to);
    ((conf.pages ??= {})[server] ??= {})[to] = first.id;
    keep({});
    console.log(`${n} file${n === 1 ? "" : "s"} in ${short(to)}. Publish that folder to update the page.`);
  },
  async list() { show(await call("list", { find: args.join(" ") || undefined, folder: opt.folder, limit: num(opt.limit) })); },
  async share() {
    const visibility = opt.public ? "public" : opt.link ? "link" : opt.private ? "private" : undefined;
    show(await call("share", { id: page(args[0]), visibility, role: opt.role, invite: opt.invite?.map((s) => { const [email, role] = s.split(":"); return { email, role }; }), remove: opt.remove, message: opt.message, password: none(opt.password), until: none(opt.until), pin: opt.pin === undefined ? undefined : none(opt.pin) && Number(opt.pin), slug: none(opt.slug) }));
  },
  async feedback() { show(await call("feedback", { id: page(args[0]), thread: opt.thread, reply: opt.reply, resolve: opt.resolve, all: opt.all })); },
  async data() { show(await call("data", { id: page(args[0]), collection: args[1], where: opt.where && json(opt.where, "--where"), order: opt.order, limit: num(opt.limit), write: opt.write && json(opt.write, "--write") })); },
  async history() { show(await call("history", { id: page(args[0]), restore: num(opt.restore), copy: opt.copy })); },
  async export() {
    const a = await call("export", { id: page(args[0]), format: args[1] ?? stop("Which format? html, pdf, png, pptx, md, zip or json.") }), f = resolve(opt.out ?? a.name);
    writeFileSync(f, Buffer.from(await (await fetch(a.url)).arrayBuffer()));
    console.log(f);
  },
  async upload() {
    const f = args[opt.brand ? 0 : 1] ?? stop("Upload what? Give a page and a file."), a = await call("upload", opt.brand ? { brand: opt.brand } : { id: page(args[0]) });
    const r = await (await fetch(`${a.upload}?name=${encodeURIComponent(basename(f))}`, { method: "PUT", body: readFileSync(f) })).json();
    if (r.error) stop(r.error.message);
    console.log(opt.json ? JSON.stringify(r, null, 2) : r.url);
  },
  async brand() { show(await call("brand", { name: args[0], from_url: opt["from-url"], tokens: opt.tokens && (existsSync(opt.tokens) ? readFileSync(opt.tokens, "utf8") : opt.tokens), changes: opt.changes && json(opt.changes, "--changes"), make_default: opt.default })); },
  async open() { const id = page(args[0]), u = /^https?:/.test(id) ? id : `${server}/a/${id}`; console.log(u); openUrl(u); },
  async tools() { const { tools } = await (await fetch(`${server}/api/tools`)).json(); console.log(opt.json ? JSON.stringify(tools, null, 2) : tools.map((t) => `${t.name}\n  ${t.about}\n  ${Object.keys(t.input.properties ?? {}).join(", ")}`).join("\n\n")); },
  async call() { show(await call(args[0] ?? stop("Which tool?"), args[1] ? json(args[1], "The input") : {}), `${args[0]}-${Date.now().toString(36)}`); },
  async login() {
    if (opt.token) { delete mine.refresh; delete mine.ends; keep({ token: opt.token }); await call("list", { limit: 1 }).catch((e) => { delete mine.token; keep({}); throw e; }); return console.log(`Signed in to ${server}.`); }
    const verifier = randomBytes(32).toString("base64url"), state = randomBytes(12).toString("base64url");
    const http = createServer(), port = await new Promise((r) => http.listen(0, "127.0.0.1", () => r(http.address().port))), redirect = `http://127.0.0.1:${port}/done`;
    const c = await (await fetch(`${server}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: `The command line on ${hostname()}`, redirect_uris: [redirect] }) }).catch(() => stop(`Couldn't reach ${server}.`))).json();
    if (!c.client_id) stop("The server wouldn't start a sign-in. Make a token in Settings, then: login --token TOKEN");
    const u = `${server}/authorize?${new URLSearchParams({ response_type: "code", client_id: c.client_id, redirect_uri: redirect, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", scope: "write", state })}`;
    console.log(`Opening your browser. If it doesn't open, go to:\n${u}\n\nBrowser on another computer? Make a token at ${server}/settings, then: login --token TOKEN`);
    openUrl(u);
    const code = await new Promise((ok, no) => {
      setTimeout(() => no(new Stop("Nobody answered in five minutes. Try again.")), 300_000).unref();
      http.on("request", (q, s) => {
        const p = new URL(q.url, redirect).searchParams;
        if (!q.url.startsWith("/done") || p.get("state") !== state) return s.writeHead(404).end();
        s.writeHead(200, { "content-type": "text/html; charset=utf-8", connection: "close" }).end(`<!doctype html><meta name="viewport" content="width=device-width"><title>Artifactor</title><body style="font:18px/1.5 system-ui;display:grid;place-content:center;min-height:90vh;color-scheme:light dark"><p>${p.get("code") ? "Connected. You can close this tab." : "Not connected."}</p>`);
        p.get("code") ? ok(p.get("code")) : no(new Stop("You said no in the browser."));
      });
    }).finally(() => http.close());
    const t = await (await fetch(`${server}/oauth/token`, { method: "POST", body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: c.client_id, redirect_uri: redirect, code_verifier: verifier }) })).json();
    if (!t.access_token) stop(t.error_description ?? "The sign-in didn't finish. Try again.");
   
    keep({ ...tokens(t), client: c.client_id });
    console.log(`Signed in to ${server}.`);
  },
  async logout() {
    if (mine.refresh) await fetch(`${server}/oauth/revoke`, { method: "POST", body: new URLSearchParams({ token: mine.refresh }) }).catch(() => {});
    if (mine.refresh) await fetch(`${server}/oauth/revoke`, { method: "POST", body: new URLSearchParams({ token: mine.token }) }).catch(() => {});
    delete conf.servers[server];
    save();
    console.log(`Signed out of ${server}.`);
  },
};
const num = (v) => (v === undefined ? undefined : Number.isFinite(Number(v)) ? Number(v) : stop(`"${v}" isn't a number.`));
const none = (v) => (v === "none" || v === "" ? null : v);

/** Enough of ZIP to open the server's own files, without a package. */
async function unzip(b, to) {
  const { inflateRawSync } = await import("node:zlib");
  let end = b.length - 22, n = 0;
  while (end >= 0 && b.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) stop("The download was damaged. Try again.");
  for (let i = b.readUInt16LE(end + 10), p = b.readUInt32LE(end + 16); i > 0; i--) {
    const how = b.readUInt16LE(p + 10), size = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), at = b.readUInt32LE(p + 42), name = b.toString("utf8", p + 46, p + 46 + nl);
    const f = resolve(to, name), from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), raw = b.subarray(from, from + size);
    if (!name.endsWith("/") && f.startsWith(to + sep)) { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, how === 8 ? inflateRawSync(raw) : raw); n++; }
    p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return n;
}

try {
  if (opt.help || command === "help") commands.help();
  else await (Object.hasOwn(commands, command) ? commands[command]() : stop(`There's no "${command}" command. Try help.`));
} catch (e) {
  if (!(e instanceof Stop)) throw e;
  console.error(e.message);
  process.exitCode = 1;
}
