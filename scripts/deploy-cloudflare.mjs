// Puts Artifactor on your Cloudflare account:
//   npm run deploy:cloudflare -- --app pages.example.com --pages example-pages.com
// Your answers are kept in wrangler.local.json, so the next deploy is just: npm run deploy:cloudflare
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const LOCAL = "wrangler.local.json", USAGE = `npm run deploy:cloudflare -- --app HOST --pages HOST [options]

  --app HOST        Where people go, e.g. artifacts.example.com. Its domain must be on your Cloudflare account.
  --pages HOST      A second domain, used for nothing else, e.g. example-pages.com. Every page runs on its own
                    subdomain of it, so nothing a page does can touch the app or your other sites.
  --zone DOMAIN     The domain --pages belongs to, when --pages isn't a whole domain itself.
  --name NAME       The Worker's name. Default: artifactor.
  --admin EMAIL     Who can handle reports and pick the pages shown in Explore. Separate several with commas.
  --signups invite  Only people you invite can make accounts. Default: open.
  --anonymous off   Publishing needs an account. Default: on.
  --mail-from ADDR  Turns on mail through Cloudflare Email Sending, from this address.
  --var NAME=VALUE  Any other setting from docs/settings.md.
  --secret NAME     Sends the value of this environment variable as a secret, e.g. RESEND_API_KEY.
  --no-proofs       Leaves out the browser. Pages are published, but nobody checks how they came out.
  --check           Builds and checks everything without sending it.
`;
const o = { var: [], secret: [] };
for (let a = process.argv.slice(2), i = 0; i < a.length; i++) {
  const [k, v] = a[i].replace(/^--/, "").split(/=(.*)/s);
  if (!a[i].startsWith("--") || k === "help") die(USAGE, k === "help" ? 0 : 2);
  if (["check", "no-proofs"].includes(k)) { o[k] = true; continue; }
  if (!["app", "pages", "zone", "name", "admin", "signups", "anonymous", "mail-from", "var", "secret"].includes(k)) die(`There's no --${k}.\n\n${USAGE}`);
  const value = v ?? a[++i] ?? die(`--${k} needs a value.`);
  Array.isArray(o[k]) ? o[k].push(value) : (o[k] = value);
}
function die(m, code = 2) { (code ? console.error : console.log)(m); process.exit(code); }
const wrangler = (args, opts = {}) => spawnSync("node_modules/.bin/wrangler", [...args, "--config", LOCAL], { stdio: "inherit", encoding: "utf8", ...opts });

// ---- Settings: the shared file, then what was used last time, then what was asked for now -------------------

const conf = JSON.parse(readFileSync("wrangler.jsonc", "utf8").replace(/^\s*\/\/.*$/gm, ""));
const had = existsSync(LOCAL) ? JSON.parse(readFileSync(LOCAL, "utf8")) : null;
if (had) {
  Object.assign(conf, { name: had.name, routes: had.routes, vars: { ...conf.vars, ...had.vars }, d1_databases: had.d1_databases, r2_buckets: had.r2_buckets, ...(had.send_email ? { send_email: had.send_email } : {}) });
  if (!had.browser) delete conf.browser;
}
const host = (h, what) => { const c = h.replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase(); return /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(c) ? c : die(`${what} should be a host name, like artifacts.example.com.`); };
if (o.app) conf.vars.APP_URL = `https://${host(o.app, "--app")}`;
if (o.pages) conf.vars.CONTENT_HOST = host(o.pages, "--pages");
if (!conf.vars.APP_URL || !conf.vars.CONTENT_HOST) die(`Two host names are needed the first time.\n\n${USAGE}`);
const app = new URL(conf.vars.APP_URL).host, pages = conf.vars.CONTENT_HOST;
if (app === pages || app.endsWith(`.${pages}`)) die(`--pages has to be a different domain from --app. Every page runs under ${pages}, and ${app} is inside it.`);
const zone = o.zone ? host(o.zone, "--zone") : had?.routes?.find((r) => r.zone_name && r.pattern === `*.${pages}/*`)?.zone_name ?? pages;
conf.routes = [{ pattern: app, custom_domain: true }, { pattern: `*.${pages}/*`, zone_name: zone }];
if (o.name && o.name !== conf.name) { if (had) die(`This was deployed as "${had.name}". A new name would start an empty copy. If that's what you want, move ${LOCAL} away first.`); conf.name = o.name; conf.d1_databases[0].database_name = o.name; conf.r2_buckets[0].bucket_name = `${o.name}-files`; }
if (o.admin) conf.vars.ADMIN_EMAILS = o.admin;
if (o.signups) conf.vars.SIGNUPS = o.signups;
if (o.anonymous) conf.vars.ANONYMOUS = o.anonymous;
if (o["mail-from"]) { conf.vars.MAIL_FROM = o["mail-from"]; conf.send_email = [{ name: "EMAIL" }]; }
if (o["no-proofs"]) delete conf.browser;
for (const v of o.var) { const [k, x] = v.split(/=(.*)/s); if (!k || x === undefined) die(`--var takes NAME=VALUE, not "${v}".`); if (/KEY|SECRET|PASSWORD|TOKEN/.test(k)) die(`${k} looks like a secret, and settings can be read in the dashboard. Put it in the environment and use --secret ${k}.`); conf.vars[k] = x; }
const secrets = {};
for (const k of o.secret) secrets[k] = process.env[k] || die(`${k} isn't set in this terminal's environment.`);
writeFileSync(LOCAL, JSON.stringify(conf, null, 2) + "\n");

