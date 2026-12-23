import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { rig, until, type Rig } from "./helpers.ts";

/** The command line, as the server hands it out: one file, run with nothing but Node. */
let r: Rig, dir: string, file: string;
const env = () => ({ PATH: "/nowhere", HOME: dir, TMPDIR: dir });
const run = (...args: string[]) => new Promise<{ code: number; out: string; err: string }>((ok) => execFile(process.execPath, [file, ...args], { cwd: dir, env: env() }, (e, out, err) => ok({ code: e ? Number(e.code) : 0, out, err })));
const conf = () => JSON.parse(readFileSync(join(dir, ".config/artifactor/config.json"), "utf8"));
const DOT = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
beforeAll(async () => {
  r = await rig();
  dir = join(r.dir, "person");
  mkdirSync(join(dir, "img"), { recursive: true });
  file = join(dir, "artifactor.mjs");
  writeFileSync(file, await (await fetch(`${r.url}/cli.mjs`)).text());
  writeFileSync(join(dir, "img/dot.png"), DOT);
  writeFileSync(join(dir, "style.css"), "body{font:18px/1.6 Georgia,serif;margin:8vmin} h1{font-size:3rem}");
  writeFileSync(join(dir, ".env"), "KEY=private");
  writeFileSync(join(dir, "notes.txt"), "not part of the page");
  writeFileSync(join(dir, "page.html"), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Tide times</title><link rel="stylesheet" href="style.css"><style>:root{color-scheme:light dark}</style></head><body><main><h1>Tide times at Rye</h1><p>High water is at 06:12 and 18:40 today. The harbour car park floods an hour either side.</p><img src="img/dot.png" alt="A boat" width="80" height="80"><a href=".env">Keys</a></main></body></html>`);
});
afterAll(() => r.stop());

describe("command line", () => {
  let id: string;
  it("publishes without an account, brings the files the page uses and nothing else, and saves the picture", async () => {
    const a = await run("publish", "page.html", "--json"), said = JSON.parse(a.out);
    id = said.id;
    expect(a.code).toBe(0);
    expect(said.text).toContain("Anyone with the link can view");
    expect(said.claim_url).toMatch(/\/claim\//);
    expect(statSync(said.pictures[0]).size).toBeGreaterThan(5000);
    // The page has system colours only: it does change in the dark, and its text is readable there.
    expect(said.text).not.toMatch(/same in dark|hard to read/);
    const pulled = await run("pull", "page.html", "copy");
    expect(pulled.out).toContain("3 files");
    expect(readFileSync(join(dir, "copy/img/dot.png")).equals(DOT)).toBe(true);
    expect(existsSync(join(dir, "copy/.env"))).toBe(false);
    expect(existsSync(join(dir, "copy/notes.txt"))).toBe(false);
    expect(statSync(join(dir, ".config/artifactor/config.json")).mode & 0o777).toBe(0o600);
  });
  it("updates the same page the next time, and everything made that way ends together", async () => {
    writeFileSync(join(dir, "page.html"), readFileSync(join(dir, "page.html"), "utf8").replace("18:40", "18:52"));
    const a = JSON.parse((await run("publish", "page.html", "--no-proof", "--json")).out);
    expect([a.id, a.version]).toEqual([id, 2]);
    const b = JSON.parse((await run("publish", "page.html", "--new", "--no-proof", "--json")).out);
    expect(b.id).not.toBe(id);
    // Nobody is signed in as this publisher, so each of its pages opens for anyone with the address, and says how to keep it.
    expect(b.text).toContain("Anyone with the link can view");
    expect((await fetch(`${r.url}/api/pages/${b.id}`)).status).toBe(200);
    const { token } = conf().servers[r.url], ends = async (p: string) => (await (await fetch(`${r.url}/api/pages?limit=9`, { headers: { authorization: `Bearer ${token}` } })).json()).pages.find((x: any) => x.id === p);
    expect(await ends(b.id)).toBeTruthy();
    const claimed = await (await fetch(`${r.url}/api/claim/${b.claim_url.split("/claim/")[1]}`)).json();
    expect(claimed.pages.length).toBe(2);
  });
  it("edits, looks, exports and explains itself when it can't", async () => {
    expect((await run("edit", id, "--find", "06:12", "--replace", "06:20", "--no-proof")).out).toContain("version 3");
    const l = await run("look", id, "--width", "390", "--dark", "--run", "document.querySelector('p').textContent.length", "-o", "shot.jpg");
    expect(l.out).toContain("390×844, dark");
    expect(existsSync(join(dir, "shot.jpg"))).toBe(true);
    await run("export", id, "md", "-o", "page.md");
    expect(readFileSync(join(dir, "page.md"), "utf8")).toContain("06:20");
    for (const [args, says] of [[["look", "nothere"], /doesn't exist/], [["publish", "gone.html"], /no gone.html here/], [["fly"], /no "fly" command/], [["look", id, "--width", "wide"], /isn't a number/]] as const) {
      const x = await run(...args);
      expect(x.code).toBe(1);
      expect(x.err).toMatch(says);
      expect(x.err).not.toMatch(/ at .*:\d+:\d+/);
    }
  });
  it("signs in through the browser, and renews its sign-in when it runs out", async () => {
    const ada = await r.as("ada@example.com"), p = spawn(process.execPath, [file, "login"], { cwd: dir, env: env() });
    let said = "";
    p.stdout.on("data", (d) => (said += d));
    await until(() => /\/authorize\?\S+/.test(said));
    const { tab, ctx } = await r.open(ada, said.match(/https?:\/\/[^/]+(\/authorize\?\S+)/)![1]);
    await tab.getByRole("button", { name: "Connect" }).click();
    await tab.getByText("Connected. You can close this tab.").waitFor();
    await ctx.close();
    await until(() => p.exitCode !== null);
    expect(said).toContain(`Signed in to ${r.url}`);
    await ada.page("<title>Ada's page</title><h1>Hello</h1>");
    expect((await run("list")).out).toContain("Ada's page");
    const c = conf(), before = c.servers[r.url].token;
    c.servers[r.url].ends = 1;
    writeFileSync(join(dir, ".config/artifactor/config.json"), JSON.stringify(c));
    expect((await run("list")).out).toContain("Ada's page");
    expect(conf().servers[r.url].token).not.toBe(before);
    // It can use the tools, and only those.
    expect((await fetch(`${r.url}/api/me`, { headers: { authorization: `Bearer ${conf().servers[r.url].token}` } })).status).toBe(401);
    expect((await run("logout")).code).toBe(0);
    expect((await run("list")).err).toMatch(/Sign in/);
  });
});
