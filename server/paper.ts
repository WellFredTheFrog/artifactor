import type { BrowserContext, Page as Tab } from "playwright-core";
import type { Audit } from "../runtime/audit.ts";
import { J, platform } from "./platform.ts";

/**
 * Pages on paper. A page is laid out at the width of the sheet it asks for before it prints, since charts and boards
 * draw themselves to the width they're given, and the sheets can be drawn as a picture for whoever sent it.
 */
interface Sheet { w: number; h: number; own: boolean }
/** The sheet a page names with @page, or A4, in CSS pixels, without its margins. */
const SHEET = `(() => {
  const mm = 96 / 25.4, named = { a6: [105, 148], a5: [148, 210], a4: [210, 297], a3: [297, 420], a2: [420, 594], a1: [594, 841], letter: [215.9, 279.4], legal: [215.9, 355.6], tabloid: [279.4, 431.8], ledger: [431.8, 279.4] };
  const px = (s) => { const m = String(s).match(/^([\\d.]+)(mm|cm|in|pt|px|Q)?$/); return m ? m[1] * { mm, cm: mm * 10, in: 96, pt: 96 / 72, px: 1, Q: mm / 4 }[m[2] || "px"] : NaN; };
  let size = "", margin = "";
  for (const s of document.styleSheets) try { const seen = (rules) => { for (const r of rules) { if (/^@page\\s*\\{/.test(r.cssText)) { size = (r.cssText.match(/[{;\\s]size:\\s*([^;}]+)/) || [])[1] || size; margin = (r.cssText.match(/[{;\\s]margin:\\s*([^;}]+)/) || [])[1] || margin; } else if (r.cssRules && !(r.type === 4 && !matchMedia(r.conditionText).matches)) seen(r.cssRules); } }; seen(s.cssRules); } catch {}
  const words = size.trim().toLowerCase().split(/\\s+/).filter(Boolean), name = words.find((w) => named[w]), long = words.map(px).filter((n) => n > 0);
  let [w, h] = name ? named[name].map((n) => n * mm) : long.length ? [long[0], long[1] || long[0]] : named.a4.map((n) => n * mm);
  if (words.includes("landscape") && h > w || words.includes("portrait") && w > h) [w, h] = [h, w];
  const m = margin.trim().split(/\\s+/).map(px), [t, r, b, l] = margin && m.every((n) => n >= 0) ? [m[0], m[1] ?? m[0], m[2] ?? m[0], m[3] ?? m[1] ?? m[0]] : [14 * mm, 12 * mm, 14 * mm, 12 * mm];
  return { w: Math.round(w - l - r), h: Math.round(h - t - b), own: !!size };
})()`;

/** The whole sheet, if the page names one. */
export const sheetSize = async (tab: Tab): Promise<{ w: number; h: number } | null> => { const s = (await tab.evaluate(SHEET)) as Sheet; return s.own ? { w: s.w, h: s.h } : null; };
/** Lays the page out for its sheet. */
export async function lay(tab: Tab): Promise<Sheet> {
  await tab.emulateMedia({ media: "print" });
  const s = (await tab.evaluate(SHEET)) as Sheet, size = { width: Math.min(4000, Math.max(200, s.w)), height: Math.min(4000, Math.max(200, s.h)) };
  await tab.setViewportSize(size); await tab.waitForTimeout(450);
  return s;
}
export const press = (tab: Tab): Promise<Buffer> => tab.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true, margin: { top: "14mm", bottom: "14mm", left: "12mm", right: "12mm" } });

