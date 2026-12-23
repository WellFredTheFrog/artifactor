// Builds, runs the server, and does both again when you save something. The app is at http://localhost:4400.
import { spawn } from "node:child_process";
import { watch } from "node:fs";

const PARTS = { runtime: "page", kit: "page", web: "web", server: "server", craft: "guides", cli: "guides" };
let server = null, work = Promise.resolve(), todo = new Set(), wait;
const run = (args) => new Promise((ok) => spawn(process.execPath, args, { stdio: "inherit" }).once("exit", ok));
async function start() {
  if (server) { const gone = new Promise((r) => server.once("exit", r)); server.kill(); await gone; }
  server = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "dist/server/index.js"], { stdio: "inherit" });
}
async function again() {
  const parts = [...todo];
  todo = new Set();
  if (!(await run(["scripts/build.mjs", ...parts]))) { await start(); console.log(`Rebuilt ${parts.join(", ")}.`); }
}
if (await run(["scripts/build.mjs"])) process.exit(1);
await start();
for (const [dir, part] of Object.entries(PARTS)) watch(dir, { recursive: true }, () => { todo.add(part); clearTimeout(wait); wait = setTimeout(() => (work = work.then(again)), 120); });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { server?.kill(); process.exit(0); });
