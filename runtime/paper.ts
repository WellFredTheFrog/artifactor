import * as pdfjs from "pdfjs-dist";
// @ts-expect-error The worker has no types. Loaded here, it runs in this page and needs no file of its own.
import * as worker from "pdfjs-dist/build/pdf.worker.mjs";

/**
 * Shows a printed page to someone who can't print: draws the sheets of a PDF side by side.
 * Runs in the proofing browser only, never in a page people open.
 */
(globalThis as any).pdfjsWorker = worker;
export interface Leaf { w: number; h: number; from: number; to: number }
(window as any).__paper = async (b64: string, most = 8): Promise<{ pages: number; leaves: Leaf[]; height: number }> => {
  const pdf = await pdfjs.getDocument({ data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), verbosity: 0 }).promise;
  const shown = Math.min(pdf.numPages, most), leaves: Leaf[] = [], W = 1500, gap = 18, sheets = await Promise.all(Array.from({ length: shown }, (_, i) => pdf.getPage(i + 1)));
  const shape = (p: (typeof sheets)[number]) => { const v = p.getViewport({ scale: 1 }); return v.width / v.height; }, cols = shown === 1 ? 1 : shown <= 3 ? shown : 4;
  document.body.style.cssText = "margin:0;background:#6f6a6b;color:#fff;font:600 14px system-ui;width:1500px;position:relative";
  let y = 34;
  for (let r = 0; r < shown; r += cols) {
    const row = sheets.slice(r, r + cols), all = Array.from({ length: cols }, (_, i) => shape(row[i] ?? row[0])).reduce((a, b) => a + b, 0), h = Math.min(cols === 1 ? 1150 : 860, (W - gap * (cols + 1)) / all);
    let x = gap;
    for (const [i, p] of row.entries()) {
      const w = h * shape(p), viewport = p.getViewport({ scale: (w * 1.0) / p.getViewport({ scale: 1 }).width }), c = document.createElement("canvas"), n = document.createElement("div"), flat = p.getViewport({ scale: 1 });
      c.width = Math.round(viewport.width); c.height = Math.round(viewport.height); c.style.cssText = `position:absolute;left:${x}px;top:${y}px;background:#fff`;
      n.textContent = `Sheet ${r + i + 1} of ${pdf.numPages}`; n.style.cssText = `position:absolute;left:${x}px;top:${y - 22}px`;
      document.body.append(c, n);
      await p.render({ canvas: c, viewport }).promise;
      // Where the sheet's first and last marks are, as parts of its height. The paper's own colour is whatever its corner has.
      const g = c.getContext("2d")!, d = g.getImageData(0, 0, c.width, c.height).data, at = (px: number, py: number) => (py * c.width + px) * 4, paper = at(2, c.height - 3), differs = (o: number) => Math.abs(d[o] - d[paper]) + Math.abs(d[o + 1] - d[paper + 1]) + Math.abs(d[o + 2] - d[paper + 2]) > 60;
      const marked = (py: number) => { for (let px = 0; px < c.width; px += 2) if (differs(at(px, py))) return true; return false; };
      let from = 0, to = c.height - 1; while (from < c.height && !marked(from)) from++; while (to > from && !marked(to)) to--;
      leaves.push({ w: Math.round(flat.width), h: Math.round(flat.height), from: from / c.height, to: from >= c.height ? 0 : (to + 1) / c.height });
      x += w + gap;
    }
    y += h + 40;
  }
  document.body.style.height = `${Math.ceil(y)}px`;
  return { pages: pdf.numPages, leaves, height: Math.ceil(y) };
};