/** The sheets of a PDF, side by side in one picture, and how far down each one is filled. */
/** One printed sheet, as measured by runtime/paper.ts: its size, and where its first and last marks are. */
interface Leaf { w: number; h: number; from: number; to: number }
export async function sheetsOf(ctxOf: (o: any) => Promise<BrowserContext>, pdf: Uint8Array): Promise<{ image: Buffer; pages: number; leaves: Leaf[] }> {
  const ctx = await ctxOf({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
  try {
    const tab = await ctx.newPage();
    await tab.setContent('<!doctype html><meta charset="utf-8"><body></body>');
    await tab.evaluate(Buffer.from((await platform().asset("assets/paper.js"))!.body).toString("utf8"));
    const got = (await tab.evaluate(`__paper(${J(Buffer.from(pdf).toString("base64"))})`)) as { pages: number; leaves: Leaf[]; height: number };
    await tab.setViewportSize({ width: 1500, height: Math.min(1960, got.height) });
    return { image: await tab.screenshot({ type: "jpeg", quality: 84, timeout: 15000 }), pages: got.pages, leaves: got.leaves };
  } finally { await ctx.close().catch(() => {}); }
}

/** Whether someone is likely to print this: documents and posters, and whatever says so. */
export const prints = (p: { kind: string; title: string; about?: string | null }, code: string) => /^(doc|poster)$/.test(p.kind) || /@media\s+print|@page\b/.test(code) || (/^(page|sheet|explainer)$/.test(p.kind) && /\b(print|poster|flyer|leaflet|handout|notice|invitation|menu|letter|certificate|invoice|programme|cv|r[ée]sum[ée]|brochure|one[- ]?pager?|a[345])\w*/i.test(`${p.title} ${p.about ?? ""}`));

/** What's wrong with it on paper, in words. */
export function onPaper(kind: string, audit: Audit | null, s: Sheet, got: { pages: number; leaves: Leaf[] }): { faults: { rule: string; level: "error" | "warn"; say: string; where?: string[]; count?: number }[]; notes: string[] } {
  const faults: ReturnType<typeof onPaper>["faults"] = [], notes: string[] = [], last = got.leaves[got.leaves.length - 1], all = got.leaves.length === got.pages;
  for (const f of audit?.findings ?? []) {
    if (f.rule === "sideways") faults.push({ ...f, level: "warn", say: "On paper the page is wider than the sheet, so the right side is cut off or everything shrinks. Give it a narrower layout in @media print." });
    else if (/^(cut-off|overlap|spill|joined|crosses|split)$/.test(f.rule) && !/below the bottom of a/.test(f.say)) faults.push({ ...f, level: f.level === "error" ? "error" : "warn" });
  }
  if (kind === "poster" && got.pages > 1) faults.push({ rule: "paper", level: "error", say: `Printed, this poster takes ${got.pages} sheets. Set @page { size: A3; margin: 0 } and let the poster be exactly one sheet: height: 100vh in @media print.` });
  else if (kind === "poster" && !s.own) notes.push("Printed, this comes out on A4 with a white border. For a real poster add @page { size: A3; margin: 0 }.");
  else if (got.pages > 1 && all && last.to < 0.2 && last.to > 0) faults.push({ rule: "paper", level: "warn", say: `Printed, the last of ${got.pages} sheets holds only a line or two. Tighten the spacing in @media print, or cut a sentence.` });
  else if (got.pages === 1 && kind !== "poster" && last.to > 0 && last.to < 0.74) notes.push(`Printed, it fills ${Math.round(last.to * 100)}% of one sheet and the rest is white. Give the print layout larger type and more space, or something worth adding.`);
  const empty = got.leaves.findIndex((l, i) => l.to === 0 && !(i === got.pages - 1 && got.pages === 1)), gap = got.leaves.findIndex((l, i) => i < got.pages - 1 && l.to > 0 && l.to < 0.62);
  if (empty >= 0) faults.push({ rule: "paper", level: "error", say: `Printed, sheet ${empty + 1} is blank. Something is one line too tall: look for a height of 100vh or a margin at the end, and undo it in @media print.` });
  if (gap >= 0 && kind !== "poster") faults.push({ rule: "paper", level: "warn", say: `Printed, sheet ${gap + 1} stops ${Math.round(got.leaves[gap].to * 100)}% of the way down, because what follows is too tall to share it. Make that part shorter in @media print, or let it break: break-inside: auto.` });
  return { faults, notes };
}
