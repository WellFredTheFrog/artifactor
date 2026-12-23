// Builds everything into dist/: the in-page scripts, the web app, the guides, and the server.
import { build, context } from "esbuild";
import { cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { build as vite, createLogger } from "vite";

const only = process.argv.slice(2);
const want = (part) => !only.length || only.includes(part);
const pub = "dist/public";
export const kits = async () => (await readdir("kit")).filter((f) => /^[a-z]+\.ts$/.test(f) && !f.startsWith("_")).map((f) => f.slice(0, -3));
export async function pageScripts(watch = false) {
  const base = { bundle: true, format: "iife", target: "es2022", minify: !watch, legalComments: "none", logLevel: "warning", loader: { ".css": "text" } };
  const jobs = [{ ...base, entryPoints: { rt: "runtime/runtime.ts", audit: "runtime/audit.ts", paper: "runtime/paper.ts" }, outdir: `${pub}/assets` }, { ...base, entryPoints: Object.fromEntries((await kits()).map((k) => [`kit-${k}`, `kit/${k}.ts`])), outdir: `${pub}/assets` }];
  for (const j of jobs) { if (!Object.keys(j.entryPoints).length) continue; if (watch) await (await context(j)).watch(); else await build(j); }
}
export async function guides() {
  await mkdir(`${pub}/fonts`, { recursive: true });
  await cp("craft", `${pub}/craft`, { recursive: true });
  await cp("node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2", `${pub}/fonts/mona.woff2`);
  await cp("cli/artifactor.mjs", `${pub}/cli.mjs`);
  await cp("cli/skill.md", `${pub}/skill.md`);
}
if (import.meta.url === `file://${process.argv[1]}`) {
  if (!only.length) await rm("dist", { recursive: true, force: true });
  await mkdir(`${pub}/assets`, { recursive: true });
  const parts = [];
  if (want("page")) parts.push(pageScripts());
  if (want("guides")) parts.push(guides());
  // The font is put in place by guides(), not by Vite, which would mention that each time.
  const quiet = createLogger("warn"), { warn, warnOnce } = quiet;
  quiet.warn = (m, o) => m.includes("mona.woff2") || warn(m, o);
  quiet.warnOnce = (m, o) => m.includes("mona.woff2") || warnOnce(m, o);
  if (want("web")) parts.push(vite({ root: "web", logLevel: "warn", customLogger: quiet, build: { outDir: `../${pub}`, assetsDir: "app", emptyOutDir: false } }));
  if (want("server")) parts.push(build({ entryPoints: ["server/index.ts"], outfile: "dist/server/index.js", bundle: true, platform: "node", format: "esm", target: "node22", packages: "external", logLevel: "warning" }));
  await Promise.all(parts);
  await writeFile("dist/built", new Date().toISOString());
}