const same = app.split(".").slice(-2).join(".") === pages.split(".").slice(-2).join(".");
if (same) console.warn(`Note: ${app} and ${pages} look like the same domain. Pages stay apart from the app, but a domain of their own is safer, and one below the first level needs a paid certificate (Advanced Certificate Manager).\n`);

// ---- Build and send ----------------------------------------------------------------------------------------

if (spawnSync(process.execPath, ["scripts/build.mjs", "page", "guides", "web"], { stdio: "inherit" }).status) process.exit(1);
if (o.check) { console.log(`\nSettings are in ${LOCAL}. Checking the Worker…`); process.exit(wrangler(["deploy", "--dry-run", "--outdir", mkdtempSync(join(tmpdir(), "artifactor-check-"))]).status ?? 1); }

// The secret signs page addresses and locks away saved API keys. It's made once, and Cloudflare keeps it.
const list = wrangler(["secret", "list"], { stdio: ["inherit", "pipe", "pipe"] });
if (list.status === 0 ? !/"SECRET"/.test(list.stdout) : /10007|not found|does not exist/i.test(list.stdout + list.stderr)) secrets.SECRET = randomBytes(32).toString("base64url");
else if (list.status !== 0) { process.stderr.write(list.stderr || list.stdout); die("Couldn't read your Cloudflare account. Sign in with: npx wrangler login"); }
const dir = mkdtempSync(join(tmpdir(), "artifactor-")), file = join(dir, "secrets.json");
let sent;
try {
  if (Object.keys(secrets).length) writeFileSync(file, JSON.stringify(secrets), { mode: 0o600 });
  sent = wrangler(["deploy", ...(Object.keys(secrets).length ? ["--secrets-file", file] : [])]);
} finally { rmSync(dir, { recursive: true, force: true }); }
if (sent.status) process.exit(sent.status ?? 1);

// ---- Is it answering? ----------------------------------------------------------------------------------------

const ok = async (u) => { for (let i = 0; i < 6; i++) { if (await fetch(u, { signal: AbortSignal.timeout(5000), redirect: "manual" }).then((r) => r.status < 500, () => false)) return true; await new Promise((r) => setTimeout(r, 3000)); } return false; };
const [a, p] = await Promise.all([ok(`https://${app}/healthz`), ok(`https://check.${pages}/`)]);
console.log(`\n${a ? "✓" : "…"} App    https://${app}${a ? "" : "   not answering yet; a new domain can take a few minutes"}`);
console.log(`${p ? "✓" : "…"} Pages  https://*.${pages}${p ? "" : `   not answering yet`}`);
if (!p) console.log(`\nPages need one DNS record, which you add once. In the Cloudflare dashboard, open ${zone}, then DNS, and add:\n\n  Type AAAA   Name ${pages === zone ? "*" : `*.${pages.slice(0, -zone.length - 1)}`}   Address 100::   Proxied\n\nThe address goes nowhere: Cloudflare answers before it's used.`);
if (!conf.send_email && !conf.vars.MAIL_API_URL && !secrets.RESEND_API_KEY && !/RESEND_API_KEY|MAIL_API_KEY/.test(list.stdout)) console.log(`\nMail isn't set up, so sign-in codes only appear in the log: npx wrangler tail ${conf.name}\nTo send them, see "Mail" in docs/cloudflare.md.`);
